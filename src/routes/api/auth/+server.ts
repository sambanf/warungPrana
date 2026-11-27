import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import {
	clearSessionCookie,
	createSessionCookie,
	isAuthenticated,
	isPinEnabled,
	verifyPin
} from '$lib/server/auth';

export const GET: RequestHandler = ({ cookies }) => {
	return json({
		pin_enabled: isPinEnabled(),
		authenticated: isAuthenticated(cookies)
	});
};

export const POST: RequestHandler = async ({ request, cookies }) => {
	try {
		const body = await request.json();
		const pin = String(body?.pin ?? '');
		if (!verifyPin(pin)) {
			return json({ error: 'PIN salah, silakan coba lagi' }, { status: 401 });
		}
		createSessionCookie(cookies);
		return json({ ok: true, authenticated: true });
	} catch {
		return json({ error: 'Permintaan tidak valid' }, { status: 400 });
	}
};

export const DELETE: RequestHandler = ({ cookies }) => {
	clearSessionCookie(cookies);
	return json({ ok: true });
};
