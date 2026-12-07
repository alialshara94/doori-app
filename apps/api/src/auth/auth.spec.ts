import { hashPassword, verifyPassword, generateTempPassword } from './password.js';
import { cookieHeader, createSession, parseCookies, readSession, SESSION_COOKIE } from './session.js';
import { slugify, SLUG_PATTERN } from './slug.js';

describe('password hashing', () => {
  it('verifies the right password and rejects wrong ones', () => {
    const hash = hashPassword('correct horse');
    expect(verifyPassword('correct horse', hash)).toBe(true);
    expect(verifyPassword('wrong', hash)).toBe(false);
    expect(verifyPassword('x', 'garbage')).toBe(false);
  });

  it('salts: same password gives different hashes', () => {
    expect(hashPassword('a')).not.toBe(hashPassword('a'));
  });

  it('temp passwords are 12 readable characters', () => {
    expect(generateTempPassword()).toMatch(/^[A-Za-z2-9]{12}$/);
  });
});

describe('session cookie', () => {
  const user = { id: 'u1', role: 'owner' as const, venueId: 'v1' };

  it('round-trips a signed session', () => {
    expect(readSession(createSession(user))).toEqual(user);
  });

  it('rejects a tampered payload or signature', () => {
    const [payload, sig] = createSession(user).split('.');
    const forged = Buffer.from(JSON.stringify({ ...user, venueId: 'v2', exp: 9999999999 })).toString('base64url');
    expect(readSession(`${forged}.${sig}`)).toBeNull();
    expect(readSession(`${payload}.AAAA`)).toBeNull();
    expect(readSession('nonsense')).toBeNull();
    expect(readSession(undefined)).toBeNull();
  });

  it('expires after 15 minutes (the refresh token keeps the login alive)', () => {
    const now = Date.now();
    const value = createSession(user, now);
    expect(readSession(value, now + 14 * 60_000)).toEqual(user);
    expect(readSession(value, now + 16 * 60_000)).toBeNull();
  });

  it('parses the cookie header and builds an HttpOnly cookie', () => {
    expect(parseCookies('a=1; doori_session=abc%2E; b=2')[SESSION_COOKIE]).toBe('abc.');
    expect(cookieHeader('x')).toMatch(/HttpOnly/);
    expect(cookieHeader('x')).toMatch(/SameSite=Lax/);
  });
});

describe('slugs', () => {
  it('makes latin slugs and drops arabic-only names to empty', () => {
    expect(slugify('Cafe Noor!')).toBe('cafe-noor');
    expect(slugify('مقهى النور')).toBe('');
    expect(SLUG_PATTERN.test('cafe-noor')).toBe(true);
    expect(SLUG_PATTERN.test('-bad')).toBe(false);
  });
});
