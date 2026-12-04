import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import type {
	AppSettings,
	BackupPayload,
	BreakdownItem,
	CatalogItemWithStats,
	CustomerDetailResponse,
	CustomerWithStats,
	DailyCashflowRow,
	InputLogAction,
	InputLogEntry,
	MonthLedgerResponse,
	MonthSummary,
	RecentInputsResponse,
	ReportResponse,
	TopCustomerRow,
	Transaction,
	TransferCheckChannel,
	TransferCheckResponse,
	TransactionType,
	TransactionWithBalance,
	YearlyMonthRow
} from '$lib/types';
import {
	formatDateShort,
	formatRupiah,
	getMinTxDateStr,
	getTodayDateStr,
	TX_MAX_BACKDATE_DAYS
} from '$lib/format';

export const DEFAULT_PAYMENT_CHANNELS = ['BCA', 'DANA', 'QRIS', 'Tunai'];
export const DEFAULT_EXPENSE_CATEGORIES = [
	'Plastik & Kemasan',
	'Bahan Kue & Masak',
	'Minuman & Air',
	'Tissue & Kebersihan',
	'Perlengkapan Toko',
	'Operasional',
	'Lainnya'
];

let _db: DatabaseSync | null = null;

export function getDataDir(): string {
	return process.env.DATA_DIR || path.join(process.cwd(), 'data');
}

export function getDbPath(): string {
	return path.join(getDataDir(), 'warung-prana.db');
}

export function getDb(): DatabaseSync {
	if (_db) return _db;

	const dataDir = getDataDir();
	fs.mkdirSync(dataDir, { recursive: true });

	const db = new DatabaseSync(getDbPath());
	db.exec(`
		PRAGMA journal_mode = WAL;
		PRAGMA foreign_keys = ON;
		PRAGMA busy_timeout = 5000;

		CREATE TABLE IF NOT EXISTS settings (
			key TEXT PRIMARY KEY,
			value TEXT NOT NULL
		);

		CREATE TABLE IF NOT EXISTS transactions (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			date TEXT NOT NULL,
			type TEXT NOT NULL CHECK(type IN ('IN', 'OUT')),
			channel TEXT NOT NULL,
			category TEXT NOT NULL DEFAULT '',
			description TEXT NOT NULL DEFAULT '',
			customer_name TEXT NOT NULL DEFAULT '',
			amount INTEGER NOT NULL CHECK(amount > 0),
			notes TEXT NOT NULL DEFAULT '',
			created_at TEXT NOT NULL DEFAULT (datetime('now')),
			updated_at TEXT NOT NULL DEFAULT (datetime('now'))
		);

		CREATE INDEX IF NOT EXISTS idx_tx_date ON transactions(date, id);
		CREATE INDEX IF NOT EXISTS idx_tx_type ON transactions(type);
		CREATE INDEX IF NOT EXISTS idx_tx_customer ON transactions(customer_name);

		CREATE TABLE IF NOT EXISTS customers (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			name TEXT NOT NULL UNIQUE COLLATE NOCASE,
			preferred_channel TEXT NOT NULL DEFAULT 'BCA',
			notes TEXT NOT NULL DEFAULT '',
			created_at TEXT NOT NULL DEFAULT (datetime('now'))
		);

		CREATE TABLE IF NOT EXISTS items (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			name TEXT NOT NULL UNIQUE COLLATE NOCASE,
			category TEXT NOT NULL DEFAULT 'Lainnya',
			last_price INTEGER NOT NULL DEFAULT 0,
			created_at TEXT NOT NULL DEFAULT (datetime('now'))
		);

		CREATE TABLE IF NOT EXISTS input_logs (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			action TEXT NOT NULL CHECK(action IN ('CREATE', 'UPDATE', 'DELETE')),
			transaction_id INTEGER,
			tx_date TEXT NOT NULL,
			tx_type TEXT NOT NULL,
			channel TEXT NOT NULL DEFAULT '',
			description TEXT NOT NULL DEFAULT '',
			amount INTEGER NOT NULL DEFAULT 0,
			details TEXT NOT NULL DEFAULT '',
			created_at TEXT NOT NULL DEFAULT (datetime('now'))
		);

		CREATE INDEX IF NOT EXISTS idx_input_logs_created ON input_logs(created_at DESC, id DESC);
	`);

	// Migration: customer profile fields
	const custCols = db.prepare('PRAGMA table_info(customers)').all() as { name: string }[];
	for (const col of ['phone', 'address', 'area', 'account_name']) {
		if (!custCols.some((c) => c.name === col)) {
			db.exec(`ALTER TABLE customers ADD COLUMN ${col} TEXT NOT NULL DEFAULT ''`);
		}
	}

	// Migration: transfer check status (NULL = not yet checked against bank/e-wallet)
	const txCols = db.prepare('PRAGMA table_info(transactions)').all() as { name: string }[];
	if (!txCols.some((c) => c.name === 'checked_at')) {
		db.exec('ALTER TABLE transactions ADD COLUMN checked_at TEXT DEFAULT NULL');
	}

	const insertDefault = db.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)');
	insertDefault.run('shop_name', 'Warung Prana');
	insertDefault.run('opening_balance', '0');
	insertDefault.run('opening_configured', '0');
	insertDefault.run('pin_hash', '');
	insertDefault.run('payment_channels', JSON.stringify(DEFAULT_PAYMENT_CHANNELS));
	insertDefault.run('expense_categories', JSON.stringify(DEFAULT_EXPENSE_CATEGORIES));

	_db = db;
	return db;
}

export function normalizeName(val: string): string {
	return val.trim().replace(/\s+/g, ' ');
}

export function getSettingRaw(key: string): string | null {
	const db = getDb();
	const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as
		| { value: string }
		| undefined;
	return row ? row.value : null;
}

export function setSettingRaw(key: string, value: string): void {
	const db = getDb();
	db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(
		key,
		value
	);
}

export function getSettings(): AppSettings {
	const db = getDb();
	const rows = db.prepare('SELECT key, value FROM settings').all() as {
		key: string;
		value: string;
	}[];
	const map = new Map(rows.map((r) => [r.key, r.value]));

	let payment_channels = DEFAULT_PAYMENT_CHANNELS;
	try {
		const parsed = JSON.parse(map.get('payment_channels') || '[]');
		if (Array.isArray(parsed) && parsed.length > 0) payment_channels = parsed;
	} catch {
		// keep default
	}

	let expense_categories = DEFAULT_EXPENSE_CATEGORIES;
	try {
		const parsed = JSON.parse(map.get('expense_categories') || '[]');
		if (Array.isArray(parsed) && parsed.length > 0) expense_categories = parsed;
	} catch {
		// keep default
	}

	const envPin = (process.env.APP_PIN || '').trim();
	const dbPinHash = (map.get('pin_hash') || '').trim();

	return {
		shop_name: map.get('shop_name') || 'Warung Prana',
		opening_balance: Number(map.get('opening_balance') || '0') || 0,
		opening_configured: map.get('opening_configured') === '1',
		payment_channels,
		expense_categories,
		has_pin: Boolean(envPin || dbPinHash),
		pin_from_env: Boolean(envPin)
	};
}

