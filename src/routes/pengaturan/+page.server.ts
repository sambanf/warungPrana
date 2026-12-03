import type { PageServerLoad } from './$types';
import pkg from '../../../package.json';

export const load: PageServerLoad = () => {
	return {
		appVersion: pkg.version || '1.0.0'
	};
};
