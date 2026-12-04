import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getSettings, updateSettings } from '$lib/server/db';
import {
	createSessionCookie,
	formatLockDuration,
	getPinLockStatus,
	isPinEnabled,
	recordFailedPinAttempt,
	setAppPin,
	verifyPin
} from '$lib/server/auth';

export const GET: RequestHandler = () => {
	return json(getSettings());
};

export const PUT: RequestHandler = async ({ request, cookies }) => {
	try {
		const body = await request.json();

		if (body?.action === 'set_pin') {
			const currentPin = String(body?.current_pin ?? '');
			const newPin = String(body?.new_pin ?? '');
			if (isPinEnabled()) {
				const currentLock = getPinLockStatus();
				if (currentLock.locked) {
					return json(
						{
							error: `Verifikasi PIN dikunci sementara. Coba lagi dalam ${formatLockDuration(currentLock.remaining_seconds)}.`
						},
						{
							status: 429,
							headers: { 'Retry-After': String(currentLock.remaining_seconds) }
						}
					);
				}
				if (!verifyPin(currentPin)) {
					const lock = recordFailedPinAttempt();
					if (lock.locked) {
						return json(
							{
								error: `PIN lama salah ${lock.failed_attempts}x. Verifikasi dikunci selama ${formatLockDuration(lock.remaining_seconds)}.`
							},
							{
								status: 429,
								headers: { 'Retry-After': String(lock.remaining_seconds) }
							}
						);
					}
					return json({ error: 'PIN lama tidak sesuai' }, { status: 400 });
				}
			}
			setAppPin(newPin);
			if (newPin.trim()) {
				createSessionCookie(cookies);
			}
			return json(getSettings());
		}

		const updated = updateSettings({
			shop_name: body?.shop_name,
			opening_balance:
				body?.opening_balance !== undefined ? Number(body.opening_balance) : undefined,
			opening_configured: body?.opening_configured,
			payment_channels: body?.payment_channels,
			expense_categories: body?.expense_categories
		});
		return json(updated);
	} catch (err) {
		const msg = err instanceof Error ? err.message : 'Gagal menyimpan pengaturan';
		return json({ error: msg }, { status: 400 });
	}
};
