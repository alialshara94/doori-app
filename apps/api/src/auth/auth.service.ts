import { Injectable, Logger, type OnModuleInit, UnauthorizedException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { hashPassword, verifyPassword } from './password.js';
import type { SessionUser } from './session.js';

export interface MeResponse {
  id: string;
  /** null for cashiers */
  email: string | null;
  /** what to show: the cashier's name, otherwise the email */
  name: string;
  role: 'admin' | 'owner' | 'cashier';
  venue: { id: string; slug: string; name: string } | null;
  /** the cashier's branch */
  branch: { id: string; name: string } | null;
}

const MAX_ATTEMPTS = 8;
const WINDOW_MS = 15 * 60_000;

@Injectable()
export class AuthService implements OnModuleInit {
  private readonly logger = new Logger(AuthService.name);
  private readonly attempts = new Map<string, { count: number; first: number }>();

  constructor(private readonly prisma: PrismaService) {}

  /**
   * The system admin is defined by ADMIN_EMAIL + ADMIN_PASSWORD in .env: created if missing, and the
   * password is re-synced at every start, so "edit .env and restart" is always enough to get in.
   */
  async onModuleInit(): Promise<void> {
    const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
    const password = process.env.ADMIN_PASSWORD;
    if (!email || !password) {
      this.logger.warn('ADMIN_EMAIL / ADMIN_PASSWORD not set in apps/api/.env: no system admin will be created');
      return;
    }
    const min = process.env.NODE_ENV === 'production' ? 10 : 8;
    if (password.length < min) {
      this.logger.error(`ADMIN_PASSWORD must be at least ${min} characters (it has ${password.length}): admin NOT created. Fix apps/api/.env and restart.`);
      return;
    }
    try {
      const existing = await this.prisma.user.findUnique({ where: { email } });
      if (!existing) {
        await this.prisma.user.create({ data: { email, passwordHash: hashPassword(password), role: 'admin' } });
        this.logger.log(`System admin created: ${email}`);
      } else if (existing.role !== 'admin') {
        this.logger.error(`${email} already belongs to a venue owner: choose another ADMIN_EMAIL`);
      } else if (!verifyPassword(password, existing.passwordHash)) {
        await this.prisma.user.update({ where: { id: existing.id }, data: { passwordHash: hashPassword(password) } });
        await this.prisma.refreshToken.updateMany({ where: { userId: existing.id }, data: { revokedAt: new Date() } });
        this.logger.log(`System admin password updated from ADMIN_PASSWORD: ${email}`);
      } else {
        this.logger.log(`System admin ready: ${email}`);
      }
    } catch (err) {
      this.logger.error(`Could not ensure the admin user: ${String(err)}`);
    }
  }

  private throttled(key: string, now = Date.now()): boolean {
    const entry = this.attempts.get(key);
    if (!entry || now - entry.first > WINDOW_MS) return false;
    return entry.count >= MAX_ATTEMPTS;
  }

  private fail(key: string, now = Date.now()): void {
    const entry = this.attempts.get(key);
    if (!entry || now - entry.first > WINDOW_MS) this.attempts.set(key, { count: 1, first: now });
    else entry.count += 1;
  }

  async login(identifierInput: unknown, passwordInput: unknown, ip: string): Promise<SessionUser> {
    const identifier = typeof identifierInput === 'string' ? identifierInput.trim().toLowerCase() : '';
    const password = typeof passwordInput === 'string' ? passwordInput : '';
    const isEmail = identifier.includes('@');
    // A PIN is short, so cashier attempts are counted per account no matter where they come from.
    const key = isEmail ? `${ip}|${identifier}` : `cashier|${identifier}`;
    if (this.throttled(key)) throw new UnauthorizedException('Too many attempts, try again later');

    const user = identifier
      ? await this.prisma.user.findUnique({
          where: isEmail ? { email: identifier } : { username: identifier },
          include: { venue: true },
        })
      : null;
    // Same work and same error whether the account exists or not.
    const ok = verifyPassword(password, user?.passwordHash ?? 'aa:bb');
    if (!user || !ok || !user.active || (user.venue && !user.venue.active)) {
      this.fail(key);
      throw new UnauthorizedException('Wrong email or password');
    }
    this.attempts.delete(key);
    return { id: user.id, role: user.role, venueId: user.venueId, branchId: user.branchId };
  }

  async me(session: SessionUser): Promise<MeResponse> {
    const user = await this.prisma.user.findUnique({ where: { id: session.id }, include: { venue: true, branch: true } });
    if (!user || !user.active) throw new UnauthorizedException('Not logged in');
    return {
      id: user.id,
      email: user.email,
      name: user.name ?? user.email ?? user.username ?? '',
      role: user.role,
      venue: user.venue ? { id: user.venue.id, slug: user.venue.slug, name: user.venue.name } : null,
      branch: user.branch ? { id: user.branch.id, name: user.branch.name } : null,
    };
  }
}
