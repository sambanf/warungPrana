import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { deleteCustomer, getCustomerDetail, updateCustomer } from '$lib/server/db';

/** GET ?year=YYYY&month=MM — profile, stats and filtered transaction history */
export const GET: RequestHandler = ({ params, url }) => {
	const id = Number(params.id);
	if (!Number.isInteger(id) || id <= 0) {
		return json({ error: 'ID pelanggan tidak valid' }, { status: 400 });
	}
	const result = getCustomerDetail(id, {
		year: url.searchParams.get('year') || '',
		month: url.searchParams.get('month') || ''
	});
	if (!result) {
		return json({ error: 'Pelanggan tidak ditemukan' }, { status: 404 });
	}
	return json(result);
};

export const PUT: RequestHandler = async ({ params, request }) => {
	const id = Number(params.id);
	if (!Number.isInteger(id) || id <= 0) {
		return json({ error: 'ID pelanggan tidak valid' }, { status: 400 });
	}
	try {
		const body = await request.json();
		const updated = updateCustomer(id, {
			name: body?.name,
			preferred_channel: body?.preferred_channel,
			notes: body?.notes,
			phone: body?.phone,
			address: body?.address,
			area: body?.area,
			account_name: body?.account_name
		});
		if (!updated) {
			return json({ error: 'Pelanggan tidak ditemukan' }, { status: 404 });
		}
		return json(updated);
	} catch (err) {
		const msg = err instanceof Error ? err.message : 'Gagal memperbarui pelanggan';
		if (msg.includes('UNIQUE')) {
			return json({ error: 'Nama pelanggan sudah dipakai, gunakan fitur Gabungkan' }, { status: 409 });
		}
		return json({ error: msg }, { status: 400 });
	}
};

export const DELETE: RequestHandler = ({ params }) => {
	const id = Number(params.id);
	if (!Number.isInteger(id) || id <= 0) {
		return json({ error: 'ID pelanggan tidak valid' }, { status: 400 });
	}
	if (!deleteCustomer(id)) {
		return json({ error: 'Pelanggan tidak ditemukan' }, { status: 404 });
	}
	return json({ ok: true });
};
