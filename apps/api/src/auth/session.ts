import { createHmac, timingSafeEqual } from 'node:crypto';
import { Logger } from '@nestjs/common';

export const SESSION_COOKIE = 'doori_session';
export const SESSION_TTL_SECONDS = 7 * 24 * 3600;

export type Role = 'admin' | 'owner';

export interface SessionUser {
  id: string;
  role: Role;
  /** null for the system admin */
  venueId: string | null;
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
    if (data.role !== 'admin' && data.role !== 'owner') return null;
    return { id: data.id, role: data.role, venueId: data.venueId ?? null };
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
export function cookieHeader(value: string, maxAge = SESSION_TTL_SECONDS): string {
  const sameSite = (process.env.COOKIE_SAMESITE ?? 'lax').toLowerCase();
  const secure = process.env.NODE_ENV === 'production' || sameSite === 'none';
  return [
    `${SESSION_COOKIE}=${encodeURIComponent(value)}`,
    'Path=/',
    'HttpOnly',
    `SameSite=${sameSite[0]!.toUpperCase()}${sameSite.slice(1)}`,
    `Max-Age=${maxAge}`,
    secure ? 'Secure' : '',
  ]
    .filter(Boolean)
    .join('; ');
}