export function updateSettings(input: {
	shop_name?: string;
	opening_balance?: number;
	opening_configured?: boolean;
	payment_channels?: string[];
	expense_categories?: string[];
}): AppSettings {
	if (typeof input.shop_name === 'string') {
		setSettingRaw('shop_name', normalizeName(input.shop_name) || 'Warung Prana');
	}
	if (typeof input.opening_balance === 'number' && Number.isFinite(input.opening_balance)) {
		setSettingRaw('opening_balance', String(Math.round(input.opening_balance)));
		setSettingRaw('opening_configured', '1');
	}
	if (typeof input.opening_configured === 'boolean') {
		setSettingRaw('opening_configured', input.opening_configured ? '1' : '0');
	}
	if (Array.isArray(input.payment_channels)) {
		const clean = [...new Set(input.payment_channels.map(normalizeName).filter(Boolean))];
		if (clean.length > 0) {
			setSettingRaw('payment_channels', JSON.stringify(clean));
		}
	}
	if (Array.isArray(input.expense_categories)) {
		const clean = [...new Set(input.expense_categories.map(normalizeName).filter(Boolean))];
		if (clean.length > 0) {
			setSettingRaw('expense_categories', JSON.stringify(clean));
		}
	}
	return getSettings();
}

function getNetBeforeDate(dateStr: string): number {
	const db = getDb();
	const row = db
		.prepare(
			`SELECT COALESCE(SUM(CASE WHEN type = 'IN' THEN amount ELSE -amount END), 0) AS net
			 FROM transactions
			 WHERE date < ?`
		)
		.get(dateStr) as { net: number };
	return Number(row?.net || 0);
}

export function getMonthLedger(
	month: string,
	filters: { search?: string; type?: string; channel?: string } = {}
): MonthLedgerResponse {
	const db = getDb();
	const settings = getSettings();
	const startDate = `${month}-01`;
	const [y, m] = month.split('-').map(Number);
	const nextMonthDt = new Date(y, m, 1);
	const endDate = `${nextMonthDt.getFullYear()}-${String(nextMonthDt.getMonth() + 1).padStart(2, '0')}-01`;

	const monthOpening = settings.opening_balance + getNetBeforeDate(startDate);

	const rows = db
		.prepare(
			`SELECT id, date, type, channel, category, description, customer_name, amount, notes, checked_at, created_at, updated_at
			 FROM transactions
			 WHERE date >= ? AND date < ?
			 ORDER BY date ASC, id ASC`
		)
		.all(startDate, endDate) as unknown as Transaction[];

	let running = monthOpening;
	let totalIn = 0;
	let totalOut = 0;
	let outPayout = 0;
	let outBarang = 0;
	const inByChannel: Record<string, number> = {};

	const withBalance: TransactionWithBalance[] = rows.map((tx) => {
		if (tx.type === 'IN') {
			running += tx.amount;
			totalIn += tx.amount;
			inByChannel[tx.channel] = (inByChannel[tx.channel] || 0) + tx.amount;
		} else {
			running -= tx.amount;
			totalOut += tx.amount;
			if (tx.channel.toUpperCase() === 'PAYOUT') {
				outPayout += tx.amount;
			} else {
				outBarang += tx.amount;
			}
		}
		return {
			...tx,
			running_balance: running
		};
	});

	const searchLower = (filters.search || '').trim().toLowerCase();
	const typeFilter = (filters.type || '').toUpperCase();
	const channelFilter = (filters.channel || '').toUpperCase();

	const filtered = withBalance.filter((tx) => {
		if (typeFilter === 'IN' || typeFilter === 'OUT') {
			if (tx.type !== typeFilter) return false;
		}
		if (channelFilter && channelFilter !== 'ALL') {
			if (tx.channel.toUpperCase() !== channelFilter) return false;
		}
		if (searchLower) {
			const hay = `${tx.description} ${tx.customer_name} ${tx.category} ${tx.channel} ${tx.notes}`.toLowerCase();
			if (!hay.includes(searchLower)) return false;
		}
		return true;
	});

	const totalCountRow = db.prepare('SELECT COUNT(*) AS cnt FROM transactions').get() as { cnt: number };

	const summary: MonthSummary = {
		month,
		opening_balance: monthOpening,
		total_in: totalIn,
		total_out: totalOut,
		net: totalIn - totalOut,
		closing_balance: running,
		in_by_channel: inByChannel,
		out_payout: outPayout,
		out_barang: outBarang,
		tx_count: rows.length
	};

	return {
		month,
		summary,
		transactions: filtered,
		total_transactions_all_time: Number(totalCountRow?.cnt || 0)
	};
}

function syncMasterFromTransaction(tx: {
	type: TransactionType;
	channel: string;
	category: string;
	description: string;
	customer_name: string;
	amount: number;
}): { canonicalCustomer: string; canonicalItem: string } {
	const db = getDb();
	let canonicalCustomer = normalizeName(tx.customer_name);
	let canonicalItem = normalizeName(tx.description);

	if (tx.type === 'IN' && canonicalCustomer) {
		const existing = db
			.prepare('SELECT id, name FROM customers WHERE LOWER(name) = LOWER(?)')
			.get(canonicalCustomer) as { id: number; name: string } | undefined;
		if (existing) {
			canonicalCustomer = existing.name;
			db.prepare('UPDATE customers SET preferred_channel = ? WHERE id = ?').run(
				tx.channel,
				existing.id
			);
		} else {
			db.prepare('INSERT INTO customers (name, preferred_channel) VALUES (?, ?)').run(
				canonicalCustomer,
				tx.channel
			);
		}
	}

	if (tx.type === 'OUT' && tx.channel.toUpperCase() === 'BARANG' && canonicalItem) {
		const cat = normalizeName(tx.category) || 'Lainnya';
		const existing = db
			.prepare('SELECT id, name FROM items WHERE LOWER(name) = LOWER(?)')
			.get(canonicalItem) as { id: number; name: string } | undefined;
		if (existing) {
			canonicalItem = existing.name;
			db.prepare('UPDATE items SET category = ?, last_price = ? WHERE id = ?').run(
				cat,
				tx.amount,
				existing.id
			);
		} else {
			db.prepare('INSERT INTO items (name, category, last_price) VALUES (?, ?, ?)').run(
				canonicalItem,
				cat,
				tx.amount
			);
		}
	}

	return { canonicalCustomer, canonicalItem };
}

function assertTxDateAllowed(
	dateStr: string,
	options: { existingDate?: string; allowBackdate?: boolean } = {}
): void {
	if (options.existingDate && dateStr === options.existingDate) return;
	const today = getTodayDateStr();
	if (!options.allowBackdate) {
		const minDate = getMinTxDateStr(TX_MAX_BACKDATE_DAYS);
		if (dateStr < minDate) {
			throw new Error(
				`Tanggal terlalu lama. Maksimal ${TX_MAX_BACKDATE_DAYS} hari ke belakang (mulai ${formatDateShort(minDate)})`
			);
		}
	}
	if (dateStr > today) {
		throw new Error(`Tanggal tidak boleh melebihi hari ini (${formatDateShort(today)})`);
	}
}

