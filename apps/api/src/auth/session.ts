import { createHmac, timingSafeEqual } from 'node:crypto';
import { Logger } from '@nestjs/common';

export const SESSION_COOKIE = 'doori_session';
/** Access token: short, so a disabled account loses access quickly. */
export const SESSION_TTL_SECONDS = 15 * 60;
export const REFRESH_COOKIE = 'doori_refresh';
/** Refresh token: renewed on every use, so an active device stays signed in. */
export const REFRESH_TTL_SECONDS = 60 * 24 * 3600;

export type Role = 'admin' | 'owner' | 'cashier';
const ROLES: readonly string[] = ['admin', 'owner', 'cashier'];

export interface SessionUser {
  id: string;
  role: Role;
  /** null for the system admin */
  venueId: string | null;
  /** set for cashiers only */
  branchId?: string | null;
}

let warned = false;
function secret(): string {
  const value = process.env.AUTH_SECRET;
  if (value && value.length >= 16) return value;
  if (process.env.NODE_ENV === 'production') throw new Error('AUTH_SECRET (16+ chars) is required in production');
  if (!warned) {
    warned = true;
    new Logger('Auth').warn('AUTH_SECRET is not set: using an insecure development secret');
  }
  return 'dev-only-insecure-secret-change-me';
}

const b64 = (value: string): string => Buffer.from(value, 'utf8').toString('base64url');

function sign(payload: string): string {
  return createHmac('sha256', secret()).update(payload).digest('base64url');
}

/** Signed, expiring session value: base64url(json).signature */
export function createSession(user: SessionUser, now = Date.now()): string {
  const payload = b64(JSON.stringify({ ...user, exp: Math.floor(now / 1000) + SESSION_TTL_SECONDS }));
  return `${payload}.${sign(payload)}`;
}

export function readSession(value: string | undefined, now = Date.now()): SessionUser | null {
  if (!value) return null;
  const [payload, signature] = value.split('.');
  if (!payload || !signature) return null;
  const expected = Buffer.from(sign(payload));
  const given = Buffer.from(signature);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as SessionUser & { exp: number };
    if (typeof data.exp !== 'number' || data.exp * 1000 < now) return null;
    if (!ROLES.includes(data.role)) return null;
    return { id: data.id, role: data.role, venueId: data.venueId ?? null, ...(data.branchId ? { branchId: data.branchId } : {}) };
  } catch {
    return null;
  }
}

export function parseCookies(header: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of (header ?? '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

export function sessionFromCookieHeader(header: string | undefined): SessionUser | null {
  return readSession(parseCookies(header)[SESSION_COOKIE]);
}

/** Set-Cookie value. Cross-site deployments (web and api on different domains) need COOKIE_SAMESITE=none. */
export function cookieHeader(value: string, maxAge = SESSION_TTL_SECONDS, name = SESSION_COOKIE, path = '/'): string {
  const sameSite = (process.env.COOKIE_SAMESITE ?? 'lax').toLowerCase();
  const secure = process.env.NODE_ENV === 'production' || sameSite === 'none';
  return [
    `${name}=${encodeURIComponent(value)}`,
    `Path=${path}`,
    'HttpOnly',
    `SameSite=${sameSite[0]!.toUpperCase()}${sameSite.slice(1)}`,
    `Max-Age=${maxAge}`,
    secure ? 'Secure' : '',
  ]
    .filter(Boolean)
    .join('; ');
}

/** The refresh cookie is only ever sent to the auth endpoints. */
export const refreshCookieHeader = (value: string, maxAge = REFRESH_TTL_SECONDS): string =>
  cookieHeader(value, maxAge, REFRESH_COOKIE, '/api/auth');
