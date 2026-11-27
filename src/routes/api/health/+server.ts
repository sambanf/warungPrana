import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getDb } from '$lib/server/db';

export const GET: RequestHandler = () => {
	getDb();
	return json({ status: 'ok', app: 'warung-prana-kas', timestamp: new Date().toISOString() });
};
