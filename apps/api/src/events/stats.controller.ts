import { Controller, Get, Header, ParseUUIDPipe, Query, UseGuards } from '@nestjs/common';
import { AuthGuard, CurrentVenueId, Roles } from '../auth/auth.guard.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { toCsv } from './csv.js';
import { detectDevice } from './device.js';
import { computeStats, type StatsResult } from './stats.js';

@Controller('stats')
@UseGuards(AuthGuard)
@Roles('owner')
export class StatsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async stats(
    @CurrentVenueId() venueId: string,
    @Query('branchId', new ParseUUIDPipe({ optional: true })) branchId?: string,
  ): Promise<StatsResult> {
    const mine = { venueId, ...(branchId ? { branchId } : {}) };
    const [orders, events] = await Promise.all([
      this.prisma.order.findMany({ where: mine, select: { id: true, readyAt: true } }),
      this.prisma.event.findMany({
        where: { order: mine },
        select: { orderId: true, type: true, channel: true, ok: true, latencyMs: true, userAgent: true },
        orderBy: { id: 'asc' },
      }),
    ]);
    return computeStats(orders, events);
  }

  @Get('events.csv')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="doori-events.csv"')
  async csv(@CurrentVenueId() venueId: string): Promise<string> {
    const events = await this.prisma.event.findMany({
      where: { order: { venueId } },
      orderBy: { id: 'asc' },
      include: {
        order: {
          select: {
            displayNumber: true,
            branch: { select: { name: true } },
            createdBy: { select: { name: true, email: true } },
            collectedBy: { select: { name: true, email: true } },
          },
        },
      },
    });
    return toCsv(
      ['id', 'created_at', 'order_number', 'order_id', 'type', 'channel', 'ok', 'latency_ms', 'device', 'user_agent', 'branch', 'created_by', 'collected_by'],
      events.map((e) => [
        e.id,
        e.createdAt,
        e.order.displayNumber,
        e.orderId,
        e.type,
        e.channel,
        e.ok,
        e.latencyMs,
        detectDevice(e.userAgent),
        e.userAgent,
        e.order.branch.name,
        e.order.createdBy?.name ?? e.order.createdBy?.email ?? '',
        e.order.collectedBy?.name ?? e.order.collectedBy?.email ?? '',
      ]),
    );
  }
}
