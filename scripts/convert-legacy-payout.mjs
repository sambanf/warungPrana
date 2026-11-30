// Convert the old "Warung Prana Payout.xlsx" ledger into the app's import template format.
//
// Usage:
//   node scripts/convert-legacy-payout.mjs "Warung Prana Payout.xlsx" "Warung Prana Import.xlsx"
//
// The old workbook has one sheet per year ("Transfer Dan QR 2024" starts Dec 2022), columns:
//   A Tanggal (day number, a full date, or blank = same day as previous row)
//   B DESCRIPTION (BCA / DANA / QR / QR Baru / PAYOUT / BARANG / free-text item name)
//   C IN, D OUT, E running Total, F Details (customer or item name)
// Month boundaries are marked by header rows ("Januari 2025", or a date in column A with no amounts);
// a few months have no header, so a large drop in the day number is treated as the next month.

import ExcelJS from 'exceljs';

const [, , inputPath, outputPath = 'Warung Prana Import.xlsx'] = process.argv;
if (!inputPath) {
	console.error('Usage: node scripts/convert-legacy-payout.mjs <legacy.xlsx> [output.xlsx]');
	process.exit(1);
}

const MONTHS = {
	januari: 1, january: 1, februari: 2, february: 2, maret: 3, march: 3, april: 4, mei: 5, may: 5,
	juni: 6, june: 6, juli: 7, july: 7, agustus: 8, august: 8, september: 9, oktober: 10, october: 10,
	november: 11, desember: 12, december: 12
};

const IN_CHANNELS = { BCA: 'BCA', DANA: 'DANA', QR: 'QRIS', 'QR BARU': 'QRIS', QRIS: 'QRIS', TUNAI: 'Tunai' };
const UNKNOWN_IN_CHANNEL = 'Lainnya';

const CATEGORY_RULES = [
	['Plastik & Kemasan', /pla?st|plstik|cup|kemasan|pouch|ziplock|cling|wrap|kertas|piring|cake case|tatakan|sarung tangan|lakban|keresek|merpati/i],
	['Bahan Kue & Masak', /bihun|blue ?band|gula|palm|donat|nutrijel|terigu|fermipan|coklat|colatta|bensdorp|kecap|citrun|wijsman|myvla|sifon/i],
	['Minuman & Air', /aqua|minral|mineral|panfila|fanfila|cleo|galon/i],
	['Tissue & Kebersihan', /tissue|tisu|sabut|sabun/i],
	['Perlengkapan Toko', /regulator|selang|gas|balon/i]
];

function guessCategory(name) {
	for (const [cat, re] of CATEGORY_RULES) if (re.test(name)) return cat;
	return 'Lainnya';
}

const clean = (s) => String(s ?? '').trim().replace(/\s+/g, ' ');

function raw(cell) {
	const v = cell.value;
	if (v && typeof v === 'object' && !(v instanceof Date)) {
		if ('result' in v) return v.result ?? null;
		if ('formula' in v || 'sharedFormula' in v) return undefined; // formula without cached value
		if (v.richText) return v.richText.map((t) => t.text).join('');
	}
	return v;
}

const text = (cell) => {
	const v = raw(cell);
	return v instanceof Date ? '' : clean(v);
};
const num = (cell) => {
	const v = raw(cell);
	if (v === undefined) return undefined;
	// Some amounts were typed as text ("48000"), so accept numeric strings too.
	const n = typeof v === 'number' ? v : typeof v === 'string' ? Number(v.replace(/[.\s]/g, '').replace(',', '.')) : 0;
	return Number.isFinite(n) && n > 0 ? Math.round(n) : 0;
};

function parseMonthHeader(s) {
	const m = clean(s).toLowerCase().match(/^([a-z]+)\s+(\d{4})$/);
	if (!m || !MONTHS[m[1]]) return null;
	return { year: Number(m[2]), month: MONTHS[m[1]] };
}

const pad = (n) => String(n).padStart(2, '0');
const daysIn = (y, m) => new Date(y, m, 0).getDate();

const wb = new ExcelJS.Workbook();
await wb.xlsx.readFile(inputPath);

const sheets = wb.worksheets
	.map((ws) => ({ ws, year: Number(ws.name.match(/(\d{4})\s*$/)?.[1]) }))
	.filter((s) => /transfer/i.test(s.ws.name) && s.year)
	.sort((a, b) => a.year - b.year);

const out = [];
const warnings = [];
const sheetChecks = [];

