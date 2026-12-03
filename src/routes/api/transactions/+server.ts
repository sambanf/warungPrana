import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { createTransaction, getMonthLedger } from '$lib/server/db';
import { getCurrentMonthStr } from '$lib/format';

export const GET: RequestHandler = ({ url }) => {
	const month = url.searchParams.get('month') || getCurrentMonthStr();
	if (!/^\d{4}-\d{2}$/.test(month)) {
		return json({ error: 'Format bulan tidak valid (YYYY-MM)' }, { status: 400 });
	}

	const search = url.searchParams.get('search') || '';
	const type = url.searchParams.get('type') || '';
	const channel = url.searchParams.get('channel') || '';

	const data = getMonthLedger(month, { search, type, channel });
	return json(data);
};

export const POST: RequestHandler = async ({ request }) => {
	try {
		const body = await request.json();
		const tx = createTransaction(
			{
				date: String(body?.date || ''),
				type: body?.type === 'OUT' ? 'OUT' : 'IN',
				channel: String(body?.channel || ''),
				category: String(body?.category || ''),
				description: String(body?.description || ''),
				customer_name: String(body?.customer_name || ''),
				amount: Number(body?.amount || 0),
				notes: String(body?.notes || '')
			},
			{ enforceDateWindow: true }
		);
		return json(tx, { status: 201 });
	} catch (err) {
		const msg = err instanceof Error ? err.message : 'Gagal mencatat transaksi';
		return json({ error: msg }, { status: 400 });
	}
};
