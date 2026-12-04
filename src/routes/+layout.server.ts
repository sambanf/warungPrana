import type { LayoutServerLoad } from './$types';
import { getPinLockStatus, isAuthenticated, isPinEnabled } from '$lib/server/auth';
import { getSettings } from '$lib/server/db';

export const load: LayoutServerLoad = ({ cookies }) => {
	const authenticated = isAuthenticated(cookies);
	const pinEnabled = isPinEnabled();
	const settings = getSettings();

	return {
		authenticated,
		pinEnabled,
		shopName: settings.shop_name,
		pinLock: getPinLockStatus()
	};
};
