import ExcelJS from 'exceljs';
import { getSettings } from './db';
import type { TransactionType } from '$lib/types';

export const IMPORT_SHEET_NAME = 'Transaksi';

/** Template columns, in order. `key` is used internally; `header` is what users see. */
export const IMPORT_COLUMNS = [
	{ key: 'date', header: 'Tanggal', width: 14 },
	{ key: 'type', header: 'Tipe', width: 8 },
	{ key: 'channel', header: 'Metode', width: 12 },
	{ key: 'name', header: 'Pelanggan / Barang', width: 30 },
	{ key: 'category', header: 'Kategori', width: 20 },
	{ key: 'amount', header: 'Nominal', width: 14 },
	{ key: 'notes', header: 'Catatan', width: 28 }
] as const;

type ColumnKey = (typeof IMPORT_COLUMNS)[number]['key'];

export interface ImportRow {
	row: number;
	date: string;
	type: TransactionType;
	channel: string;
	name: string;
	category: string;
	amount: number;
	notes: string;
}

export interface ImportError {
	row: number;
	message: string;
}

export interface ImportParseResult {
	rows: ImportRow[];
	errors: ImportError[];
	summary: {
		count: number;
		count_in: number;
		count_out: number;
		total_in: number;
		total_out: number;
		first_date: string | null;
		last_date: string | null;
	};
}

const HEADER_ALIASES: Record<ColumnKey, string[]> = {
	date: ['tanggal', 'tgl', 'date'],
	type: ['tipe', 'jenis', 'type'],
	channel: ['metode', 'channel', 'metode / tipe'],
	name: ['pelanggan / barang', 'pelanggan', 'barang', 'keterangan', 'deskripsi', 'description'],
	category: ['kategori', 'category'],
	amount: ['nominal', 'jumlah', 'amount'],
	notes: ['catatan', 'notes', 'note']
};

const HEADER_FILL = 'FF0F766E';

function styleHeader(row: ExcelJS.Row) {
	row.height = 22;
	row.eachCell((cell) => {
		cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
		cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: HEADER_FILL } };
		cell.alignment = { vertical: 'middle', horizontal: 'center' };
	});
}

export async function generateImportTemplate(): Promise<Buffer> {
	const settings = getSettings();
	const inChannels = settings.payment_channels;
	const outChannels = ['PAYOUT', 'BARANG'];
	const categories = settings.expense_categories;

	const wb = new ExcelJS.Workbook();
	wb.creator = settings.shop_name;
	wb.created = new Date();

	// --- Sheet 1: Transaksi (the one that gets imported) ---
	const ws = wb.addWorksheet(IMPORT_SHEET_NAME, { views: [{ state: 'frozen', ySplit: 1 }] });
	ws.columns = IMPORT_COLUMNS.map((c) => ({ key: c.key, width: c.width }));
	styleHeader(ws.addRow(IMPORT_COLUMNS.map((c) => c.header)));

	// --- Sheet 2: Daftar (lists used by dropdown validation) ---
	const lists = wb.addWorksheet('Daftar');
	lists.columns = [
		{ header: 'Tipe', key: 'type', width: 10 },
		{ header: 'Metode', key: 'channel', width: 14 },
		{ header: 'Kategori Barang', key: 'category', width: 24 }
	];
	styleHeader(lists.getRow(1));
	const allChannels = [...inChannels, ...outChannels];
	const listLen = Math.max(2, allChannels.length, categories.length);
	for (let i = 0; i < listLen; i++) {
		lists.addRow([['IN', 'OUT'][i] ?? null, allChannels[i] ?? null, categories[i] ?? null]);
	}

	const MAX_ROWS = 5000;
	for (let r = 2; r <= MAX_ROWS; r++) {
		ws.getCell(`A${r}`).numFmt = 'dd/mm/yyyy';
		ws.getCell(`A${r}`).dataValidation = {
			type: 'date',
			operator: 'greaterThan',
			allowBlank: true,
			formulae: [new Date(2000, 0, 1)],
			showErrorMessage: true,
			errorTitle: 'Tanggal tidak valid',
			error: 'Isi tanggal, contoh 05/01/2026'
		};
		ws.getCell(`B${r}`).dataValidation = {
			type: 'list',
			allowBlank: true,
			formulae: [`Daftar!$A$2:$A$3`],
			showErrorMessage: true,
			errorTitle: 'Tipe tidak valid',
			error: 'Pilih IN (masuk) atau OUT (keluar)'
		};
		ws.getCell(`C${r}`).dataValidation = {
			type: 'list',
			allowBlank: true,
			formulae: [`Daftar!$B$2:$B$${allChannels.length + 1}`],
			showErrorMessage: false
		};
		ws.getCell(`E${r}`).dataValidation = {
			type: 'list',
			allowBlank: true,
			formulae: [`Daftar!$C$2:$C$${categories.length + 1}`],
			showErrorMessage: false
		};
		ws.getCell(`F${r}`).numFmt = '#,##0';
	}

	// --- Sheet 3: Petunjuk ---
	const help = wb.addWorksheet('Petunjuk');
	help.columns = [{ width: 22 }, { width: 90 }];
	const title = help.addRow([`${settings.shop_name} — Format Import Transaksi`]);
	title.font = { bold: true, size: 14, color: { argb: HEADER_FILL } };
	help.addRow([]);
	const lines: [string, string][] = [
		['Cara pakai', `Isi data di sheet "${IMPORT_SHEET_NAME}" mulai baris ke-2. Satu baris = satu transaksi. Jangan ubah judul kolom.`],
		['Tanggal', 'Wajib. Format tanggal Excel atau teks DD/MM/YYYY atau YYYY-MM-DD.'],
		['Tipe', 'IN = uang masuk, OUT = uang keluar. Boleh dikosongkan: PAYOUT/BARANG otomatis OUT, lainnya IN.'],
		['Metode', `IN: ${inChannels.join(', ')} (metode baru otomatis ditambahkan). OUT: PAYOUT (tarik kas) atau BARANG (belanja).`],
		['Pelanggan / Barang', 'IN: nama pelanggan (boleh kosong). OUT BARANG: nama barang. OUT PAYOUT: boleh kosong.'],
		['Kategori', `Hanya untuk OUT BARANG. Contoh: ${categories.join(', ')}. Kosong = "Lainnya".`],
		['Nominal', 'Wajib, angka lebih dari 0 tanpa "Rp" (contoh 45000).'],
		['Catatan', 'Opsional.'],
		['Saldo awal', 'Saldo awal tidak diimport. Atur di menu Pengaturan → Saldo Awal Keseluruhan.'],
		['Mode import', 'Tambahkan = data lama tetap ada. Ganti Semua = hapus semua transaksi, pelanggan & barang lalu isi dari file.']
	];
	for (const [k, v] of lines) {
		const r = help.addRow([k, v]);
		r.getCell(1).font = { bold: true };
		r.getCell(2).alignment = { wrapText: true, vertical: 'top' };
	}
	help.addRow([]);
	const exHead = help.addRow(['Contoh baris']);
	exHead.font = { bold: true };
	const exHeader = help.addRow(IMPORT_COLUMNS.map((c) => c.header));
	exHeader.font = { bold: true };
	help.addRow(['05/01/2026', 'IN', 'BCA', 'Maria Ibu', '', 44000, '']);
	help.addRow(['05/01/2026', 'IN', 'DANA', 'Aldi', '', 40000, '']);
	help.addRow(['06/01/2026', 'OUT', 'PAYOUT', '', '', 500000, 'Tarik kas']);
	help.addRow(['07/01/2026', 'OUT', 'BARANG', 'Plastik Sampah 60x100', 'Plastik & Kemasan', 122000, '']);

	const arrayBuf = await wb.xlsx.writeBuffer();
	return Buffer.from(arrayBuf);
}

