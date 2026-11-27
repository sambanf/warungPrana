import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { createItem, listItems } from '$lib/server/db';

export const GET: RequestHandler = ({ url }) => {
	const q = url.searchParams.get('q') || '';
	return json(listItems(q));
};

export const POST: RequestHandler = async ({ request }) => {
	try {
		const body = await request.json();
		const created = createItem({
			name: String(body?.name || ''),
			category: String(body?.category || 'Lainnya'),
			last_price: Number(body?.last_price || 0)
		});
		return json(created, { status: 201 });
	} catch (err) {
		const msg = err instanceof Error ? err.message : 'Gagal menambahkan barang';
		if (msg.includes('UNIQUE')) {
			return json({ error: 'Nama barang sudah terdaftar' }, { status: 409 });
		}
		return json({ error: msg }, { status: 400 });
	}
};
