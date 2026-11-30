import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getTransferCheck, setTransactionsChecked } from '$lib/server/db';
import { getCurrentMonthStr } from '$lib/format';

/** GET ?month=YYYY-MM&kind=IN|PAYOUT&channel=&status=all|checked|unchecked&search= */
export const GET: RequestHandler = ({ url }) => {
	const month = url.searchParams.get('month') || getCurrentMonthStr();
	if (!/^\d{4}-\d{2}$/.test(month)) {
		return json({ error: 'Format bulan tidak valid (YYYY-MM)' }, { status: 400 });
	}
	return json(
		getTransferCheck(month, {
			kind: url.searchParams.get('kind') || 'IN',
			channel: url.searchParams.get('channel') || '',
			status: url.searchParams.get('status') || 'all',
			search: url.searchParams.get('search') || ''
		})
	);
};

/** POST { ids: number[], checked: boolean } — batch tick / untick */
export const POST: RequestHandler = async ({ request }) => {
	try {
		const body = await request.json();
		if (!Array.isArray(body?.ids)) {
			return json({ error: 'Daftar transaksi tidak valid' }, { status: 400 });
		}
		if (body.ids.length > 5000) {
			return json({ error: 'Maksimal 5000 transaksi sekali proses' }, { status: 400 });
		}
		const updated = setTransactionsChecked(body.ids, body.checked !== false);
		return json({ ok: true, updated });
	} catch (err) {
		const msg = err instanceof Error ? err.message : 'Gagal menyimpan status cek';
		return json({ error: msg }, { status: 400 });
	}
};
