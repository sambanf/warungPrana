import type { Handle } from '@sveltejs/kit';
import { json } from '@sveltejs/kit';
import { isAuthenticated } from '$lib/server/auth';

export const handle: Handle = async ({ event, resolve }) => {
	const path = event.url.pathname;

	// Public endpoints that never require PIN auth
	if (path === '/api/health' || path.startsWith('/api/auth')) {
		return resolve(event);
	}

	// Protect all other /api/* endpoints when PIN is active
	if (path.startsWith('/api/')) {
		if (!isAuthenticated(event.cookies)) {
			return json({ error: 'PIN diperlukan untuk mengakses data' }, { status: 401 });
		}
	}

	return resolve(event);
};
