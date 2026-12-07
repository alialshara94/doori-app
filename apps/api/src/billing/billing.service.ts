import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { DEFAULT_PRICES, monthlyPrice, nextPeriod, priceFor, statusOf, trialEnd, type Prices, type SubscriptionStatus } from './subscription.js';

export interface BranchInfo {
  id: string;
  name: string;
  isMain: boolean;
  paidUntil: Date;
  status: SubscriptionStatus;
  monthly: number;
}

export type AdminBranch = BranchInfo & { venueId: string; venueName: string; venueActive: boolean };

export interface PaymentRow {
  id: string;
  venueName: string;
  branchName: string;
  amount: number;
  months: number;
  note: string | null;
  createdAt: Date;
  periodEnd: Date;
}

export interface Overview {
  prices: Prices;
  branches: AdminBranch[];
  payments: PaymentRow[];
  /** money recorded since the 1st of this month */
  receivedThisMonth: number;
  /** what the paying branches are worth per month */
  monthlyRecurring: number;
}

function branchName(value: unknown): string {
  const name = typeof value === 'string' ? value.trim() : '';
  if (!name || name.length > 60) throw new BadRequestException('name is required');
  return name;
}

const isDuplicate = (err: unknown): boolean => err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002';

@Injectable()
export class BillingService {
  constructor(private readonly prisma: PrismaService) {}

  async prices(): Promise<Prices> {
    const row = await this.prisma.pricing.findUnique({ where: { id: 1 } });
    if (!row) return DEFAULT_PRICES;
    const { baseMonthly, extraBranchMonthly, yearlyMonths } = row;
    return { baseMonthly, extraBranchMonthly, yearlyMonths };
  }

  async setPrices(body: Record<string, unknown>): Promise<Prices> {
    const int = (key: keyof Prices, min: number, max: number): number => {
      const value = body[key];
      if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) {
        throw new BadRequestException(`${key} is invalid`);
      }
      return value;
    };
    const data = {
      baseMonthly: int('baseMonthly', 0, 10_000_000),
      extraBranchMonthly: int('extraBranchMonthly', 0, 10_000_000),
      yearlyMonths: int('yearlyMonths', 1, 12),
    };
    await this.prisma.pricing.upsert({ where: { id: 1 }, create: { id: 1, ...data }, update: data });
    return data;
  }

  /** Branches of one venue (or all of them) with their subscription state. */
  private async branches(venueId: string | undefined, prices: Prices): Promise<AdminBranch[]> {
    const rows = await this.prisma.branch.findMany({
      where: venueId ? { venueId } : {},
      include: { venue: { select: { name: true, active: true } }, _count: { select: { payments: true } } },
      orderBy: [{ venueId: 'asc' }, { isMain: 'desc' }, { createdAt: 'asc' }],
    });
    return rows.map((b) => ({
      id: b.id,
      name: b.name,
      isMain: b.isMain,
      paidUntil: b.paidUntil,
      status: statusOf(b.paidUntil, b._count.payments > 0),
      monthly: monthlyPrice(b.isMain, prices),
      venueId: b.venueId,
      venueName: b.venue.name,
      venueActive: b.venue.active,
    }));
  }

  async forVenue(venueId: string): Promise<{ prices: Prices; branches: BranchInfo[] }> {
    const prices = await this.prices();
    const branches = (await this.branches(venueId, prices)).map(({ id, name, isMain, paidUntil, status, monthly }) => ({
      id,
      name,
      isMain,
      paidUntil,
      status,
      monthly,
    }));
    return { prices, branches };
  }

  async overview(now = new Date()): Promise<Overview> {
    const prices = await this.prices();
    const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    const [branches, payments, received] = await Promise.all([
      this.branches(undefined, prices),
      this.prisma.payment.findMany({
        orderBy: { createdAt: 'desc' },
        take: 50,
        include: { branch: { select: { name: true, venue: { select: { name: true } } } } },
      }),
      this.prisma.payment.aggregate({ _sum: { amount: true }, where: { createdAt: { gte: monthStart } } }),
    ]);
    return {
      prices,
      branches,
      payments: payments.map((p) => ({
        id: p.id,
        venueName: p.branch.venue.name,
        branchName: p.branch.name,
        amount: p.amount,
        months: p.months,
        note: p.note,
        createdAt: p.createdAt,
        periodEnd: p.periodEnd,
      })),
      receivedThisMonth: received._sum.amount ?? 0,
      monthlyRecurring: branches
        .filter((b) => b.venueActive && (b.status === 'active' || b.status === 'expiring'))
        .reduce((sum, b) => sum + b.monthly, 0),
    };
  }

  /** Cash or a transfer arrived: extend the branch and keep the record. */
  async recordPayment(branchId: string, body: Record<string, unknown>): Promise<{ amount: number; paidUntil: Date }> {
    const months = body.months;
    if (typeof months !== 'number' || !Number.isInteger(months) || months < 1 || months > 36) {
      throw new BadRequestException('months must be 1 to 36');
    }
    const note = typeof body.note === 'string' && body.note.trim() ? body.note.trim().slice(0, 200) : null;
    const branch = await this.prisma.branch.findUnique({ where: { id: branchId } });
    if (!branch) throw new NotFoundException('Branch not found');
    const amount =
      typeof body.amount === 'number' && Number.isInteger(body.amount) && body.amount >= 0
        ? body.amount
        : priceFor(branch.isMain, months, await this.prices());
    const { start, end } = nextPeriod(branch.paidUntil, months);

    await this.prisma.$transaction(async (tx) => {
      // Guards against a double click recording the same month twice.
      const { count } = await tx.branch.updateMany({ where: { id: branchId, paidUntil: branch.paidUntil }, data: { paidUntil: end } });
      if (count === 0) throw new ConflictException('The subscription changed, reload and try again');
      await tx.payment.create({ data: { branchId, amount, months, note, periodStart: start, periodEnd: end } });
    });
    return { amount, paidUntil: end };
  }

  async addBranch(venueId: string, nameInput: unknown): Promise<{ id: string }> {
    const name = branchName(nameInput);
    if (!(await this.prisma.venue.findUnique({ where: { id: venueId } }))) throw new NotFoundException('Venue not found');
    try {
      const branch = await this.prisma.branch.create({ data: { venueId, name, paidUntil: trialEnd() } });
      return { id: branch.id };
    } catch (err) {
      if (isDuplicate(err)) throw new ConflictException('This venue already has a branch with this name');
      throw err;
    }
  }

  /** The manager may rename their own branches. */
  async renameBranch(venueId: string, id: string, nameInput: unknown): Promise<void> {
    const name = branchName(nameInput);
    try {
      const { count } = await this.prisma.branch.updateMany({ where: { id, venueId }, data: { name } });
      if (count === 0) throw new NotFoundException('Branch not found');
    } catch (err) {
      if (isDuplicate(err)) throw new ConflictException('There is already a branch with this name');
      throw err;
    }
  }
}