function cellText(value: ExcelJS.CellValue): string {
	if (value == null) return '';
	if (value instanceof Date) return value.toISOString();
	if (typeof value === 'object') {
		if ('richText' in value) return value.richText.map((t) => t.text).join('');
		if ('result' in value) return cellText(value.result as ExcelJS.CellValue);
		if ('text' in value) return String(value.text);
		return '';
	}
	return String(value);
}

function cellRaw(value: ExcelJS.CellValue): unknown {
	if (value && typeof value === 'object' && !(value instanceof Date) && 'result' in value) {
		return value.result;
	}
	return value;
}

function pad(n: number): string {
	return String(n).padStart(2, '0');
}

function isValidYmd(y: number, m: number, d: number): boolean {
	if (y < 2000 || y > 2100 || m < 1 || m > 12 || d < 1) return false;
	return d <= new Date(y, m, 0).getDate();
}

/** Returns YYYY-MM-DD or null. Excel dates come back from ExcelJS as UTC-midnight Date objects. */
export function parseImportDate(raw: unknown): string | null {
	if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
		// Add 12h so dates stored a few hours off midnight (timezone drift) round to the right day.
		const d = new Date(raw.getTime() + 12 * 3600 * 1000);
		return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
	}
	if (typeof raw === 'number' && raw > 30000 && raw < 80000) {
		// Excel serial date
		const d = new Date(Date.UTC(1899, 11, 30) + Math.round(raw) * 86400000);
		return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
	}
	const s = String(raw ?? '').trim();
	let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
	if (m) {
		const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
		return isValidYmd(y, mo, d) ? `${y}-${pad(mo)}-${pad(d)}` : null;
	}
	m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
	if (m) {
		const [d, mo, y] = [Number(m[1]), Number(m[2]), Number(m[3])];
		return isValidYmd(y, mo, d) ? `${y}-${pad(mo)}-${pad(d)}` : null;
	}
	return null;
}

function parseAmount(raw: unknown): number {
	if (typeof raw === 'number') return Math.round(raw);
	const s = String(raw ?? '')
		.replace(/rp/i, '')
		.replace(/\s/g, '');
	if (!s) return NaN;
	// Indonesian format: 45.000 or 45.000,50 → strip thousands dots, comma as decimal
	const normalized = s.replace(/\./g, '').replace(',', '.');
	const n = Number(normalized);
	return Number.isFinite(n) ? Math.round(n) : NaN;
}

