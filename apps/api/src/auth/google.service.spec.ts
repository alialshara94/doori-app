import type { TokenPayload } from 'google-auth-library';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GoogleService } from './google.service.js';

const owner = { id: 'u1', role: 'owner', venueId: 'v1', branchId: null, active: true, venue: { active: true } };
const payload = (over: Partial<TokenPayload> = {}) => ({ email: 'Owner@gmail.com', email_verified: true, ...over }) as TokenPayload;

function service(token: TokenPayload | Error, user: unknown = null, pending: unknown = null) {
  const prisma = {
    user: { findUnique: vi.fn().mockResolvedValue(user) },
    accessRequest: { findFirst: vi.fn().mockResolvedValue(pending) },
  };
  const verify = vi.fn(async () => {
    if (token instanceof Error) throw token;
    return token;
  });
  class Fake extends GoogleService {
    protected override verify = verify;
  }
  return { google: new Fake(prisma as never), prisma, verify };
}

describe('GoogleService', () => {
  beforeEach(() => vi.stubEnv('GOOGLE_CLIENT_ID', 'client-1'));
  afterEach(() => vi.unstubAllEnvs());

  it('signs in an approved account, checking the token against our client id', async () => {
    const { google, prisma, verify } = service(payload(), owner);
    await expect(google.signIn('token')).resolves.toEqual({ status: 'ok', user: { id: 'u1', role: 'owner', venueId: 'v1', branchId: null } });
    expect(verify).toHaveBeenCalledWith('token', 'client-1');
    expect(prisma.user.findUnique.mock.calls[0]![0].where).toEqual({ email: 'owner@gmail.com' });
  });

  it('does not create anything for a stranger: pending or unknown', async () => {
    await expect(service(payload(), null, { id: 'r' }).google.signIn('t')).resolves.toEqual({ status: 'pending' });
    await expect(service(payload()).google.signIn('t')).resolves.toEqual({ status: 'unknown', email: 'owner@gmail.com' });
  });

  it('refuses a bad token, a disabled account and a disabled venue', async () => {
    await expect(service(new Error('bad signature'), owner).google.signIn('t')).rejects.toThrow('Google sign-in failed');
    await expect(service(payload(), { ...owner, active: false }).google.signIn('t')).rejects.toThrow('disabled');
    await expect(service(payload(), { ...owner, venue: { active: false } }).google.signIn('t')).rejects.toThrow('disabled');
  });

  it('trusts the address only for Gmail or Workspace accounts', async () => {
    await expect(service(payload({ email: 'a@cafe.iq' }), owner).google.signIn('t')).rejects.toThrow('password');
    await expect(service(payload({ email_verified: false }), owner).google.signIn('t')).rejects.toThrow('password');
    await expect(service(payload({ email: 'a@cafe.iq', hd: 'cafe.iq' }), owner).google.signIn('t')).resolves.toMatchObject({ status: 'ok' });
  });

  it('is off until a client id is configured', async () => {
    vi.stubEnv('GOOGLE_CLIENT_ID', '');
    await expect(service(payload(), owner).google.signIn('t')).rejects.toThrow('not set up');
  });
});
