import type { RequestHandler } from './$types';
import { exportBackup } from '$lib/server/db';
import { getTodayDateStr } from '$lib/format';

export const GET: RequestHandler = () => {
	const payload = exportBackup();
	const filename = `warung-prana-backup-${getTodayDateStr()}.json`;
	return new Response(JSON.stringify(payload, null, 2), {
		headers: {
			'Content-Type': 'application/json; charset=utf-8',
			'Content-Disposition': `attachment; filename="${filename}"`
		}
	});
};
