import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { deleteItem, updateItem } from '$lib/server/db';

export const PUT: RequestHandler = async ({ params, request }) => {
	const id = Number(params.id);
	if (!Number.isInteger(id) || id <= 0) {
		return json({ error: 'ID barang tidak valid' }, { status: 400 });
	}
	try {
		const body = await request.json();
		const updated = updateItem(id, {
			name: body?.name,
			category: body?.category,
			last_price: body?.last_price !== undefined ? Number(body.last_price) : undefined
		});
		if (!updated) return json({ error: 'Barang tidak ditemukan' }, { status: 404 });
		return json(updated);
	} catch (err) {
		const msg = err instanceof Error ? err.message : 'Gagal memperbarui barang';
		if (msg.includes('UNIQUE')) {
			return json({ error: 'Nama barang sudah ada' }, { status: 409 });
		}
		return json({ error: msg }, { status: 400 });
	}
};

export const DELETE: RequestHandler = ({ params }) => {
	const id = Number(params.id);
	if (!Number.isInteger(id) || id <= 0) {
		return json({ error: 'ID barang tidak valid' }, { status: 400 });
	}
	if (!deleteItem(id)) {
		return json({ error: 'Barang tidak ditemukan' }, { status: 404 });
	}
	return json({ ok: true });
};
