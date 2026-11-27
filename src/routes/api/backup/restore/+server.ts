import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { restoreBackup } from '$lib/server/db';
import type { BackupPayload } from '$lib/types';

export const POST: RequestHandler = async ({ request }) => {
	try {
		const payload = (await request.json()) as BackupPayload;
		const stats = restoreBackup(payload);
		return json({ ok: true, ...stats });
	} catch (err) {
		const msg = err instanceof Error ? err.message : 'Gagal restore data backup';
		return json({ error: msg }, { status: 400 });
	}
};
