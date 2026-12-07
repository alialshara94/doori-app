import type { PrismaService } from '../prisma/prisma.service.js';
import { AuthService } from './auth.service.js';
import { hashPassword, verifyPassword } from './password.js';

function setup(existing: { id: string; role: 'admin' | 'owner'; passwordHash: string } | null) {
  const user = {
    findUnique: vi.fn().mockResolvedValue(existing),
    create: vi.fn().mockResolvedValue({}),
    update: vi.fn().mockResolvedValue({}),
  };
  const refreshToken = { updateMany: vi.fn().mockResolvedValue({ count: 0 }) };
  return { service: new AuthService({ user, refreshToken } as unknown as PrismaService), user };
}

describe('AuthService admin bootstrap', () => {
  beforeEach(() => {
    process.env.ADMIN_EMAIL = 'Admin@Doori.App';
    process.env.ADMIN_PASSWORD = 'admin12345';
  });
  afterEach(() => {
    delete process.env.ADMIN_EMAIL;
    delete process.env.ADMIN_PASSWORD;
  });

  it('creates the admin (email lower-cased) when missing', async () => {
    const { service, user } = setup(null);
    await service.onModuleInit();
    const data = user.create.mock.calls[0][0].data;
    expect(data.email).toBe('admin@doori.app');
    expect(data.role).toBe('admin');
    expect(verifyPassword('admin12345', data.passwordHash)).toBe(true);
  });

  it('re-syncs the password when .env changed', async () => {
    const { service, user } = setup({ id: 'u', role: 'admin', passwordHash: hashPassword('old-password-1') });
    await service.onModuleInit();
    expect(verifyPassword('admin12345', user.update.mock.calls[0][0].data.passwordHash)).toBe(true);
    expect(user.create).not.toHaveBeenCalled();
  });

  it('leaves the admin alone when the password already matches', async () => {
    const { service, user } = setup({ id: 'u', role: 'admin', passwordHash: hashPassword('admin12345') });
    await service.onModuleInit();
    expect(user.update).not.toHaveBeenCalled();
  });

  it('refuses short passwords and never takes over a venue owner account', async () => {
    process.env.ADMIN_PASSWORD = '23';
    const short = setup(null);
    await short.service.onModuleInit();
    expect(short.user.create).not.toHaveBeenCalled();

    process.env.ADMIN_PASSWORD = 'admin12345';
    const owner = setup({ id: 'o', role: 'owner', passwordHash: hashPassword('x') });
    await owner.service.onModuleInit();
    expect(owner.user.update).not.toHaveBeenCalled();
  });
});
