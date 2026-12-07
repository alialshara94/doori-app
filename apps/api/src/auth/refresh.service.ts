import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { REFRESH_TTL_SECONDS, type SessionUser } from './session.js';

/** Two tabs refreshing at once is normal; the same old token much later is a stolen copy. */
const REUSE_GRACE_MS = 60_000;

const hash = (token: string): string => createHash('sha256').update(token).digest('hex');

@Injectable()
export class RefreshService {
  constructor(private readonly prisma: PrismaService) {}

  /** A new refresh token. Pass a family to continue an existing login. */
  async issue(userId: string, familyId: string = randomUUID()): Promise<string> {
    const token = randomBytes(32).toString('base64url');
    await this.prisma.refreshToken.create({
      data: { userId, familyId, tokenHash: hash(token), expiresAt: new Date(Date.now() + REFRESH_TTL_SECONDS * 1000) },
    });
    return token;
  }

  /**
   * Exchange a refresh token for the user it belongs to plus its successor.
   * `next` is null when a parallel request already rotated it (that response carries the new cookie).
   */
  async rotate(token: string | undefined, now = new Date()): Promise<{ user: SessionUser; next: string | null }> {
    const row = token
      ? await this.prisma.refreshToken.findUnique({
          where: { tokenHash: hash(token) },
          include: { user: { include: { venue: true } } },
        })
      : null;
    if (!row || row.revokedAt || row.expiresAt <= now) throw new UnauthorizedException('Not logged in');
    const { user } = row;
    if (!user.active || (user.venue && !user.venue.active)) throw new UnauthorizedException('Account disabled');

    // Only one request can claim the rotation.
    const { count } = await this.prisma.refreshToken.updateMany({
      where: { id: row.id, replacedAt: null },
      data: { replacedAt: now },
    });
    const session: SessionUser = { id: user.id, role: user.role, venueId: user.venueId, branchId: user.branchId };
    if (count === 1) return { user: session, next: await this.issue(user.id, row.familyId) };

    if (row.replacedAt && now.getTime() - row.replacedAt.getTime() > REUSE_GRACE_MS) {
      await this.revoke({ familyId: row.familyId });
      throw new UnauthorizedException('Not logged in');
    }
    return { user: session, next: null };
  }

  /** Logout: this device only. */
  async revokeToken(token: string | undefined): Promise<void> {
    if (!token) return;
    const row = await this.prisma.refreshToken.findUnique({ where: { tokenHash: hash(token) } });
    if (row) await this.revoke({ familyId: row.familyId });
  }

  /** Password or PIN changed, or account disabled: sign out everywhere. */
  revokeUser(userId: string): Promise<void> {
    return this.revoke({ userId });
  }

  private async revoke(where: { familyId: string } | { userId: string }): Promise<void> {
    await this.prisma.refreshToken.updateMany({ where: { ...where, revokedAt: null }, data: { revokedAt: new Date() } });
  }
}
