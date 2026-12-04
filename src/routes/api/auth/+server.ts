import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import {
	clearSessionCookie,
	createSessionCookie,
	formatLockDuration,
	getPinLockStatus,
	isAuthenticated,
	isPinEnabled,
	recordFailedPinAttempt,
	resetPinLockout,
	verifyPin
} from '$lib/server/auth';

export const GET: RequestHandler = ({ cookies }) => {
	return json({
		pin_enabled: isPinEnabled(),
		authenticated: isAuthenticated(cookies),
		lock: getPinLockStatus()
	});
};

export const POST: RequestHandler = async ({ request, cookies }) => {
	try {
		const currentLock = getPinLockStatus();
		if (currentLock.locked) {
			return json(
				{
					error: `Aplikasi dikunci sementara. Coba lagi dalam ${formatLockDuration(currentLock.remaining_seconds)}.`,
					locked: true,
					lock: currentLock
				},
				{
					status: 429,
					headers: { 'Retry-After': String(currentLock.remaining_seconds) }
				}
			);
		}

		const body = await request.json();
		const pin = String(body?.pin ?? '');
		if (!verifyPin(pin)) {
			const lock = recordFailedPinAttempt();
			if (lock.locked) {
				return json(
					{
						error: `PIN salah ${lock.failed_attempts}x. Aplikasi dikunci selama ${formatLockDuration(lock.remaining_seconds)}.`,
						locked: true,
						lock
					},
					{
						status: 429,
						headers: { 'Retry-After': String(lock.remaining_seconds) }
					}
				);
			}

			const triesLeft = Math.max(1, lock.next_lock_at - lock.failed_attempts);
			return json(
				{
					error: `PIN salah. Sisa ${triesLeft} percobaan sebelum aplikasi dikunci sementara.`,
					locked: false,
					lock
				},
				{ status: 401 }
			);
		}

		resetPinLockout();
		createSessionCookie(cookies);
		return json({ ok: true, authenticated: true, lock: getPinLockStatus() });
	} catch {
		return json({ error: 'Permintaan tidak valid' }, { status: 400 });
	}
};

export const DELETE: RequestHandler = ({ cookies }) => {
	clearSessionCookie(cookies);
	return json({ ok: true });
};
