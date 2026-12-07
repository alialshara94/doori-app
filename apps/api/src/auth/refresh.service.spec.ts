import type { PrismaService } from '../prisma/prisma.service.js';
import { RefreshService } from './refresh.service.js';

interface Row {
  id: string;
  userId: string;
  familyId: string;
  tokenHash: string;
  expiresAt: Date;
  replacedAt: Date | null;
  revokedAt: Date | null;
}

function setup(userOver: Record<string, unknown> = {}) {
  const rows: Row[] = [];
  const user = { id: 'u1', role: 'cashier', venueId: 'v1', branchId: 'b1', active: true, venue: { active: true }, ...userOver };
  const match = (row: Row, where: Record<string, unknown>) => Object.entries(where).every(([k, v]) => row[k as keyof Row] === v);
  const refreshToken = {
    create: vi.fn(async ({ data }) => rows.push({ id: `t${rows.length}`, replacedAt: null, revokedAt: null, ...data })),
    findUnique: vi.fn(async ({ where }) => {
      const row = rows.find((r) => r.tokenHash === where.tokenHash);
      return row ? { ...row, user } : null;
    }),
    updateMany: vi.fn(async ({ where, data }) => {
      const hit = rows.filter((r) => match(r, where));
      hit.forEach((r) => Object.assign(r, data));
      return { count: hit.length };
    }),
  };
  return { service: new RefreshService({ refreshToken } as unknown as PrismaService), rows };
}

describe('RefreshService', () => {
  it('rotates and keeps only a hash of the token', async () => {
    const { service, rows } = setup();
    const first = await service.issue('u1');
    expect(rows[0].tokenHash).not.toContain(first);

    const { user, next } = await service.rotate(first);

    expect(user).toEqual({ id: 'u1', role: 'cashier', venueId: 'v1', branchId: 'b1' });
    expect(next).toBeTruthy();
    expect(next).not.toBe(first);
    expect(rows[1].familyId).toBe(rows[0].familyId);
  });

  it('tolerates a parallel refresh, but revokes the login when an old token returns later', async () => {
    const { service, rows } = setup();
    const first = await service.issue('u1');
    const { next } = await service.rotate(first);

    expect((await service.rotate(first)).next).toBeNull();

    const later = new Date(Date.now() + 5 * 60_000);
    await expect(service.rotate(first, later)).rejects.toThrow('Not logged in');
    expect(rows.every((r) => r.revokedAt)).toBe(true);
    await expect(service.rotate(next!)).rejects.toThrow();
  });

  it('refuses unknown, logged-out and disabled logins', async () => {
    const { service } = setup();
    await expect(service.rotate('nope')).rejects.toThrow();
    const token = await service.issue('u1');
    await service.revokeToken(token);
    await expect(service.rotate(token)).rejects.toThrow();

    const disabled = setup({ active: false });
    await expect(disabled.service.rotate(await disabled.service.issue('u1'))).rejects.toThrow('Account disabled');
  });
});
