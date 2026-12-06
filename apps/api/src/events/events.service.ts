import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { EventType } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { isValidToken } from '../orders/token.js';

/** Events a customer's phone (page or service worker) is allowed to report. */
export const CLIENT_EVENT_TYPES = [
  'scanned',
  'enabled',
  'push_permission',
  'push_shown',
  'customer_heard',
  'ring_started',
] as const satisfies readonly EventType[];

/** Types where latency means "time since the order became ready". */
const LATENCY_FROM_READY = new Set<string>(['push_shown', 'customer_heard', 'ring_started']);
const CHANNELS = new Set(['push', 'page', 'telegram']);

export interface RecordInput {
  orderId: string;
  type: EventType;
  channel?: string | null;
  userAgent?: string | null;
  ok?: boolean;
  latencyMs?: number | null;
}

@Injectable()
export class EventsService {
  private readonly logger = new Logger(EventsService.name);

  constructor(private readonly prisma: PrismaService) {}

  /** Never throws: losing an event must not break an order. */
  async record(input: RecordInput): Promise<void> {
    try {
      await this.prisma.event.create({
        data: {
          orderId: input.orderId,
          type: input.type,
          channel: input.channel ?? null,
          userAgent: input.userAgent?.slice(0, 512) ?? null,
          ok: input.ok ?? true,
          latencyMs: input.latencyMs === undefined || input.latencyMs === null ? null : Math.max(0, Math.round(input.latencyMs)),
        },
      });
    } catch (err) {
      this.logger.warn(`Could not record ${input.type}: ${String(err)}`);
    }
  }

  /** Event reported by the customer's phone for the order behind `token`. */
  async recordFromClient(token: string, body: unknown, userAgent: string | undefined): Promise<void> {
    if (!isValidToken(token)) throw new NotFoundException('Order not found');
    const { type, channel, ok } = (typeof body === 'object' && body !== null ? body : {}) as {
      type?: unknown;
      channel?: unknown;
      ok?: unknown;
    };
    if (typeof type !== 'string' || !(CLIENT_EVENT_TYPES as readonly string[]).includes(type)) {
      throw new BadRequestException('Unknown event type');
    }
    if (channel !== undefined && channel !== null && (typeof channel !== 'string' || !CHANNELS.has(channel))) {
      throw new BadRequestException('Unknown channel');
    }
    if (ok !== undefined && typeof ok !== 'boolean') throw new BadRequestException('ok must be a boolean');

    const order = await this.prisma.order.findUnique({ where: { token }, select: { id: true, readyAt: true } });
    if (!order) throw new NotFoundException('Order not found');

    await this.record({
      orderId: order.id,
      type: type as EventType,
      channel: (channel as string | undefined) ?? null,
      userAgent,
      ok: ok ?? true,
      latencyMs: LATENCY_FROM_READY.has(type) && order.readyAt ? Date.now() - order.readyAt.getTime() : null,
    });
  }
}