for (const { ws } of sheets) {
	let year = null;
	let month = null;
	let day = null;
	let lastExcelTotal = null;
	const startIdx = out.length;

	for (let r = 2; r <= ws.rowCount; r++) {
		const row = ws.getRow(r);
		const aRaw = raw(row.getCell(1));
		const b = text(row.getCell(2));
		const inAmt = num(row.getCell(3));
		const outAmt = num(row.getCell(4));
		const f = text(row.getCell(6));
		const total = raw(row.getCell(5));
		const where = `${ws.name}!${r}`;

		const header = parseMonthHeader(b) || parseMonthHeader(typeof aRaw === 'string' ? aRaw : '');
		if (header) {
			({ year, month } = header);
			day = null;
			continue;
		}
		if (/^saldo\b/i.test(b)) continue;

		if (aRaw instanceof Date && !inAmt && !outAmt) {
			year = aRaw.getUTCFullYear();
			month = aRaw.getUTCMonth() + 1;
			day = null;
			continue;
		}

		if (inAmt === undefined || outAmt === undefined) {
			warnings.push(`${where}: rumus tanpa nilai dilewati ("${b}")`);
			continue;
		}
		if (!inAmt && !outAmt) {
			if (b && !IN_CHANNELS[b.toUpperCase()] && !/^(description|tanggal)$/i.test(b)) {
				warnings.push(`${where}: baris tanpa nominal dilewati ("${b}")`);
			}
			continue;
		}
		if (year == null) {
			warnings.push(`${where}: belum ada bulan, dilewati`);
			continue;
		}

		if (aRaw instanceof Date) {
			year = aRaw.getUTCFullYear();
			month = aRaw.getUTCMonth() + 1;
			day = aRaw.getUTCDate();
		} else if (typeof aRaw === 'number' && aRaw >= 1 && aRaw <= 31) {
			const d = Math.round(aRaw);
			if (day != null && d < day - 15) {
				month += 1;
				if (month > 12) {
					month = 1;
					year += 1;
				}
				warnings.push(`${where}: tanggal mundur ${day}→${d} tanpa judul bulan, dianggap bulan ${year}-${pad(month)}`);
			}
			day = d;
		} else if (day == null) {
			day = 1;
		}
		const date = `${year}-${pad(month)}-${pad(Math.min(day, daysIn(year, month)))}`;
		if (typeof total === 'number') lastExcelTotal = total;

		const bUpper = b.toUpperCase();
		const inChannel = IN_CHANNELS[bUpper];

		if (inAmt) {
			out.push({
				date,
				type: 'IN',
				channel: inChannel ?? UNKNOWN_IN_CHANNEL,
				name: f,
				category: '',
				amount: inAmt,
				notes: inChannel ? '' : b
			});
		}

		if (outAmt) {
			const fForOut = inAmt ? '' : f; // on split rows, F belongs to the IN part
			if (bUpper.startsWith('PAYOUT')) {
				out.push({ date, type: 'OUT', channel: 'PAYOUT', name: '', category: '', amount: outAmt, notes: fForOut });
			} else if (!b || inChannel || bUpper.length <= 2) {
				// No item text in B: use F as the item name; with nothing at all, treat it as a cash payout.
				if (fForOut) {
					out.push({ date, type: 'OUT', channel: 'BARANG', name: fForOut, category: guessCategory(fForOut), amount: outAmt, notes: b && !inChannel ? b : '' });
				} else {
					out.push({ date, type: 'OUT', channel: 'PAYOUT', name: '', category: '', amount: outAmt, notes: 'Tanpa keterangan (Excel lama)' });
				}
			} else {
				let item = b.replace(/^(beli|barang)\s+/i, '').trim();
				let notes = '';
				if (!item || /^barang$/i.test(item)) item = fForOut || 'Belanja Barang';
				else if (fForOut) notes = fForOut;
				out.push({ date, type: 'OUT', channel: 'BARANG', name: item, category: guessCategory(item), amount: outAmt, notes });
			}
		}
	}

	const rows = out.slice(startIdx);
	const net = rows.reduce((s, x) => s + (x.type === 'IN' ? x.amount : -x.amount), 0);
	sheetChecks.push({ sheet: ws.name, rows: rows.length, net, excelClosing: lastExcelTotal });
}

// --- Write template-format workbook ---
const outWb = new ExcelJS.Workbook();
const ws = outWb.addWorksheet('Transaksi', { views: [{ state: 'frozen', ySplit: 1 }] });
ws.columns = [
	{ header: 'Tanggal', key: 'date', width: 14 },
	{ header: 'Tipe', key: 'type', width: 8 },
	{ header: 'Metode', key: 'channel', width: 12 },
	{ header: 'Pelanggan / Barang', key: 'name', width: 30 },
	{ header: 'Kategori', key: 'category', width: 20 },
	{ header: 'Nominal', key: 'amount', width: 14 },
	{ header: 'Catatan', key: 'notes', width: 34 }
];
ws.getRow(1).font = { bold: true };
for (const x of out) {
	const [y, m, d] = x.date.split('-').map(Number);
	const row = ws.addRow({ ...x, date: new Date(Date.UTC(y, m - 1, d)) });
	row.getCell(1).numFmt = 'dd/mm/yyyy';
	row.getCell(6).numFmt = '#,##0';
}
await outWb.xlsx.writeFile(outputPath);

// --- Report ---
let running = 0;
console.log(`Ditulis: ${outputPath} (${out.length} transaksi)\n`);
console.log('Cek saldo per sheet (saldo awal 0 di Des 2022):');
for (const c of sheetChecks) {
	running += c.net;
	const diff = c.excelClosing == null ? '' : `  selisih vs Excel: ${running - c.excelClosing}`;
	console.log(`  ${c.sheet}: ${c.rows} baris, saldo akhir hitung ${running}, Excel ${c.excelClosing}${diff}`);
}
const byChannel = {};
for (const x of out) byChannel[`${x.type} ${x.channel}`] = (byChannel[`${x.type} ${x.channel}`] || 0) + 1;
console.log('\nPer metode:', byChannel);
console.log(`\nPeringatan (${warnings.length}):`);
for (const w of warnings) console.log('  - ' + w);