function recordInputLog(entry: {
	action: InputLogAction;
	transaction_id: number | null;
	tx_date: string;
	tx_type: TransactionType;
	channel: string;
	description: string;
	amount: number;
	details?: string;
	created_at?: string;
}): void {
	const db = getDb();
	db.prepare(
		`INSERT INTO input_logs (action, transaction_id, tx_date, tx_type, channel, description, amount, details, created_at)
		 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
	).run(
		entry.action,
		entry.transaction_id,
		entry.tx_date,
		entry.tx_type,
		entry.channel,
		entry.description,
		entry.amount,
		entry.details || '',
		entry.created_at || new Date().toISOString()
	);
}

export function createTransaction(
	input: {
		date: string;
		type: TransactionType;
		channel: string;
		category?: string;
		description?: string;
		customer_name?: string;
		amount: number;
		notes?: string;
	},
	options: { enforceDateWindow?: boolean; skipLog?: boolean } = {}
): Transaction {
	const db = getDb();
	const type: TransactionType = input.type === 'OUT' ? 'OUT' : 'IN';
	const channel = normalizeName(input.channel) || (type === 'IN' ? 'BCA' : 'PAYOUT');
	const amount = Math.round(Number(input.amount));
	if (!Number.isFinite(amount) || amount <= 0) {
		throw new Error('Nominal harus lebih dari 0');
	}
	if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date)) {
		throw new Error('Format tanggal tidak valid (YYYY-MM-DD)');
	}
	if (options.enforceDateWindow) {
		assertTxDateAllowed(input.date);
	}

	const rawCustomer = type === 'IN' ? normalizeName(input.customer_name || input.description || '') : '';
	const rawDescription =
		type === 'IN'
			? rawCustomer
			: normalizeName(input.description || (channel.toUpperCase() === 'PAYOUT' ? 'Payout Kas' : 'Belanja Barang'));
	const category =
		type === 'OUT'
			? channel.toUpperCase() === 'PAYOUT'
				? 'Payout Kas'
				: normalizeName(input.category || 'Lainnya')
			: '';
	const notes = normalizeName(input.notes || '');

	const { canonicalCustomer, canonicalItem } = syncMasterFromTransaction({
		type,
		channel,
		category,
		description: rawDescription,
		customer_name: rawCustomer,
		amount
	});

	const finalCustomer = type === 'IN' ? canonicalCustomer : '';
	const finalDesc = type === 'IN' ? canonicalCustomer : canonicalItem || rawDescription;

	const now = new Date().toISOString();
	const res = db
		.prepare(
			`INSERT INTO transactions (date, type, channel, category, description, customer_name, amount, notes, created_at, updated_at)
			 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
		)
		.run(input.date, type, channel, category, finalDesc, finalCustomer, amount, notes, now, now);

	// Mark opening configured once user starts recording
	setSettingRaw('opening_configured', '1');

	const created = db
		.prepare('SELECT * FROM transactions WHERE id = ?')
		.get(Number(res.lastInsertRowid)) as unknown as Transaction;

	if (!options.skipLog) {
		recordInputLog({
			action: 'CREATE',
			transaction_id: created.id,
			tx_date: created.date,
			tx_type: created.type,
			channel: created.channel,
			description: created.customer_name || created.description,
			amount: created.amount,
			details: created.notes ? `Catatan: ${created.notes}` : '',
			created_at: now
		});
	}

	return created;
}

export function updateTransaction(
	id: number,
	input: {
		date: string;
		type: TransactionType;
		channel: string;
		category?: string;
		description?: string;
		customer_name?: string;
		amount: number;
		notes?: string;
	},
	options: { enforceDateWindow?: boolean; allowBackdate?: boolean } = {}
): Transaction | null {
	const db = getDb();
	const existing = db.prepare('SELECT * FROM transactions WHERE id = ?').get(id) as unknown as
		| Transaction
		| undefined;
	if (!existing) return null;

	const type: TransactionType = input.type === 'OUT' ? 'OUT' : 'IN';
	const channel = normalizeName(input.channel) || (type === 'IN' ? 'BCA' : 'PAYOUT');
	const amount = Math.round(Number(input.amount));
	if (!Number.isFinite(amount) || amount <= 0) {
		throw new Error('Nominal harus lebih dari 0');
	}
	if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date)) {
		throw new Error('Format tanggal tidak valid');
	}
	if (options.enforceDateWindow) {
		assertTxDateAllowed(input.date, {
			existingDate: existing.date,
			allowBackdate: options.allowBackdate
		});
	}

	const rawCustomer = type === 'IN' ? normalizeName(input.customer_name || input.description || '') : '';
	const rawDescription =
		type === 'IN'
			? rawCustomer
			: normalizeName(input.description || (channel.toUpperCase() === 'PAYOUT' ? 'Payout Kas' : 'Belanja Barang'));
	const category =
		type === 'OUT'
			? channel.toUpperCase() === 'PAYOUT'
				? 'Payout Kas'
				: normalizeName(input.category || 'Lainnya')
			: '';
	const notes = normalizeName(input.notes || '');

	const { canonicalCustomer, canonicalItem } = syncMasterFromTransaction({
		type,
		channel,
		category,
		description: rawDescription,
		customer_name: rawCustomer,
		amount
	});

	const finalCustomer = type === 'IN' ? canonicalCustomer : '';
	const finalDesc = type === 'IN' ? canonicalCustomer : canonicalItem || rawDescription;

	const now = new Date().toISOString();
	db.prepare(
		`UPDATE transactions
		 SET date = ?, type = ?, channel = ?, category = ?, description = ?, customer_name = ?, amount = ?, notes = ?, updated_at = ?
		 WHERE id = ?`
	).run(input.date, type, channel, category, finalDesc, finalCustomer, amount, notes, now, id);

	const updated = db.prepare('SELECT * FROM transactions WHERE id = ?').get(id) as unknown as Transaction;

	const changes: string[] = [];
	if (existing.date !== updated.date) {
		changes.push(`Tanggal: ${formatDateShort(existing.date)} → ${formatDateShort(updated.date)}`);
	}
	if (existing.amount !== updated.amount) {
		changes.push(`Nominal: ${formatRupiah(existing.amount)} → ${formatRupiah(updated.amount)}`);
	}
	if (existing.type !== updated.type) {
		changes.push(`Jenis: ${existing.type} → ${updated.type}`);
	}
	if (existing.channel !== updated.channel) {
		changes.push(`Metode: ${existing.channel} → ${updated.channel}`);
	}
	const oldLabel = existing.customer_name || existing.description;
	const newLabel = updated.customer_name || updated.description;
	if (oldLabel !== newLabel) {
		changes.push(`Nama: ${oldLabel || '-'} → ${newLabel || '-'}`);
	}
	if (existing.notes !== updated.notes) {
		changes.push(`Catatan diubah`);
	}

	recordInputLog({
		action: 'UPDATE',
		transaction_id: updated.id,
		tx_date: updated.date,
		tx_type: updated.type,
		channel: updated.channel,
		description: newLabel,
		amount: updated.amount,
		details: changes.join(' · '),
		created_at: now
	});

	return updated;
}

