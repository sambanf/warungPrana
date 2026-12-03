import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getRecentInputs } from '$lib/server/db';

export const GET: RequestHandler = ({ url }) => {
	const limit = Number(url.searchParams.get('limit') || '50');
	const type = url.searchParams.get('type') || '';
	const search = url.searchParams.get('search') || '';

	const data = getRecentInputs({ limit, type, search });
	return json(data);
};
