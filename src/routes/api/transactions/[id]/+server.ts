import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { deleteTransaction, updateTransaction } from '$lib/server/db';

export const PUT: RequestHandler = async ({ params, request }) => {
	const id = Number(params.id);
	if (!Number.isInteger(id) || id <= 0) {
		return json({ error: 'ID transaksi tidak valid' }, { status: 400 });
	}
	try {
		const body = await request.json();
		const updated = updateTransaction(
			id,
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
			{ enforceDateWindow: true, allowBackdate: true }
		);
		if (!updated) {
			return json({ error: 'Transaksi tidak ditemukan' }, { status: 404 });
		}
		return json(updated);
	} catch (err) {
		const msg = err instanceof Error ? err.message : 'Gagal memperbarui transaksi';
		return json({ error: msg }, { status: 400 });
	}
};

export const DELETE: RequestHandler = ({ params }) => {
	const id = Number(params.id);
	if (!Number.isInteger(id) || id <= 0) {
		return json({ error: 'ID transaksi tidak valid' }, { status: 400 });
	}
	const deleted = deleteTransaction(id);
	if (!deleted) {
		return json({ error: 'Transaksi tidak ditemukan' }, { status: 404 });
	}
	return json({ ok: true });
};