export function importTransactions(
	rows: {
		date: string;
		type: TransactionType;
		channel: string;
		name: string;
		category: string;
		amount: number;
		notes: string;
	}[],
	options: { replace: boolean }
): { imported: number; deleted: number } {
	const db = getDb();
	const settings = getSettings();
	db.exec('BEGIN IMMEDIATE');
	try {
		let deleted = 0;
		if (options.replace) {
			const cnt = db.prepare('SELECT COUNT(*) AS cnt FROM transactions').get() as { cnt: number };
			deleted = Number(cnt?.cnt || 0);
			db.exec('DELETE FROM transactions; DELETE FROM customers; DELETE FROM items;');
		}

		const channels = [...settings.payment_channels];
		const categories = [...settings.expense_categories];
		const hasCi = (list: string[], v: string) => list.some((x) => x.toLowerCase() === v.toLowerCase());

		for (const r of rows) {
			createTransaction(
				{
					date: r.date,
					type: r.type,
					channel: r.channel,
					category: r.category,
					description: r.type === 'OUT' ? r.name : '',
					customer_name: r.type === 'IN' ? r.name : '',
					amount: r.amount,
					notes: r.notes
				},
				{ skipLog: true }
			);
			if (r.type === 'IN' && r.channel && !hasCi(channels, r.channel)) channels.push(r.channel);
			if (r.type === 'OUT' && r.channel === 'BARANG' && r.category && !hasCi(categories, r.category)) {
				categories.push(r.category);
			}
		}

		setSettingRaw('payment_channels', JSON.stringify(channels));
		setSettingRaw('expense_categories', JSON.stringify(categories));
		db.exec('COMMIT');
		return { imported: rows.length, deleted };
	} catch (err) {
		db.exec('ROLLBACK');
		throw err;
	}
}

function monthRange(month: string): [string, string] {
	const [y, m] = month.split('-').map(Number);
	const next = new Date(y, m, 1);
	return [`${month}-01`, `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}-01`];
}

/**
 * Transfers to verify against the real bank / e-wallet history for one month.
 * kind 'IN' = incoming payments (all IN channels), 'PAYOUT' = cash withdrawals.
 */
export function getTransferCheck(
	month: string,
	filters: { kind?: string; channel?: string; status?: string; search?: string } = {}
): TransferCheckResponse {
	const db = getDb();
	const [startDate, endDate] = monthRange(month);
	const kind: 'IN' | 'PAYOUT' = filters.kind === 'PAYOUT' ? 'PAYOUT' : 'IN';

	const rows = db
		.prepare(
			`SELECT id, date, type, channel, category, description, customer_name, amount, notes, checked_at, created_at, updated_at
			 FROM transactions
			 WHERE date >= ? AND date < ?
			   AND ${kind === 'IN' ? "type = 'IN'" : "type = 'OUT' AND UPPER(channel) = 'PAYOUT'"}
			 ORDER BY date ASC, id ASC`
		)
		.all(startDate, endDate) as unknown as Transaction[];

	const byChannel = new Map<string, TransferCheckChannel>();
	for (const tx of rows) {
		const c = byChannel.get(tx.channel) || {
			channel: tx.channel,
			count: 0,
			amount: 0,
			checked_count: 0,
			checked_amount: 0
		};
		c.count++;
		c.amount += tx.amount;
		if (tx.checked_at) {
			c.checked_count++;
			c.checked_amount += tx.amount;
		}
		byChannel.set(tx.channel, c);
	}

	const channel = (filters.channel || '').toUpperCase();
	const status = filters.status || 'all';
	const q = (filters.search || '').trim().toLowerCase();
	const transactions = rows.filter((tx) => {
		if (channel && channel !== 'ALL' && tx.channel.toUpperCase() !== channel) return false;
		if (status === 'checked' && !tx.checked_at) return false;
		if (status === 'unchecked' && tx.checked_at) return false;
		if (q) {
			const hay = `${tx.customer_name} ${tx.description} ${tx.notes} ${tx.amount}`.toLowerCase();
			if (!hay.includes(q)) return false;
		}
		return true;
	});

	const channels = [...byChannel.values()].sort((a, b) => b.amount - a.amount);
	return {
		month,
		kind,
		channels,
		totals: channels.reduce(
			(t, c) => ({
				count: t.count + c.count,
				amount: t.amount + c.amount,
				checked_count: t.checked_count + c.checked_count,
				checked_amount: t.checked_amount + c.checked_amount
			}),
			{ count: 0, amount: 0, checked_count: 0, checked_amount: 0 }
		),
		transactions
	};
}

export function setTransactionsChecked(ids: number[], checked: boolean): number {
	const clean = [...new Set(ids.map(Number).filter((n) => Number.isInteger(n) && n > 0))];
	if (clean.length === 0) return 0;
	const db = getDb();
	const stmt = db.prepare('UPDATE transactions SET checked_at = ? WHERE id = ?');
	const value = checked ? new Date().toISOString() : null;
	let changed = 0;
	db.exec('BEGIN IMMEDIATE');
	try {
		for (const id of clean) changed += Number(stmt.run(value, id).changes);
		db.exec('COMMIT');
	} catch (err) {
		db.exec('ROLLBACK');
		throw err;
	}
	return changed;
}

export function deleteTransaction(id: number): boolean {
	const db = getDb();
	const existing = db.prepare('SELECT * FROM transactions WHERE id = ?').get(id) as unknown as
		| Transaction
		| undefined;
	if (!existing) return false;
	const res = db.prepare('DELETE FROM transactions WHERE id = ?').run(id);
	if (Number(res.changes) > 0) {
		recordInputLog({
			action: 'DELETE',
			transaction_id: existing.id,
			tx_date: existing.date,
			tx_type: existing.type,
			channel: existing.channel,
			description: existing.customer_name || existing.description,
			amount: existing.amount,
			details: existing.notes ? `Catatan: ${existing.notes}` : ''
		});
		return true;
	}
	return false;
}

