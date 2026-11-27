import type { RequestHandler } from './$types';
import { generateMonthlyExcel, generateYearlyExcel } from '$lib/server/excel';
import { getCurrentMonthStr } from '$lib/format';

export const GET: RequestHandler = async ({ url }) => {
	const type = url.searchParams.get('type') || 'month';

	if (type === 'year') {
		const year = Number(url.searchParams.get('year') || getCurrentMonthStr().slice(0, 4));
		if (!Number.isInteger(year) || year < 2000 || year > 2100) {
			return new Response('Tahun tidak valid', { status: 400 });
		}
		const buf = await generateYearlyExcel(year);
		return new Response(new Uint8Array(buf), {
			headers: {
				'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
				'Content-Disposition': `attachment; filename="Warung-Prana-Laporan-${year}.xlsx"`
			}
		});
	}

	const month = url.searchParams.get('month') || getCurrentMonthStr();
	if (!/^\d{4}-\d{2}$/.test(month)) {
		return new Response('Bulan tidak valid', { status: 400 });
	}
	const buf = await generateMonthlyExcel(month);
	return new Response(new Uint8Array(buf), {
		headers: {
			'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
			'Content-Disposition': `attachment; filename="Warung-Prana-Kas-${month}.xlsx"`
		}
	});
};
