import { BadRequestException, ConflictException, HttpException, HttpStatus, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { canCreateOrders } from '../billing/subscription.js';
import { Prisma, type Order, type OrderStatus } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { OrdersGateway } from './orders.gateway.js';
import { EventsService } from '../events/events.service.js';
import { PushService } from './push.service.js';
import { generateToken } from './token.js';
import { toPublicVenue, type PublicVenue } from '../venues/venues.service.js';

export type PublicOrder = Pick<
  Order,
  'id' | 'branchId' | 'displayNumber' | 'token' | 'status' | 'createdAt' | 'readyAt' | 'collectedAt'
>;

/** Who is acting. branchId limits a cashier to their own branch. */
export interface Actor {
  userId: string;
  venueId: string;
  branchId: string | null;
}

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

  async create(actor: Actor, displayNumberInput: unknown, branchIdInput?: unknown): Promise<PublicOrder> {
    const displayNumber = typeof displayNumberInput === 'string' || typeof displayNumberInput === 'number'
      ? String(displayNumberInput).trim()
      : '';
    if (!DISPLAY_NUMBER_PATTERN.test(displayNumber)) {
      throw new BadRequestException('displayNumber must be 1-16 letters or digits');
    }

    const branch = await this.branchFor(actor, branchIdInput);
    if (!canCreateOrders(branch.paidUntil)) {
      throw new HttpException('Subscription expired for this branch', HttpStatus.PAYMENT_REQUIRED);
    }

    // Retry on the (astronomically unlikely) chance of a token collision.
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const order = await this.prisma.order.create({
          data: { venueId: actor.venueId, branchId: branch.id, createdById: actor.userId, displayNumber, token: generateToken() },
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

  /** A cashier's own branch always wins; a manager may pick one (default: the main branch). */
  private async branchFor(actor: Actor, requested: unknown) {
    const wanted = actor.branchId ?? (typeof requested === 'string' && requested ? requested : null);
    const branch = await this.prisma.branch.findFirst({
      where: wanted ? { id: wanted, venueId: actor.venueId } : { venueId: actor.venueId, isMain: true },
    });
    if (!branch) throw new NotFoundException('Branch not found');
    return branch;
  }

  async listOpen(actor: Actor, branchId?: string): Promise<PublicOrder[]> {
    const branch = actor.branchId ?? branchId;
    const orders = await this.prisma.order.findMany({
      where: { venueId: actor.venueId, ...(branch ? { branchId: branch } : {}), status: { in: ['created', 'ready'] } },
      orderBy: { createdAt: 'asc' },
    });
    return orders.map(toPublic);
  }

  markReady(actor: Actor, id: string): Promise<PublicOrder> {
    return this.transition(actor, id, 'ready');
  }

  markCollected(actor: Actor, id: string): Promise<PublicOrder> {
    return this.transition(actor, id, 'collected');
  }

  private async transition(actor: Actor, id: string, to: 'ready' | 'collected'): Promise<PublicOrder> {
    const now = new Date();
    const data: Prisma.OrderUncheckedUpdateManyInput =
      to === 'ready'
        ? { status: 'ready', readyAt: now, readyById: actor.userId }
        : { status: 'collected', collectedAt: now, collectedById: actor.userId };
    const mine = { id, venueId: actor.venueId, ...(actor.branchId ? { branchId: actor.branchId } : {}) };

    // Conditional update: only succeeds if the order is still in an allowed state,
    // so two staff taps cannot double-transition an order.
    const { count } = await this.prisma.order.updateMany({
      where: { ...mine, status: { in: ALLOWED_FROM[to] } },
      data,
    });

    const order = await this.prisma.order.findFirst({ where: mine });
    if (!order) throw new NotFoundException('Order not found');
    if (count === 0) {
      throw new ConflictException(`Order is ${order.status}; cannot mark as ${to}`);
    }

    const result = toPublic(order);
    // WebSocket and Web Push go out in parallel. A push failure must never
    // fail the transition: the staff tap has already succeeded.
    this.gateway.emitStatus(result, actor.venueId);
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
  const { id, branchId, displayNumber, token, status, createdAt, readyAt, collectedAt } = order;
  return { id, branchId, displayNumber, token, status, createdAt, readyAt, collectedAt };
}
