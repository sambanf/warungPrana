import ExcelJS from 'exceljs';
import { getMonthLedger, getReportData, getSettings } from './db';
import { MONTH_NAMES_ID, formatMonthLabel } from '$lib/format';

const CURRENCY_FMT = '#,##0;-#,##0;"-"';
const BALANCE_FMT = '"Rp "#,##0;-"Rp "#,##0;"Rp 0"';

function styleHeaderRow(row: ExcelJS.Row, bgHex = '0F766E') {
	row.height = 24;
	row.eachCell((cell) => {
		cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
		cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: `FF${bgHex}` } };
		cell.alignment = { vertical: 'middle', horizontal: 'center' };
		cell.border = {
			top: { style: 'thin', color: { argb: 'FFD6D3D1' } },
			bottom: { style: 'thin', color: { argb: 'FFD6D3D1' } },
			left: { style: 'thin', color: { argb: 'FFD6D3D1' } },
			right: { style: 'thin', color: { argb: 'FFD6D3D1' } }
		};
	});
}

function populateMonthSheet(sheet: ExcelJS.Worksheet, shopName: string, month: string) {
	const ledger = getMonthLedger(month);
	const label = formatMonthLabel(month);

	sheet.views = [{ state: 'frozen', ySplit: 4 }];
	sheet.columns = [
		{ key: 'date', width: 14 },
		{ key: 'channel', width: 14 },
		{ key: 'category', width: 20 },
		{ key: 'description', width: 28 },
		{ key: 'in', width: 16 },
		{ key: 'out', width: 16 },
		{ key: 'balance', width: 18 },
		{ key: 'notes', width: 24 }
	];

	// Title
	sheet.mergeCells('A1:H1');
	const titleCell = sheet.getCell('A1');
	titleCell.value = `${shopName} — Buku Kas ${label}`;
	titleCell.font = { bold: true, size: 15, color: { argb: 'FF0F766E' } };
	titleCell.alignment = { vertical: 'middle', horizontal: 'left' };
	sheet.getRow(1).height = 28;

	// Subtitle summary line
	sheet.mergeCells('A2:H2');
	const subCell = sheet.getCell('A2');
	subCell.value = `Saldo Awal: Rp ${ledger.summary.opening_balance.toLocaleString('id-ID')}  |  Total IN: Rp ${ledger.summary.total_in.toLocaleString('id-ID')}  |  Total OUT: Rp ${ledger.summary.total_out.toLocaleString('id-ID')}  |  Saldo Akhir: Rp ${ledger.summary.closing_balance.toLocaleString('id-ID')}`;
	subCell.font = { size: 10, color: { argb: 'FF57534E' } };
	sheet.getRow(2).height = 20;

	sheet.addRow([]);

	const headerRow = sheet.addRow([
		'Tanggal',
		'Metode / Tipe',
		'Kategori',
		'Pelanggan / Barang',
		'IN (Masuk)',
		'OUT (Keluar)',
		'Saldo',
		'Catatan'
	]);
	styleHeaderRow(headerRow);

	// Opening balance row
	const openRow = sheet.addRow([
		`${month}-01`,
		'SALDO AWAL',
		'',
		'Saldo Bawaan Bulan Sebelumnya',
		null,
		null,
		ledger.summary.opening_balance,
		''
	]);
	openRow.font = { bold: true, color: { argb: 'FF44403C' } };
	openRow.eachCell((cell) => {
		cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF5F5F4' } };
	});
	openRow.getCell(7).numFmt = BALANCE_FMT;

	for (const tx of ledger.transactions) {
		const row = sheet.addRow([
			tx.date,
			tx.channel,
			tx.category || (tx.type === 'IN' ? 'Transfer Masuk' : ''),
			tx.type === 'IN' ? tx.customer_name || tx.description : tx.description,
			tx.type === 'IN' ? tx.amount : null,
			tx.type === 'OUT' ? tx.amount : null,
			tx.running_balance,
			tx.notes
		]);
		row.getCell(1).alignment = { horizontal: 'center' };
		row.getCell(2).alignment = { horizontal: 'center' };
		row.getCell(5).numFmt = CURRENCY_FMT;
		row.getCell(6).numFmt = CURRENCY_FMT;
		row.getCell(7).numFmt = BALANCE_FMT;
		if (tx.type === 'IN') {
			row.getCell(5).font = { color: { argb: 'FF047857' } };
		} else {
			row.getCell(6).font = { color: { argb: 'FFBE123C' } };
		}
		if (tx.running_balance < 0) {
			row.getCell(7).font = { color: { argb: 'FFB91C1C' } };
		}
	}

	// Total row
	const totalRow = sheet.addRow([
		'',
		'TOTAL',
		`${ledger.summary.tx_count} transaksi`,
		`Selisih Bersih: Rp ${ledger.summary.net.toLocaleString('id-ID')}`,
		ledger.summary.total_in,
		ledger.summary.total_out,
		ledger.summary.closing_balance,
		''
	]);
	totalRow.height = 24;
	totalRow.eachCell((cell) => {
		cell.font = { bold: true, size: 11 };
		cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFCCFBF1' } };
		cell.border = {
			top: { style: 'medium', color: { argb: 'FF0F766E' } },
			bottom: { style: 'double', color: { argb: 'FF0F766E' } }
		};
	});
	totalRow.getCell(5).numFmt = BALANCE_FMT;
	totalRow.getCell(6).numFmt = BALANCE_FMT;
	totalRow.getCell(7).numFmt = BALANCE_FMT;

	return ledger;
}