export function getRecentInputs(
	opts: { limit?: number; type?: string; search?: string } = {}
): RecentInputsResponse {
	const db = getDb();
	const limit = Math.min(200, Math.max(10, Math.round(Number(opts.limit) || 50)));
	const typeFilter = (opts.type || '').toUpperCase();
	const search = (opts.search || '').trim().toLowerCase();
	const likeQ = `%${search}%`;

	const txWhere: string[] = [];
	const txParams: (string | number)[] = [];
	if (typeFilter === 'IN' || typeFilter === 'OUT') {
		txWhere.push('type = ?');
		txParams.push(typeFilter);
	}
	if (search) {
		txWhere.push(
			'(LOWER(description) LIKE ? OR LOWER(customer_name) LIKE ? OR LOWER(channel) LIKE ? OR LOWER(category) LIKE ? OR LOWER(notes) LIKE ? OR date LIKE ?)'
		);
		txParams.push(likeQ, likeQ, likeQ, likeQ, likeQ, likeQ);
	}
	const txWhereSql = txWhere.length ? `WHERE ${txWhere.join(' AND ')}` : '';

	const totalTxRow = db
		.prepare(`SELECT COUNT(*) AS cnt FROM transactions ${txWhereSql}`)
		.get(...txParams) as { cnt: number };

	const transactions = db
		.prepare(
			`SELECT id, date, type, channel, category, description, customer_name, amount, notes, checked_at, created_at, updated_at
			 FROM transactions
			 ${txWhereSql}
			 ORDER BY created_at DESC, id DESC
			 LIMIT ?`
		)
		.all(...txParams, limit) as unknown as Transaction[];

	const logWhere: string[] = [];
	const logParams: (string | number)[] = [];
	if (typeFilter === 'IN' || typeFilter === 'OUT') {
		logWhere.push('tx_type = ?');
		logParams.push(typeFilter);
	}
	if (search) {
		logWhere.push(
			'(LOWER(description) LIKE ? OR LOWER(channel) LIKE ? OR LOWER(details) LIKE ? OR tx_date LIKE ?)'
		);
		logParams.push(likeQ, likeQ, likeQ, likeQ);
	}
	const logWhereSql = logWhere.length ? `WHERE ${logWhere.join(' AND ')}` : '';

	const totalLogRow = db
		.prepare(`SELECT COUNT(*) AS cnt FROM input_logs ${logWhereSql}`)
		.get(...logParams) as { cnt: number };

	const logs = db
		.prepare(
			`SELECT id, action, transaction_id, tx_date, tx_type, channel, description, amount, details, created_at
			 FROM input_logs
			 ${logWhereSql}
			 ORDER BY created_at DESC, id DESC
			 LIMIT ?`
		)
		.all(...logParams, limit) as unknown as InputLogEntry[];

	return {
		transactions,
		total_transactions: Number(totalTxRow?.cnt || 0),
		logs,
		total_logs: Number(totalLogRow?.cnt || 0)
	};
}

export const CUSTOMER_PROFILE_FIELDS = ['phone', 'address', 'area', 'account_name'] as const;
type ProfileInput = Partial<
	Record<(typeof CUSTOMER_PROFILE_FIELDS)[number] | 'notes' | 'preferred_channel' | 'name', string>
>;

function localDateParts() {
	const now = new Date();
	const y = now.getFullYear();
	const m = String(now.getMonth() + 1).padStart(2, '0');
	return { yearStart: `${y}-01-01`, monthStart: `${y}-${m}-01` };
}

const CUSTOMER_STATS_SELECT = `
	c.id, c.name, c.preferred_channel, c.notes, c.phone, c.address, c.area, c.account_name,
	COUNT(t.id) AS tx_count,
	COALESCE(SUM(t.amount), 0) AS total_amount,
	COALESCE(SUM(CASE WHEN t.date >= ? THEN t.amount ELSE 0 END), 0) AS year_amount,
	COALESCE(SUM(CASE WHEN t.date >= ? THEN t.amount ELSE 0 END), 0) AS month_amount,
	MIN(t.date) AS first_date,
	MAX(t.date) AS last_date`;

function toCustomerStats(r: CustomerWithStats): CustomerWithStats {
	return {
		...r,
		phone: r.phone || '',
		address: r.address || '',
		area: r.area || '',
		account_name: r.account_name || '',
		tx_count: Number(r.tx_count || 0),
		total_amount: Number(r.total_amount || 0),
		year_amount: Number(r.year_amount || 0),
		month_amount: Number(r.month_amount || 0)
	};
}

export function listCustomers(search = ''): CustomerWithStats[] {
	const db = getDb();
	const q = `%${search.trim().toLowerCase()}%`;
	const { yearStart, monthStart } = localDateParts();
	const rows = db
		.prepare(
			`SELECT ${CUSTOMER_STATS_SELECT}
			 FROM customers c
			 LEFT JOIN transactions t
			   ON t.type = 'IN' AND LOWER(t.customer_name) = LOWER(c.name)
			 WHERE LOWER(c.name) LIKE ? OR LOWER(c.area) LIKE ? OR LOWER(c.account_name) LIKE ? OR c.phone LIKE ?
			 GROUP BY c.id
			 ORDER BY tx_count DESC, total_amount DESC, c.name ASC`
		)
		.all(yearStart, monthStart, q, q, q, q) as unknown as CustomerWithStats[];
	return rows.map(toCustomerStats);
}

function getCustomerWithStats(customerId: number): CustomerWithStats | null {
	const db = getDb();
	const { yearStart, monthStart } = localDateParts();
	const row = db
		.prepare(
			`SELECT ${CUSTOMER_STATS_SELECT}
			 FROM customers c
			 LEFT JOIN transactions t ON t.type = 'IN' AND LOWER(t.customer_name) = LOWER(c.name)
			 WHERE c.id = ?
			 GROUP BY c.id`
		)
		.get(yearStart, monthStart, customerId) as unknown as CustomerWithStats | undefined;
	return row ? toCustomerStats(row) : null;
}

/** Customer profile + stats + transaction history, optionally filtered by year (YYYY) and month (MM). */
export function getCustomerDetail(
	customerId: number,
	filter: { year?: string; month?: string } = {}
): CustomerDetailResponse | null {
	const db = getDb();
	const customer = getCustomerWithStats(customerId);
	if (!customer) return null;

	const years = (
		db
			.prepare(
				`SELECT substr(date, 1, 4) AS year, COUNT(*) AS count, SUM(amount) AS amount
				 FROM transactions
				 WHERE type = 'IN' AND LOWER(customer_name) = LOWER(?)
				 GROUP BY year ORDER BY year DESC`
			)
			.all(customer.name) as { year: string; count: number; amount: number }[]
	).map((r) => ({ year: r.year, count: Number(r.count), amount: Number(r.amount) }));

	const year = /^\d{4}$/.test(filter.year || '') ? filter.year! : '';
	const month = year && /^(0[1-9]|1[0-2])$/.test(filter.month || '') ? filter.month! : '';

	let months: { month: string; count: number; amount: number }[] = [];
	if (year) {
		const rows = db
			.prepare(
				`SELECT substr(date, 6, 2) AS month, COUNT(*) AS count, SUM(amount) AS amount
				 FROM transactions
				 WHERE type = 'IN' AND LOWER(customer_name) = LOWER(?) AND substr(date, 1, 4) = ?
				 GROUP BY month`
			)
			.all(customer.name, year) as { month: string; count: number; amount: number }[];
		const map = new Map(rows.map((r) => [r.month, r]));
		months = Array.from({ length: 12 }, (_, i) => {
			const mm = String(i + 1).padStart(2, '0');
			const r = map.get(mm);
			return { month: mm, count: Number(r?.count || 0), amount: Number(r?.amount || 0) };
		});
	}

	const prefix = month ? `${year}-${month}` : year;
	const transactions = db
		.prepare(
			`SELECT * FROM transactions
			 WHERE type = 'IN' AND LOWER(customer_name) = LOWER(?) AND date LIKE ?
			 ORDER BY date DESC, id DESC`
		)
		.all(customer.name, `${prefix}%`) as unknown as Transaction[];

	const channelMap = new Map<string, { count: number; amount: number }>();
	for (const tx of transactions) {
		const c = channelMap.get(tx.channel) || { count: 0, amount: 0 };
		c.count++;
		c.amount += tx.amount;
		channelMap.set(tx.channel, c);
	}

	return {
		customer,
		years,
		months,
		filter: { year, month },
		period: {
			count: transactions.length,
			amount: transactions.reduce((s, t) => s + t.amount, 0),
			by_channel: [...channelMap.entries()]
				.map(([label, v]) => ({ label, ...v }))
				.sort((a, b) => b.amount - a.amount)
		},
		transactions
	};
}

