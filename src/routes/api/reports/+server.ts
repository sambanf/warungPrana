import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getReportData } from '$lib/server/db';
import { getCurrentMonthStr } from '$lib/format';

export const GET: RequestHandler = ({ url }) => {
	const nowMonth = getCurrentMonthStr();
	const month = url.searchParams.get('month') || nowMonth;
	const yearParam = url.searchParams.get('year');
	const year = yearParam ? Number(yearParam) : Number(month.slice(0, 4));

	if (!Number.isInteger(year) || year < 2000 || year > 2100) {
		return json({ error: 'Tahun tidak valid' }, { status: 400 });
	}
	if (!/^\d{4}-\d{2}$/.test(month)) {
		return json({ error: 'Format bulan tidak valid' }, { status: 400 });
	}

	return json(getReportData(year, month));
};
