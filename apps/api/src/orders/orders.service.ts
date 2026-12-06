import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Prisma, type Order, type OrderStatus } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { OrdersGateway } from './orders.gateway.js';
import { EventsService } from '../events/events.service.js';
import { PushService } from './push.service.js';
import { generateToken } from './token.js';
import { toPublicVenue, type PublicVenue } from '../venues/venues.service.js';

export type PublicOrder = Pick<
  Order,
  'id' | 'displayNumber' | 'token' | 'status' | 'createdAt' | 'readyAt' | 'collectedAt'
>;

export type CustomerOrder = PublicOrder & { venue: PublicVenue };

/** Which states each target status may be reached from. */
const ALLOWED_FROM: Record<Exclude<OrderStatus, 'created'>, OrderStatus[]> = {
  ready: ['created'],
  collected: ['created', 'ready'],
};

const DISPLAY_NUMBER_PATTERN = /^[\p{L}\p{N}\-]{1,16}$/u;

@Injectable()
export class OrdersService {
  private readonly logger = new Logger(OrdersService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly gateway: OrdersGateway,
    private readonly push: PushService,
    private readonly events: EventsService,
  ) {}

  async create(venueId: string, displayNumberInput: unknown): Promise<PublicOrder> {
    const displayNumber = typeof displayNumberInput === 'string' || typeof displayNumberInput === 'number'
      ? String(displayNumberInput).trim()
      : '';
    if (!DISPLAY_NUMBER_PATTERN.test(displayNumber)) {
      throw new BadRequestException('displayNumber must be 1-16 letters or digits');
    }

    // Retry on the (astronomically unlikely) chance of a token collision.
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const order = await this.prisma.order.create({
          data: { venueId, displayNumber, token: generateToken() },
        });
        return toPublic(order);
      } catch (err) {
        if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') continue;
        throw err;
      }
    }
    throw new ConflictException('Could not allocate a unique token');
  }

  /** Customer view: the order plus the venue profile (name, logo, welcome...). */
  async findByToken(token: string): Promise<CustomerOrder> {
    const order = await this.prisma.order.findUnique({ where: { token }, include: { venue: true } });
    if (!order) throw new NotFoundException('Order not found');
    return { ...toPublic(order), venue: toPublicVenue(order.venue) };
  }

  async listOpen(venueId: string): Promise<PublicOrder[]> {
    const orders = await this.prisma.order.findMany({
      where: { venueId, status: { in: ['created', 'ready'] } },
      orderBy: { createdAt: 'asc' },
    });
    return orders.map(toPublic);
  }

  markReady(venueId: string, id: string): Promise<PublicOrder> {
    return this.transition(venueId, id, 'ready');
  }

  markCollected(venueId: string, id: string): Promise<PublicOrder> {
    return this.transition(venueId, id, 'collected');
  }

  private async transition(venueId: string, id: string, to: 'ready' | 'collected'): Promise<PublicOrder> {
    const now = new Date();
    const data: Prisma.OrderUpdateManyMutationInput =
      to === 'ready' ? { status: 'ready', readyAt: now } : { status: 'collected', collectedAt: now };

    // Conditional update: only succeeds if the order is still in an allowed state,
    // so two staff taps cannot double-transition an order.
    const { count } = await this.prisma.order.updateMany({
      where: { id, venueId, status: { in: ALLOWED_FROM[to] } },
      data,
    });

    const order = await this.prisma.order.findFirst({ where: { id, venueId } });
    if (!order) throw new NotFoundException('Order not found');
    if (count === 0) {
      throw new ConflictException(`Order is ${order.status}; cannot mark as ${to}`);
    }

    const result = toPublic(order);
    // WebSocket and Web Push go out in parallel. A push failure must never
    // fail the transition: the staff tap has already succeeded.
    this.gateway.emitStatus(result, venueId);
    if (to === 'collected') {
      void this.events.record({
        orderId: order.id,
        type: 'collected',
        latencyMs: order.readyAt && order.collectedAt ? order.collectedAt.getTime() - order.readyAt.getTime() : null,
      });
    }
    if (to === 'ready') {
      void this.push.sendReady(result).catch((err: unknown) => this.logger.warn(`Push failed: ${String(err)}`));
    }
    return result;
  }
}

function toPublic(order: Order): PublicOrder {
  const { id, displayNumber, token, status, createdAt, readyAt, collectedAt } = order;
  return { id, displayNumber, token, status, createdAt, readyAt, collectedAt };
}
