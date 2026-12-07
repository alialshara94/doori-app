import type { RefreshService } from '../auth/refresh.service.js';
import { verifyPassword } from '../auth/password.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { TeamService } from './team.service.js';

function setup() {
  const user = {
    create: vi.fn().mockResolvedValue({ id: 'c1' }),
    updateMany: vi.fn().mockResolvedValue({ count: 1 }),
  };
  const branch = { findFirst: vi.fn().mockResolvedValue({ id: 'b1' }) };
  const refresh = { revokeUser: vi.fn() };
  const service = new TeamService({ user, branch } as unknown as PrismaService, refresh as unknown as RefreshService);
  return { service, user, branch, refresh };
}

const body = { name: 'سارة', username: 'Sara.1', pin: '482915' };

describe('TeamService', () => {
  it('creates a cashier in the main branch with a hashed PIN', async () => {
    const { service, user, branch } = setup();
    await service.create('v1', body);
    const data = user.create.mock.calls[0][0].data;
    expect(data).toMatchObject({ username: 'sara.1', role: 'cashier', venueId: 'v1', branchId: 'b1' });
    expect(verifyPassword('482915', data.passwordHash)).toBe(true);
    expect(branch.findFirst.mock.calls[0][0].where).toEqual({ venueId: 'v1', isMain: true });
  });

  it.each([{ pin: '1234' }, { pin: 'abcdef' }, { username: 'a@b.com' }, { username: 'ab' }, { name: '' }])('rejects %p', async (bad) => {
    const { service, user } = setup();
    await expect(service.create('v1', { ...body, ...bad })).rejects.toThrow();
    expect(user.create).not.toHaveBeenCalled();
  });

  it('only changes cashiers of the manager venue, and signs them out', async () => {
    const { service, user, refresh } = setup();
    await service.update('v1', 'c1', { active: false });
    expect(user.updateMany.mock.calls[0][0].where).toEqual({ id: 'c1', venueId: 'v1', role: 'cashier' });
    expect(refresh.revokeUser).toHaveBeenCalledWith('c1');

    user.updateMany.mockResolvedValue({ count: 0 });
    await expect(service.update('v2', 'c1', { active: true })).rejects.toThrow('Cashier not found');
  });

  it('refuses a branch of another venue', async () => {
    const { service, branch, user } = setup();
    branch.findFirst.mockResolvedValue(null);
    await expect(service.create('v1', { ...body, branchId: 'foreign' })).rejects.toThrow('Branch not found');
    expect(user.create).not.toHaveBeenCalled();
  });
});