function cleanProfile(input: ProfileInput) {
	const out: Partial<Record<(typeof CUSTOMER_PROFILE_FIELDS)[number], string>> = {};
	for (const f of CUSTOMER_PROFILE_FIELDS) {
		if (input[f] !== undefined) {
			out[f] =
				f === 'address'
					? String(input[f]).trim().slice(0, 500)
					: normalizeName(String(input[f])).slice(0, 200);
		}
	}
	return out;
}

export function createCustomer(input: ProfileInput & { name: string }): CustomerWithStats {
	const db = getDb();
	const name = normalizeName(input.name);
	if (!name) throw new Error('Nama pelanggan wajib diisi');
	const preferred = normalizeName(input.preferred_channel || 'BCA') || 'BCA';
	const notes = normalizeName(input.notes || '');
	const p = cleanProfile(input);

	const res = db
		.prepare(
			`INSERT INTO customers (name, preferred_channel, notes, phone, address, area, account_name)
			 VALUES (?, ?, ?, ?, ?, ?, ?)`
		)
		.run(name, preferred, notes, p.phone || '', p.address || '', p.area || '', p.account_name || '');

	return getCustomerWithStats(Number(res.lastInsertRowid))!;
}

export function updateCustomer(id: number, input: ProfileInput): CustomerWithStats | null {
	const db = getDb();
	const old = db.prepare('SELECT * FROM customers WHERE id = ?').get(id) as
		| { id: number; name: string; preferred_channel: string; notes: string }
		| undefined;
	if (!old) return null;

	const newName = input.name !== undefined ? normalizeName(input.name) : old.name;
	if (!newName) throw new Error('Nama pelanggan tidak boleh kosong');
	const newChannel =
		input.preferred_channel !== undefined
			? normalizeName(input.preferred_channel) || 'BCA'
			: old.preferred_channel;
	const newNotes = input.notes !== undefined ? normalizeName(input.notes) : old.notes;
	const p = cleanProfile(input);

	db.exec('BEGIN IMMEDIATE');
	try {
		db.prepare('UPDATE customers SET name = ?, preferred_channel = ?, notes = ? WHERE id = ?').run(
			newName,
			newChannel,
			newNotes,
			id
		);
		for (const [field, value] of Object.entries(p)) {
			// field comes from the fixed CUSTOMER_PROFILE_FIELDS list, safe to interpolate
			db.prepare(`UPDATE customers SET ${field} = ? WHERE id = ?`).run(value, id);
		}
		if (old.name !== newName) {
			db.prepare(
				`UPDATE transactions
				 SET customer_name = ?, description = CASE WHEN LOWER(description) = LOWER(?) THEN ? ELSE description END
				 WHERE type = 'IN' AND LOWER(customer_name) = LOWER(?)`
			).run(newName, old.name, newName, old.name);
		}
		db.exec('COMMIT');
	} catch (err) {
		db.exec('ROLLBACK');
		throw err;
	}

	return getCustomerWithStats(id);
}

export function deleteCustomer(id: number): boolean {
	const db = getDb();
	const res = db.prepare('DELETE FROM customers WHERE id = ?').run(id);
	return Number(res.changes) > 0;
}

export function mergeCustomers(sourceId: number, targetId: number): { updatedTransactions: number } {
	if (sourceId === targetId) throw new Error('Pilih dua pelanggan yang berbeda');
	const db = getDb();
	const source = db.prepare('SELECT id, name FROM customers WHERE id = ?').get(sourceId) as
		| { id: number; name: string }
		| undefined;
	const target = db.prepare('SELECT id, name FROM customers WHERE id = ?').get(targetId) as
		| { id: number; name: string }
		| undefined;
	if (!source || !target) throw new Error('Pelanggan tidak ditemukan');

	db.exec('BEGIN IMMEDIATE');
	try {
		const upd = db
			.prepare(
				`UPDATE transactions
				 SET customer_name = ?,
				     description = CASE WHEN LOWER(description) = LOWER(?) THEN ? ELSE description END
				 WHERE type = 'IN' AND LOWER(customer_name) = LOWER(?)`
			)
			.run(target.name, source.name, target.name, source.name);

		// Keep profile details from the duplicate when the main record has none
		for (const f of ['phone', 'address', 'area', 'account_name', 'notes']) {
			db.prepare(
				`UPDATE customers SET ${f} = (SELECT ${f} FROM customers WHERE id = ?) WHERE id = ? AND ${f} = ''`
			).run(sourceId, targetId);
		}
		db.prepare('DELETE FROM customers WHERE id = ?').run(sourceId);
		db.exec('COMMIT');
		return { updatedTransactions: Number(upd.changes || 0) };
	} catch (err) {
		db.exec('ROLLBACK');
		throw err;
	}
}

export function listItems(search = ''): CatalogItemWithStats[] {
	const db = getDb();
	const q = `%${search.trim().toLowerCase()}%`;
	const rows = db
		.prepare(
			`SELECT
				i.id,
				i.name,
				i.category,
				i.last_price,
				COUNT(t.id) AS tx_count,
				COALESCE(SUM(t.amount), 0) AS total_spent,
				MAX(t.date) AS last_date
			 FROM items i
			 LEFT JOIN transactions t
			   ON t.type = 'OUT' AND UPPER(t.channel) = 'BARANG' AND LOWER(t.description) = LOWER(i.name)
			 WHERE LOWER(i.name) LIKE ? OR LOWER(i.category) LIKE ?
			 GROUP BY i.id
			 ORDER BY tx_count DESC, i.name ASC`
		)
		.all(q, q) as unknown as CatalogItemWithStats[];

	return rows.map((r) => ({
		...r,
		last_price: Number(r.last_price || 0),
		tx_count: Number(r.tx_count || 0),
		total_spent: Number(r.total_spent || 0)
	}));
}

export function createItem(input: {
	name: string;
	category?: string;
	last_price?: number;
}): CatalogItemWithStats {
	const db = getDb();
	const name = normalizeName(input.name);
	if (!name) throw new Error('Nama barang wajib diisi');
	const category = normalizeName(input.category || 'Lainnya') || 'Lainnya';
	const last_price = Math.max(0, Math.round(Number(input.last_price || 0)));

	const res = db
		.prepare('INSERT INTO items (name, category, last_price) VALUES (?, ?, ?)')
		.run(name, category, last_price);

	return {
		id: Number(res.lastInsertRowid),
		name,
		category,
		last_price,
		tx_count: 0,
		total_spent: 0,
		last_date: null
	};
}

