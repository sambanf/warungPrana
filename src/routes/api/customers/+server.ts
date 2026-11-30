import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { createCustomer, listCustomers } from '$lib/server/db';

export const GET: RequestHandler = ({ url }) => {
	const q = url.searchParams.get('q') || '';
	return json(listCustomers(q));
};

export const POST: RequestHandler = async ({ request }) => {
	try {
		const body = await request.json();
		const created = createCustomer({
			name: String(body?.name || ''),
			preferred_channel: String(body?.preferred_channel || 'BCA'),
			notes: String(body?.notes || ''),
			phone: String(body?.phone || ''),
			address: String(body?.address || ''),
			area: String(body?.area || ''),
			account_name: String(body?.account_name || '')
		});
		return json(created, { status: 201 });
	} catch (err) {
		const msg = err instanceof Error ? err.message : 'Gagal menambahkan pelanggan';
		if (msg.includes('UNIQUE')) {
			return json({ error: 'Nama pelanggan sudah terdaftar' }, { status: 409 });
		}
		return json({ error: msg }, { status: 400 });
	}
};
