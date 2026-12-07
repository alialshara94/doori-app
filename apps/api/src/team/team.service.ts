import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { hashPassword } from '../auth/password.js';
import { RefreshService } from '../auth/refresh.service.js';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

/** No "@", so a username can never be mistaken for an email at login. */
const USERNAME_PATTERN = /^[a-z0-9][a-z0-9._-]{2,31}$/;
/** Six digits: with 8 tries per 15 minutes, guessing takes years rather than days. */
const PIN_PATTERN = /^\d{6,8}$/;

export interface Cashier {
  id: string;
  name: string;
  username: string;
  active: boolean;
  branchId: string;
  /** orders of the last 24 hours */
  created: number;
  collected: number;
}

function cleanPin(value: unknown): string {
  if (typeof value !== 'string' || !PIN_PATTERN.test(value)) throw new BadRequestException('PIN must be 6 to 8 digits');
  return value;
}

/** A venue manager's cashiers. Every query is scoped by the manager's venue. */
@Injectable()
export class TeamService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly refreshTokens: RefreshService,
  ) {}

  async list(venueId: string, now = Date.now()): Promise<Cashier[]> {
    const since = new Date(now - 24 * 3600_000);
    const users = await this.prisma.user.findMany({
      where: { venueId, role: 'cashier' },
      orderBy: { createdAt: 'asc' },
      include: {
        _count: {
          select: {
            createdOrders: { where: { createdAt: { gte: since } } },
            collectedOrders: { where: { collectedAt: { gte: since } } },
          },
        },
      },
    });
    return users.map((u) => ({
      id: u.id,
      name: u.name ?? u.username!,
      username: u.username!,
      active: u.active,
      branchId: u.branchId!,
      created: u._count.createdOrders,
      collected: u._count.collectedOrders,
    }));
  }

  async create(venueId: string, body: Record<string, unknown>): Promise<{ id: string }> {
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    if (!name || name.length > 60) throw new BadRequestException('name is required');
    const username = typeof body.username === 'string' ? body.username.trim().toLowerCase() : '';
    if (!USERNAME_PATTERN.test(username)) throw new BadRequestException('Invalid username');
    const pin = cleanPin(body.pin);
    const branchId = await this.ownBranch(venueId, body.branchId);
    try {
      const user = await this.prisma.user.create({
        data: { name, username, passwordHash: hashPassword(pin), role: 'cashier', venueId, branchId },
      });
      return { id: user.id };
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        throw new ConflictException('Username already in use');
      }
      throw err;
    }
  }

  /** New PIN, move to another branch, or disable. Cashiers are never deleted: their orders keep a name. */
  async update(venueId: string, id: string, body: Record<string, unknown>): Promise<void> {
    const data: Prisma.UserUncheckedUpdateManyInput = {};
    if (body.pin !== undefined) data.passwordHash = hashPassword(cleanPin(body.pin));
    if (body.active !== undefined) {
      if (typeof body.active !== 'boolean') throw new BadRequestException('active must be a boolean');
      data.active = body.active;
    }
    if (body.branchId !== undefined) data.branchId = await this.ownBranch(venueId, body.branchId);
    const { count } = await this.prisma.user.updateMany({ where: { id, venueId, role: 'cashier' }, data });
    if (count === 0) throw new NotFoundException('Cashier not found');
    // Any change signs the cashier out, so it applies at the next token refresh at the latest.
    await this.refreshTokens.revokeUser(id);
  }

  private async ownBranch(venueId: string, branchId: unknown): Promise<string> {
    const branch = await this.prisma.branch.findFirst({
      where: { venueId, ...(typeof branchId === 'string' && branchId ? { id: branchId } : { isMain: true }) },
    });
    if (!branch) throw new NotFoundException('Branch not found');
    return branch.id;
  }
}