export function updateItem(
	id: number,
	input: { name?: string; category?: string; last_price?: number }
): CatalogItemWithStats | null {
	const db = getDb();
	const old = db.prepare('SELECT * FROM items WHERE id = ?').get(id) as
		| { id: number; name: string; category: string; last_price: number }
		| undefined;
	if (!old) return null;

	const newName = input.name !== undefined ? normalizeName(input.name) : old.name;
	if (!newName) throw new Error('Nama barang tidak boleh kosong');
	const newCat =
		input.category !== undefined ? normalizeName(input.category) || 'Lainnya' : old.category;
	const newPrice =
		input.last_price !== undefined
			? Math.max(0, Math.round(Number(input.last_price)))
			: old.last_price;

	db.exec('BEGIN IMMEDIATE');
	try {
		db.prepare('UPDATE items SET name = ?, category = ?, last_price = ? WHERE id = ?').run(
			newName,
			newCat,
			newPrice,
			id
		);
		if (old.name !== newName || old.category !== newCat) {
			db.prepare(
				`UPDATE transactions
				 SET description = ?, category = ?
				 WHERE type = 'OUT' AND UPPER(channel) = 'BARANG' AND LOWER(description) = LOWER(?)`
			).run(newName, newCat, old.name);
		}
		db.exec('COMMIT');
	} catch (err) {
		db.exec('ROLLBACK');
		throw err;
	}

	const list = listItems('');
	return list.find((i) => i.id === id) || null;
}

export function deleteItem(id: number): boolean {
	const db = getDb();
	const res = db.prepare('DELETE FROM items WHERE id = ?').run(id);
	return Number(res.changes) > 0;
}

export function getReportData(year: number, focusMonth: string): ReportResponse {
	const db = getDb();
	const settings = getSettings();

	const yearStart = `${year}-01-01`;
	const nextYearStart = `${year + 1}-01-01`;

	const yearOpening = settings.opening_balance + getNetBeforeDate(yearStart);

	const yearTxs = db
		.prepare(
			`SELECT id, date, type, channel, category, description, customer_name, amount
			 FROM transactions
			 WHERE date >= ? AND date < ?
			 ORDER BY date ASC, id ASC`
		)
		.all(yearStart, nextYearStart) as unknown as Pick<
		Transaction,
		'id' | 'date' | 'type' | 'channel' | 'category' | 'description' | 'customer_name' | 'amount'
	>[];

	const monthMap = new Map<
		number,
		{
			total_in: number;
			total_out: number;
			out_payout: number;
			out_barang: number;
			tx_count: number;
		}
	>();
	for (let m = 1; m <= 12; m++) {
		monthMap.set(m, { total_in: 0, total_out: 0, out_payout: 0, out_barang: 0, tx_count: 0 });
	}

	const yearInByCh = new Map<string, { amount: number; count: number }>();
	const yearOutByCat = new Map<string, { amount: number; count: number }>();
	const yearCustMap = new Map<
		string,
		{ name: string; total_amount: number; tx_count: number; channels: Map<string, number> }
	>();

	for (const tx of yearTxs) {
		const mNum = Number(tx.date.slice(5, 7));
		const bucket = monthMap.get(mNum);
		if (bucket) {
			bucket.tx_count++;
			if (tx.type === 'IN') {
				bucket.total_in += tx.amount;
			} else {
				bucket.total_out += tx.amount;
				if (tx.channel.toUpperCase() === 'PAYOUT') bucket.out_payout += tx.amount;
				else bucket.out_barang += tx.amount;
			}
		}

		if (tx.type === 'IN') {
			const cur = yearInByCh.get(tx.channel) || { amount: 0, count: 0 };
			cur.amount += tx.amount;
			cur.count++;
			yearInByCh.set(tx.channel, cur);

			if (tx.customer_name) {
				const key = tx.customer_name.toLowerCase();
				const c = yearCustMap.get(key) || {
					name: tx.customer_name,
					total_amount: 0,
					tx_count: 0,
					channels: new Map<string, number>()
				};
				c.total_amount += tx.amount;
				c.tx_count++;
				c.channels.set(tx.channel, (c.channels.get(tx.channel) || 0) + 1);
				yearCustMap.set(key, c);
			}
		} else {
			const catLabel =
				tx.channel.toUpperCase() === 'PAYOUT' ? 'PAYOUT (Tarik Kas)' : tx.category || 'Belanja Barang';
			const cur = yearOutByCat.get(catLabel) || { amount: 0, count: 0 };
			cur.amount += tx.amount;
			cur.count++;
			yearOutByCat.set(catLabel, cur);
		}
	}

	let running = yearOpening;
	let yearIn = 0;
	let yearOut = 0;
	let yearPayout = 0;
	let yearBarang = 0;
	let yearCount = 0;

	const yearly_months: YearlyMonthRow[] = [];
	for (let m = 1; m <= 12; m++) {
		const b = monthMap.get(m)!;
		const open = running;
		const net = b.total_in - b.total_out;
		running = open + net;

		yearIn += b.total_in;
		yearOut += b.total_out;
		yearPayout += b.out_payout;
		yearBarang += b.out_barang;
		yearCount += b.tx_count;

		yearly_months.push({
			month: `${year}-${String(m).padStart(2, '0')}`,
			month_num: m,
			opening_balance: open,
			total_in: b.total_in,
			total_out: b.total_out,
			net,
			closing_balance: running,
			out_payout: b.out_payout,
			out_barang: b.out_barang,
			tx_count: b.tx_count
		});
	}

	// Daily & focus month breakdowns
	const [fy, fm] = focusMonth.split('-').map(Number);
	const daysInMonth = new Date(fy, fm, 0).getDate();
	const focusLedger = getMonthLedger(focusMonth);

	const dailyMap = new Map<number, { inAmt: number; outAmt: number }>();
	const monthInByCh = new Map<string, { amount: number; count: number }>();
	const monthOutByCat = new Map<string, { amount: number; count: number }>();
	const monthCustMap = new Map<
		string,
		{ name: string; total_amount: number; tx_count: number; channels: Map<string, number> }
	>();

	for (const tx of focusLedger.transactions) {
		const day = Number(tx.date.slice(8, 10));
		const d = dailyMap.get(day) || { inAmt: 0, outAmt: 0 };
		if (tx.type === 'IN') {
			d.inAmt += tx.amount;
			const cur = monthInByCh.get(tx.channel) || { amount: 0, count: 0 };
			cur.amount += tx.amount;
			cur.count++;
			monthInByCh.set(tx.channel, cur);

			if (tx.customer_name) {
				const key = tx.customer_name.toLowerCase();
				const c = monthCustMap.get(key) || {
					name: tx.customer_name,
					total_amount: 0,
					tx_count: 0,
					channels: new Map<string, number>()
				};
				c.total_amount += tx.amount;
				c.tx_count++;
				c.channels.set(tx.channel, (c.channels.get(tx.channel) || 0) + 1);
				monthCustMap.set(key, c);
			}
		} else {
			d.outAmt += tx.amount;
			const catLabel =
				tx.channel.toUpperCase() === 'PAYOUT' ? 'PAYOUT (Tarik Kas)' : tx.category || 'Belanja Barang';
			const cur = monthOutByCat.get(catLabel) || { amount: 0, count: 0 };
			cur.amount += tx.amount;
			cur.count++;
			monthOutByCat.set(catLabel, cur);
		}
		dailyMap.set(day, d);
	}

	let dayBal = focusLedger.summary.opening_balance;
	const daily_cashflow: DailyCashflowRow[] = [];
	for (let d = 1; d <= daysInMonth; d++) {
		const entry = dailyMap.get(d) || { inAmt: 0, outAmt: 0 };
		dayBal += entry.inAmt - entry.outAmt;
		daily_cashflow.push({
			day: d,
			date: `${focusMonth}-${String(d).padStart(2, '0')}`,
			total_in: entry.inAmt,
			total_out: entry.outAmt,
			end_balance: dayBal
		});
	}

	const toBreakdown = (m: Map<string, { amount: number; count: number }>): BreakdownItem[] =>
		[...m.entries()]
			.map(([label, v]) => ({ label, amount: v.amount, count: v.count }))
			.sort((a, b) => b.amount - a.amount);

	const toTopCustomers = (
		m: Map<string, { name: string; total_amount: number; tx_count: number; channels: Map<string, number> }>
	): TopCustomerRow[] =>
		[...m.values()]
			.map((v) => {
				let preferred = 'BCA';
				let best = -1;
				for (const [ch, cnt] of v.channels.entries()) {
					if (cnt > best) {
						best = cnt;
						preferred = ch;
					}
				}
				return {
					name: v.name,
					total_amount: v.total_amount,
					tx_count: v.tx_count,
					preferred_channel: preferred
				};
			})
			.sort((a, b) => b.total_amount - a.total_amount)
			.slice(0, 15);

	return {
		year,
		month: focusMonth,
		year_totals: {
			opening_balance: yearOpening,
			total_in: yearIn,
			total_out: yearOut,
			net: yearIn - yearOut,
			closing_balance: running,
			out_payout: yearPayout,
			out_barang: yearBarang,
			tx_count: yearCount
		},
		yearly_months,
		daily_cashflow,
		month_in_by_channel: toBreakdown(monthInByCh),
		year_in_by_channel: toBreakdown(yearInByCh),
		month_out_by_category: toBreakdown(monthOutByCat),
		year_out_by_category: toBreakdown(yearOutByCat),
		top_customers_month: toTopCustomers(monthCustMap),
		top_customers_year: toTopCustomers(yearCustMap)
	};
}