export async function generateMonthlyExcel(month: string): Promise<Buffer> {
	const settings = getSettings();
	const wb = new ExcelJS.Workbook();
	wb.creator = settings.shop_name;
	wb.created = new Date();

	const ledgerSheet = wb.addWorksheet(formatMonthLabel(month).slice(0, 31));
	const ledger = populateMonthSheet(ledgerSheet, settings.shop_name, month);

	// Summary breakdown sheet
	const sumSheet = wb.addWorksheet('Ringkasan');
	sumSheet.columns = [
		{ width: 28 },
		{ width: 22 }
	];
	const t = sumSheet.addRow([`Ringkasan ${settings.shop_name} — ${formatMonthLabel(month)}`]);
	t.font = { bold: true, size: 14, color: { argb: 'FF0F766E' } };
	sumSheet.addRow([]);

	const hdr = sumSheet.addRow(['Keterangan', 'Jumlah']);
	styleHeaderRow(hdr);

	const rows: [string, number][] = [
		['Saldo Awal Bulan', ledger.summary.opening_balance],
		['Total Pemasukan (IN)', ledger.summary.total_in],
		...Object.entries(ledger.summary.in_by_channel).map(([ch, amt]): [string, number] => [
			`  • Masuk via ${ch}`,
			amt
		]),
		['Total Pengeluaran (OUT)', ledger.summary.total_out],
		['  • PAYOUT (Tarik / Setor Kas)', ledger.summary.out_payout],
		['  • Belanja Barang', ledger.summary.out_barang],
		['Selisih Bersih (IN - OUT)', ledger.summary.net],
		['Saldo Akhir Bulan', ledger.summary.closing_balance]
	];

	for (const [label, val] of rows) {
		const r = sumSheet.addRow([label, val]);
		r.getCell(2).numFmt = BALANCE_FMT;
		if (!label.startsWith('  •')) {
			r.font = { bold: true };
		}
	}

	const arrayBuf = await wb.xlsx.writeBuffer();
	return Buffer.from(arrayBuf);
}

export async function generateYearlyExcel(year: number): Promise<Buffer> {
	const settings = getSettings();
	const report = getReportData(year, `${year}-01`);

	const wb = new ExcelJS.Workbook();
	wb.creator = settings.shop_name;
	wb.created = new Date();

	// Rekap Tahunan sheet
	const rekap = wb.addWorksheet(`Rekap ${year}`);
	rekap.columns = [
		{ width: 16 },
		{ width: 18 },
		{ width: 18 },
		{ width: 18 },
		{ width: 18 },
		{ width: 18 },
		{ width: 18 },
		{ width: 12 }
	];

	rekap.mergeCells('A1:H1');
	const title = rekap.getCell('A1');
	title.value = `${settings.shop_name} — Laporan Tahunan ${year}`;
	title.font = { bold: true, size: 15, color: { argb: 'FF0F766E' } };
	rekap.getRow(1).height = 28;
	rekap.addRow([]);

	const hdr = rekap.addRow([
		'Bulan',
		'Saldo Awal',
		'Total IN',
		'Total OUT',
		'PAYOUT',
		'Belanja Barang',
		'Saldo Akhir',
		'Transaksi'
	]);
	styleHeaderRow(hdr);

	for (const row of report.yearly_months) {
		const r = rekap.addRow([
			MONTH_NAMES_ID[row.month_num - 1],
			row.opening_balance,
			row.total_in,
			row.total_out,
			row.out_payout,
			row.out_barang,
			row.closing_balance,
			row.tx_count
		]);
		for (let c = 2; c <= 7; c++) r.getCell(c).numFmt = BALANCE_FMT;
		r.getCell(8).alignment = { horizontal: 'center' };
	}

	const tot = rekap.addRow([
		`TOTAL ${year}`,
		report.year_totals.opening_balance,
		report.year_totals.total_in,
		report.year_totals.total_out,
		report.year_totals.out_payout,
		report.year_totals.out_barang,
		report.year_totals.closing_balance,
		report.year_totals.tx_count
	]);
	tot.height = 24;
	tot.eachCell((cell) => {
		cell.font = { bold: true };
		cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFCCFBF1' } };
	});
	for (let c = 2; c <= 7; c++) tot.getCell(c).numFmt = BALANCE_FMT;

	// Add sheet for each month that has transactions
	for (const m of report.yearly_months) {
		if (m.tx_count > 0) {
			const ws = wb.addWorksheet(MONTH_NAMES_ID[m.month_num - 1]);
			populateMonthSheet(ws, settings.shop_name, m.month);
		}
	}

	const arrayBuf = await wb.xlsx.writeBuffer();
	return Buffer.from(arrayBuf);
}
