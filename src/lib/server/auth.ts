import crypto from 'node:crypto';
import type { Cookies } from '@sveltejs/kit';
import { getSettingRaw, setSettingRaw } from './db';

const COOKIE_NAME = 'wp_session';
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30; // 30 days

function getSecret(): string {
	const envSecret = (process.env.AUTH_SECRET || '').trim();
	if (envSecret) return envSecret;

	let stored = getSettingRaw('auth_secret');
	if (!stored) {
		stored = crypto.randomBytes(32).toString('hex');
		setSettingRaw('auth_secret', stored);
	}
	return stored;
}

export function hashPin(pin: string): string {
	const salt = crypto.randomBytes(16).toString('hex');
	const hash = crypto.scryptSync(pin, salt, 32).toString('hex');
	return `${salt}:${hash}`;
}

function verifyPinHash(pin: string, storedHash: string): boolean {
	const parts = storedHash.split(':');
	if (parts.length !== 2) return false;
	const [salt, keyHex] = parts;
	const derived = crypto.scryptSync(pin, salt, 32);
	const keyBuf = Buffer.from(keyHex, 'hex');
	if (derived.length !== keyBuf.length) return false;
	return crypto.timingSafeEqual(derived, keyBuf);
}

export function isPinEnabled(): boolean {
	if ((process.env.APP_PIN || '').trim()) return true;
	const dbHash = (getSettingRaw('pin_hash') || '').trim();
	return Boolean(dbHash);
}

export function verifyPin(pin: string): boolean {
	const clean = pin.trim();
	const envPin = (process.env.APP_PIN || '').trim();
	if (envPin) {
		const a = Buffer.from(clean);
		const b = Buffer.from(envPin);
		if (a.length !== b.length) return false;
		return crypto.timingSafeEqual(a, b);
	}
	const dbHash = (getSettingRaw('pin_hash') || '').trim();
	if (!dbHash) return true;
	return verifyPinHash(clean, dbHash);
}

export function setAppPin(newPin: string): void {
	if ((process.env.APP_PIN || '').trim()) {
		throw new Error('PIN dikunci melalui environment variable APP_PIN di server');
	}
	const clean = newPin.trim();
	if (!clean) {
		setSettingRaw('pin_hash', '');
		return;
	}
	if (!/^\d{4,6}$/.test(clean)) {
		throw new Error('PIN harus berupa 4 sampai 6 digit angka');
	}
	setSettingRaw('pin_hash', hashPin(clean));
}

function signToken(payload: string): string {
	const sig = crypto.createHmac('sha256', getSecret()).update(payload).digest('hex');
	return `${payload}.${sig}`;
}

function verifyToken(token: string): boolean {
	const lastDot = token.lastIndexOf('.');
	if (lastDot < 0) return false;
	const payload = token.slice(0, lastDot);
	const sig = token.slice(lastDot + 1);
	const expected = crypto.createHmac('sha256', getSecret()).update(payload).digest('hex');
	const a = Buffer.from(sig);
	const b = Buffer.from(expected);
	if (a.length !== b.length) return false;
	if (!crypto.timingSafeEqual(a, b)) return false;

	const exp = Number(payload);
	if (!Number.isFinite(exp) || Date.now() > exp) return false;
	return true;
}

export function isAuthenticated(cookies: Cookies): boolean {
	if (!isPinEnabled()) return true;
	const token = cookies.get(COOKIE_NAME);
	if (!token) return false;
	return verifyToken(token);
}

export function createSessionCookie(cookies: Cookies): void {
	const exp = String(Date.now() + SESSION_TTL_SECONDS * 1000);
	const token = signToken(exp);
	cookies.set(COOKIE_NAME, token, {
		path: '/',
		httpOnly: true,
		sameSite: 'lax',
		secure: false, // Allows LAN/HTTP access on CasaOS & reverse proxy HTTPS
		maxAge: SESSION_TTL_SECONDS
	});
}

export function clearSessionCookie(cookies: Cookies): void {
	cookies.delete(COOKIE_NAME, { path: '/' });
}