export function exportBackup(): BackupPayload {
	const db = getDb();
	const settings = getSettings();
	const transactions = db
		.prepare(
			`SELECT date, type, channel, category, description, customer_name, amount, notes, checked_at, created_at, updated_at
			 FROM transactions ORDER BY date ASC, id ASC`
		)
		.all() as unknown as Omit<Transaction, 'id'>[];
	const customers = db
		.prepare(
			'SELECT name, preferred_channel, notes, phone, address, area, account_name FROM customers ORDER BY name ASC'
		)
		.all() as BackupPayload['customers'];
	const items = db
		.prepare('SELECT name, category, last_price FROM items ORDER BY name ASC')
		.all() as { name: string; category: string; last_price: number }[];

	return {
		version: 1,
		exported_at: new Date().toISOString(),
		app: 'warung-prana-kas',
		settings: {
			shop_name: settings.shop_name,
			opening_balance: settings.opening_balance,
			opening_configured: settings.opening_configured,
			payment_channels: settings.payment_channels,
			expense_categories: settings.expense_categories
		},
		transactions,
		customers,
		items
	};
}

export function restoreBackup(payload: BackupPayload): {
	transactionsRestored: number;
	customersRestored: number;
	itemsRestored: number;
} {
	if (!payload || payload.app !== 'warung-prana-kas' || !Array.isArray(payload.transactions)) {
		throw new Error('File backup tidak valid atau bukan format Warung Prana');
	}

	const db = getDb();
	db.exec('BEGIN IMMEDIATE');
	try {
		db.exec('DELETE FROM transactions; DELETE FROM customers; DELETE FROM items;');

		if (payload.settings) {
			if (payload.settings.shop_name) {
				setSettingRaw('shop_name', normalizeName(payload.settings.shop_name) || 'Warung Prana');
			}
			if (typeof payload.settings.opening_balance === 'number') {
				setSettingRaw('opening_balance', String(Math.round(payload.settings.opening_balance)));
			}
			setSettingRaw('opening_configured', payload.settings.opening_configured ? '1' : '0');
			if (Array.isArray(payload.settings.payment_channels) && payload.settings.payment_channels.length > 0) {
				setSettingRaw('payment_channels', JSON.stringify(payload.settings.payment_channels));
			}
			if (Array.isArray(payload.settings.expense_categories) && payload.settings.expense_categories.length > 0) {
				setSettingRaw('expense_categories', JSON.stringify(payload.settings.expense_categories));
			}
		}

		const insCust = db.prepare(
			`INSERT OR IGNORE INTO customers (name, preferred_channel, notes, phone, address, area, account_name)
			 VALUES (?, ?, ?, ?, ?, ?, ?)`
		);
		let custCount = 0;
		for (const c of payload.customers || []) {
			const name = normalizeName(c.name || '');
			if (!name) continue;
			insCust.run(
				name,
				normalizeName(c.preferred_channel || 'BCA') || 'BCA',
				normalizeName(c.notes || ''),
				normalizeName(c.phone || ''),
				(c.address || '').trim(),
				normalizeName(c.area || ''),
				normalizeName(c.account_name || '')
			);
			custCount++;
		}

		const insItem = db.prepare(
			'INSERT OR IGNORE INTO items (name, category, last_price) VALUES (?, ?, ?)'
		);
		let itemCount = 0;
		for (const it of payload.items || []) {
			const name = normalizeName(it.name || '');
			if (!name) continue;
			insItem.run(
				name,
				normalizeName(it.category || 'Lainnya') || 'Lainnya',
				Math.max(0, Math.round(Number(it.last_price || 0)))
			);
			itemCount++;
		}

		const insTx = db.prepare(
			`INSERT INTO transactions (date, type, channel, category, description, customer_name, amount, notes, checked_at, created_at, updated_at)
			 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
		);
		let txCount = 0;
		const now = new Date().toISOString();
		for (const tx of payload.transactions) {
			const amount = Math.round(Number(tx.amount));
			if (!tx.date || !/^\d{4}-\d{2}-\d{2}$/.test(tx.date) || amount <= 0) continue;
			const type: TransactionType = tx.type === 'OUT' ? 'OUT' : 'IN';
			insTx.run(
				tx.date,
				type,
				normalizeName(tx.channel || (type === 'IN' ? 'BCA' : 'PAYOUT')),
				normalizeName(tx.category || ''),
				normalizeName(tx.description || ''),
				normalizeName(tx.customer_name || ''),
				amount,
				normalizeName(tx.notes || ''),
				tx.checked_at || null,
				tx.created_at || now,
				tx.updated_at || now
			);
			txCount++;
		}

		db.exec('COMMIT');
		return {
			transactionsRestored: txCount,
			customersRestored: custCount,
			itemsRestored: itemCount
		};
	} catch (err) {
		db.exec('ROLLBACK');
		throw err;
	}
}
