import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { mergeCustomers } from '$lib/server/db';

export const POST: RequestHandler = async ({ request }) => {
	try {
		const body = await request.json();
		const sourceId = Number(body?.source_id);
		const targetId = Number(body?.target_id);
		const result = mergeCustomers(sourceId, targetId);
		return json({ ok: true, ...result });
	} catch (err) {
		const msg = err instanceof Error ? err.message : 'Gagal menggabungkan pelanggan';
		return json({ error: msg }, { status: 400 });
	}
};
