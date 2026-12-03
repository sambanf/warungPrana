export const MONTH_NAMES_ID = [
	'Januari',
	'Februari',
	'Maret',
	'April',
	'Mei',
	'Juni',
	'Juli',
	'Agustus',
	'September',
	'Oktober',
	'November',
	'Desember'
];

export const MONTH_SHORT_ID = [
	'Jan',
	'Feb',
	'Mar',
	'Apr',
	'Mei',
	'Jun',
	'Jul',
	'Agt',
	'Sep',
	'Okt',
	'Nov',
	'Des'
];

export function formatNumber(amount: number): string {
	const rounded = Math.round(amount);
	return new Intl.NumberFormat('id-ID').format(rounded);
}

export function formatRupiah(
	amount: number,
	opts: { showSign?: boolean; compact?: boolean } = {}
): string {
	const rounded = Math.round(amount);
	const isNeg = rounded < 0;
	const abs = Math.abs(rounded);

	if (opts.compact) {
		const sign = isNeg ? '-' : opts.showSign && rounded > 0 ? '+' : '';
		if (abs >= 1_000_000_000) {
			return `${sign}Rp ${(abs / 1_000_000_000).toFixed(1).replace('.', ',')} M`;
		}
		if (abs >= 1_000_000) {
			return `${sign}Rp ${(abs / 1_000_000).toFixed(1).replace('.', ',')} jt`;
		}
		if (abs >= 1_000) {
			return `${sign}Rp ${Math.round(abs / 1_000)} rb`;
		}
		return `${sign}Rp ${formatNumber(abs)}`;
	}

	const formatted = formatNumber(abs);
	if (isNeg) return `-Rp ${formatted}`;
	if (opts.showSign && rounded > 0) return `+Rp ${formatted}`;
	return `Rp ${formatted}`;
}

export function formatInputNumber(val: string, allowNegative = false): string {
	const trimmed = val.trim();
	const isNeg = allowNegative && trimmed.startsWith('-');
	const digits = trimmed.replace(/[^\d]/g, '');
	if (!digits) return isNeg ? '-' : '';
	const formatted = new Intl.NumberFormat('id-ID').format(Number(digits));
	return isNeg ? `-${formatted}` : formatted;
}

export function parseRupiahInput(val: string, allowNegative = false): number {
	const trimmed = val.trim();
	const isNeg = allowNegative && trimmed.startsWith('-');
	const digits = trimmed.replace(/[^\d]/g, '');
	if (!digits) return 0;
	const num = Number(digits);
	return isNeg ? -num : num;
}

export const TX_MAX_BACKDATE_DAYS = 7;

export function getTodayDateStr(): string {
	const now = new Date();
	const y = now.getFullYear();
	const m = String(now.getMonth() + 1).padStart(2, '0');
	const d = String(now.getDate()).padStart(2, '0');
	return `${y}-${m}-${d}`;
}

export function shiftDate(dateStr: string, days: number): string {
	const [y, m, d] = dateStr.split('-').map(Number);
	if (!y || !m || !d) return dateStr;
	const dt = new Date(y, m - 1, d + days);
	const ny = dt.getFullYear();
	const nm = String(dt.getMonth() + 1).padStart(2, '0');
	const nd = String(dt.getDate()).padStart(2, '0');
	return `${ny}-${nm}-${nd}`;
}

export function getMinTxDateStr(daysBack = TX_MAX_BACKDATE_DAYS): string {
	return shiftDate(getTodayDateStr(), -daysBack);
}

export function toLocalDateStr(isoStr: string): string {
	const dt = new Date(isoStr);
	if (Number.isNaN(dt.getTime())) return '';
	const y = dt.getFullYear();
	const m = String(dt.getMonth() + 1).padStart(2, '0');
	const d = String(dt.getDate()).padStart(2, '0');
	return `${y}-${m}-${d}`;
}

export function formatDateTimeId(isoStr: string): string {
	const dt = new Date(isoStr);
	if (Number.isNaN(dt.getTime())) return isoStr;
	const d = dt.getDate();
	const m = MONTH_SHORT_ID[dt.getMonth()];
	const y = dt.getFullYear();
	const hh = String(dt.getHours()).padStart(2, '0');
	const mm = String(dt.getMinutes()).padStart(2, '0');
	return `${d} ${m} ${y}, ${hh}:${mm}`;
}

export function getCurrentMonthStr(): string {
	return getTodayDateStr().slice(0, 7);
}

export function formatMonthLabel(monthStr: string): string {
	const [y, m] = monthStr.split('-').map(Number);
	if (!y || !m || m < 1 || m > 12) return monthStr;
	return `${MONTH_NAMES_ID[m - 1]} ${y}`;
}

export function formatDateShort(dateStr: string): string {
	const parts = dateStr.split('-').map(Number);
	if (parts.length !== 3) return dateStr;
	const [y, m, d] = parts;
	return `${d} ${MONTH_SHORT_ID[(m || 1) - 1]} ${y}`;
}

export function formatDateDayMonth(dateStr: string): string {
	const parts = dateStr.split('-').map(Number);
	if (parts.length !== 3) return dateStr;
	const [, m, d] = parts;
	return `${d} ${MONTH_SHORT_ID[(m || 1) - 1]}`;
}

export function shiftMonth(monthStr: string, delta: number): string {
	const [y, m] = monthStr.split('-').map(Number);
	const dt = new Date(y, (m || 1) - 1 + delta, 1);
	const ny = dt.getFullYear();
	const nm = String(dt.getMonth() + 1).padStart(2, '0');
	return `${ny}-${nm}`;
}

export function getChannelBadgeStyle(channel: string, type: 'IN' | 'OUT'): string {
	const upper = channel.toUpperCase();
	if (type === 'OUT') {
		if (upper === 'PAYOUT') {
			return 'bg-amber-50 text-amber-800 border-amber-200';
		}
		return 'bg-rose-50 text-rose-700 border-rose-200';
	}
	if (upper === 'BCA') return 'bg-blue-50 text-blue-700 border-blue-200';
	if (upper === 'DANA') return 'bg-sky-50 text-sky-700 border-sky-200';
	if (upper === 'QRIS') return 'bg-purple-50 text-purple-700 border-purple-200';
	if (upper === 'TUNAI') return 'bg-emerald-50 text-emerald-700 border-emerald-200';
	return 'bg-teal-50 text-teal-700 border-teal-200';
}