function clean(s: string): string {
	return s.trim().replace(/\s+/g, ' ');
}

export async function parseImportWorkbook(buf: ArrayBuffer | Buffer): Promise<ImportParseResult> {
	const wb = new ExcelJS.Workbook();
	try {
		await wb.xlsx.load(buf as ArrayBuffer);
	} catch {
		throw new Error('File bukan Excel (.xlsx) yang valid');
	}

	const ws = wb.getWorksheet(IMPORT_SHEET_NAME) ?? wb.worksheets[0];
	if (!ws) throw new Error('File Excel tidak memiliki sheet');

	// Locate header row within the first 10 rows
	let headerRowNum = 0;
	const colMap: Partial<Record<ColumnKey, number>> = {};
	for (let r = 1; r <= Math.min(10, ws.rowCount); r++) {
		const row = ws.getRow(r);
		const found: Partial<Record<ColumnKey, number>> = {};
		row.eachCell((cell, colNum) => {
			const text = clean(cellText(cell.value)).toLowerCase();
			for (const [key, aliases] of Object.entries(HEADER_ALIASES) as [ColumnKey, string[]][]) {
				if (found[key] === undefined && aliases.includes(text)) found[key] = colNum;
			}
		});
		if (found.date !== undefined && found.amount !== undefined) {
			headerRowNum = r;
			Object.assign(colMap, found);
			break;
		}
	}
	if (!headerRowNum) {
		throw new Error(
			`Judul kolom tidak ditemukan. Gunakan template import (kolom wajib: Tanggal, Nominal).`
		);
	}

	const settings = getSettings();
	const knownIn = new Map(settings.payment_channels.map((c) => [c.toUpperCase(), c]));

	const rows: ImportRow[] = [];
	const errors: ImportError[] = [];

	const get = (row: ExcelJS.Row, key: ColumnKey) =>
		colMap[key] !== undefined ? row.getCell(colMap[key]!).value : null;

	for (let r = headerRowNum + 1; r <= ws.rowCount; r++) {
		const row = ws.getRow(r);
		const rawDate = cellRaw(get(row, 'date'));
		const rawAmount = cellRaw(get(row, 'amount'));
		const typeText = clean(cellText(get(row, 'type'))).toUpperCase();
		let channel = clean(cellText(get(row, 'channel')));
		const name = clean(cellText(get(row, 'name')));
		const category = clean(cellText(get(row, 'category')));
		const notes = clean(cellText(get(row, 'notes')));

		const isEmpty =
			(rawDate == null || rawDate === '') &&
			(rawAmount == null || rawAmount === '') &&
			!typeText &&
			!channel &&
			!name &&
			!notes;
		if (isEmpty) continue;

		const date = parseImportDate(rawDate);
		if (!date) {
			errors.push({ row: r, message: 'Tanggal kosong / tidak valid' });
			continue;
		}

		const amount = parseAmount(rawAmount);
		if (!Number.isFinite(amount) || amount <= 0) {
			errors.push({ row: r, message: 'Nominal harus angka lebih dari 0' });
			continue;
		}

		const chUpper = channel.toUpperCase();
		let type: TransactionType;
		if (['IN', 'MASUK', 'PEMASUKAN'].includes(typeText)) type = 'IN';
		else if (['OUT', 'KELUAR', 'PENGELUARAN'].includes(typeText)) type = 'OUT';
		else if (!typeText) type = chUpper === 'PAYOUT' || chUpper === 'BARANG' ? 'OUT' : 'IN';
		else {
			errors.push({ row: r, message: `Tipe "${typeText}" tidak dikenal (pakai IN / OUT)` });
			continue;
		}

		if (type === 'OUT') {
			if (chUpper !== 'PAYOUT' && chUpper !== 'BARANG') {
				if (chUpper) {
					errors.push({ row: r, message: `Metode OUT harus PAYOUT atau BARANG, bukan "${channel}"` });
					continue;
				}
				channel = name ? 'BARANG' : 'PAYOUT';
			} else {
				channel = chUpper;
			}
		} else {
			if (chUpper === 'PAYOUT' || chUpper === 'BARANG') {
				errors.push({ row: r, message: `Metode ${chUpper} hanya untuk tipe OUT` });
				continue;
			}
			if (!channel) {
				errors.push({ row: r, message: 'Metode pemasukan wajib diisi (misal BCA / DANA)' });
				continue;
			}
			channel = knownIn.get(chUpper) ?? channel;
		}

		rows.push({ row: r, date, type, channel, name, category, amount, notes });
	}

	const ins = rows.filter((x) => x.type === 'IN');
	const outs = rows.filter((x) => x.type === 'OUT');
	const dates = rows.map((x) => x.date).sort();

	return {
		rows,
		errors,
		summary: {
			count: rows.length,
			count_in: ins.length,
			count_out: outs.length,
			total_in: ins.reduce((s, x) => s + x.amount, 0),
			total_out: outs.reduce((s, x) => s + x.amount, 0),
			first_date: dates[0] ?? null,
			last_date: dates[dates.length - 1] ?? null
		}
	};
}
