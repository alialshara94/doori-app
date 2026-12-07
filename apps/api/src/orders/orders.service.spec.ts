import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { Prisma, type Order } from '../generated/prisma/client.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import type { OrdersGateway } from './orders.gateway.js';
import { OrdersService } from './orders.service.js';
import type { EventsService } from '../events/events.service.js';
import type { PushService } from './push.service.js';
import { isValidToken } from './token.js';

const VENUE = '1d2f3a4b-0000-4000-8000-00000000aaaa';
const ID = '7b1c4e1a-2f0d-4c2a-9d0e-1a2b3c4d5e6f';
const BRANCH = '1d2f3a4b-0000-4000-8000-00000000bbbb';
const actor = (venueId = VENUE, branchId: string | null = null) => ({ userId: 'user-1', venueId, branchId });

function makeOrder(overrides: Partial<Order> = {}): Order {
  return {
    id: ID,
    venueId: VENUE,
    branchId: BRANCH,
    createdById: null,
    readyById: null,
    collectedById: null,
    displayNumber: '47',
    token: 'abcDEF234567',
    status: 'created',
    createdAt: new Date('2026-12-06T08:00:00Z'),
    readyAt: null,
    collectedAt: null,
    ...overrides,
  };
}

function setup() {
  const findUnique = vi.fn();
  const order = {
    create: vi.fn(),
    findUnique,
    findFirst: findUnique,
    findMany: vi.fn(),
    updateMany: vi.fn(),
  };
  const branch = { findFirst: vi.fn().mockResolvedValue({ id: BRANCH, paidUntil: new Date(Date.now() + 86_400_000) }) };
  const prisma = { order, branch } as unknown as PrismaService;
  const gateway = { emitStatus: vi.fn() } as unknown as OrdersGateway & { emitStatus: ReturnType<typeof vi.fn> };
  const push = { sendReady: vi.fn().mockResolvedValue({ sent: 1, failed: 0 }) };
  const events = { record: vi.fn().mockResolvedValue(undefined) };
  const service = new OrdersService(prisma, gateway, push as unknown as PushService, events as unknown as EventsService);
  return { service, order, branch, gateway, push, events };
}

describe('OrdersService.create', () => {
  it('creates an order with a random token and trims the number', async () => {
    const { service, order } = setup();
    order.create.mockImplementation(({ data }) => Promise.resolve(makeOrder(data)));

    const result = await service.create(actor(), '  47 ');

    const data = order.create.mock.calls[0][0].data;
    expect(data.displayNumber).toBe('47');
    expect(isValidToken(data.token)).toBe(true);
    expect(result.status).toBe('created');
  });

  it('accepts Arabic digits and letters', async () => {
    const { service, order } = setup();
    order.create.mockImplementation(({ data }) => Promise.resolve(makeOrder(data)));
    await expect(service.create(actor(), '٤٧')).resolves.toMatchObject({ displayNumber: '٤٧' });
    await expect(service.create(actor(), 'A-12')).resolves.toMatchObject({ displayNumber: 'A-12' });
  });

  it.each([undefined, '', '   ', 'x'.repeat(17), '<script>', null])('rejects %p', async (input) => {
    const { service, order } = setup();
    await expect(service.create(actor(), input)).rejects.toBeInstanceOf(BadRequestException);
    expect(order.create).not.toHaveBeenCalled();
  });

  it('retries with a new token on a unique collision', async () => {
    const { service, order } = setup();
    const collision = new Prisma.PrismaClientKnownRequestError('dup', { code: 'P2002', clientVersion: 'test' });
    order.create
      .mockRejectedValueOnce(collision)
      .mockImplementation(({ data }) => Promise.resolve(makeOrder(data)));

    await service.create(actor(), '5');

    expect(order.create).toHaveBeenCalledTimes(2);
    const [first, second] = order.create.mock.calls.map((c) => c[0].data.token);
    expect(first).not.toBe(second);
  });
});

describe('OrdersService tenant isolation', () => {
  it('only transitions orders of the caller venue', async () => {
    const { service, order } = setup();
    order.updateMany.mockResolvedValue({ count: 0 });
    order.findUnique.mockResolvedValue(null); // the order belongs to another venue
    await expect(service.markReady(actor('other-venue'), ID)).rejects.toBeInstanceOf(NotFoundException);
    expect(order.updateMany.mock.calls[0][0].where.venueId).toBe('other-venue');
    expect(order.findFirst.mock.calls[0][0].where).toEqual({ id: ID, venueId: 'other-venue' });
  });

  it('lists only open orders of the venue', async () => {
    const { service, order } = setup();
    order.findMany.mockResolvedValue([]);
    await service.listOpen(actor('v-1'));
    expect(order.findMany.mock.calls[0][0].where.venueId).toBe('v-1');
  });

  it('creates orders inside the caller venue', async () => {
    const { service, order } = setup();
    order.create.mockImplementation(({ data }) => Promise.resolve(makeOrder(data)));
    await service.create(actor('v-2'), '9');
    expect(order.create.mock.calls[0][0].data.venueId).toBe('v-2');
  });
});

describe('OrdersService transitions', () => {
  it('marks a created order ready, sets ready_at and notifies the room', async () => {
    const { service, order, gateway } = setup();
    order.updateMany.mockResolvedValue({ count: 1 });
    order.findUnique.mockResolvedValue(makeOrder({ status: 'ready', readyAt: new Date() }));

    const result = await service.markReady(actor(), ID);

    const args = order.updateMany.mock.calls[0][0];
    expect(args.where).toEqual({ id: ID, venueId: VENUE, status: { in: ['created'] } });
    expect(args.data.status).toBe('ready');
    expect(args.data.readyAt).toBeInstanceOf(Date);
    expect(result.status).toBe('ready');
    expect(gateway.emitStatus).toHaveBeenCalledWith(result, VENUE);
  });

  it('marks collected from created or ready', async () => {
    const { service, order } = setup();
    order.updateMany.mockResolvedValue({ count: 1 });
    order.findUnique.mockResolvedValue(makeOrder({ status: 'collected', collectedAt: new Date() }));

    await service.markCollected(actor(), ID);

    const args = order.updateMany.mock.calls[0][0];
    expect(args.where.status).toEqual({ in: ['created', 'ready'] });
    expect(args.data.collectedAt).toBeInstanceOf(Date);
  });

  it('refuses to mark a collected order ready again', async () => {
    const { service, order, gateway } = setup();
    order.updateMany.mockResolvedValue({ count: 0 });
    order.findUnique.mockResolvedValue(makeOrder({ status: 'collected' }));

    await expect(service.markReady(actor(), ID)).rejects.toBeInstanceOf(ConflictException);
    expect(gateway.emitStatus).not.toHaveBeenCalled();
  });

  it('404s for an unknown order', async () => {
    const { service, order } = setup();
    order.updateMany.mockResolvedValue({ count: 0 });
    order.findUnique.mockResolvedValue(null);
    await expect(service.markReady(actor(), ID)).rejects.toBeInstanceOf(NotFoundException);
  });
});

describe('OrdersService push on ready', () => {
  it('sends a push when an order becomes ready', async () => {
    const { service, order, push } = setup();
    order.updateMany.mockResolvedValue({ count: 1 });
    order.findUnique.mockResolvedValue(makeOrder({ status: 'ready', readyAt: new Date() }));
    const result = await service.markReady(actor(), ID);
    expect(push.sendReady).toHaveBeenCalledWith(result);
  });

  it('still succeeds when the push fails', async () => {
    const { service, order, push } = setup();
    order.updateMany.mockResolvedValue({ count: 1 });
    order.findUnique.mockResolvedValue(makeOrder({ status: 'ready', readyAt: new Date() }));
    push.sendReady.mockRejectedValue(new Error('push service down'));
    await expect(service.markReady(actor(), ID)).resolves.toMatchObject({ status: 'ready' });
  });

  it('does not push when an order is collected', async () => {
    const { service, order, push } = setup();
    order.updateMany.mockResolvedValue({ count: 1 });
    order.findUnique.mockResolvedValue(makeOrder({ status: 'collected', collectedAt: new Date() }));
    await service.markCollected(actor(), ID);
    expect(push.sendReady).not.toHaveBeenCalled();
  });
});

describe('OrdersService events', () => {
  it('records a collected event with the wait since ready', async () => {
    const { service, order, events } = setup();
    order.updateMany.mockResolvedValue({ count: 1 });
    order.findUnique.mockResolvedValue(
      makeOrder({ status: 'collected', readyAt: new Date(1_000), collectedAt: new Date(61_000) }),
    );
    await service.markCollected(actor(), ID);
    expect(events.record).toHaveBeenCalledWith({ orderId: ID, type: 'collected', latencyMs: 60_000 });
  });

  it('does not record collected when marking ready', async () => {
    const { service, order, events } = setup();
    order.updateMany.mockResolvedValue({ count: 1 });
    order.findUnique.mockResolvedValue(makeOrder({ status: 'ready', readyAt: new Date() }));
    await service.markReady(actor(), ID);
    expect(events.record).not.toHaveBeenCalled();
  });
});

describe('OrdersService reads', () => {
  it('lists only open orders, oldest first', async () => {
    const { service, order } = setup();
    order.findMany.mockResolvedValue([makeOrder()]);
    await service.listOpen(actor());
    expect(order.findMany).toHaveBeenCalledWith({
      where: { venueId: VENUE, status: { in: ['created', 'ready'] } },
      orderBy: { createdAt: 'asc' },
    });
  });

  it('404s for an unknown token', async () => {
    const { service, order } = setup();
    order.findUnique.mockResolvedValue(null);
    await expect(service.findByToken('abcDEF234567')).rejects.toBeInstanceOf(NotFoundException);
  });
});

describe('OrdersService cashiers and subscriptions', () => {
  it('records who created, readied and collected', async () => {
    const { service, order } = setup();
    order.create.mockImplementation(({ data }) => Promise.resolve(makeOrder(data)));
    await service.create(actor(), '1');
    expect(order.create.mock.calls[0][0].data).toMatchObject({ createdById: 'user-1', branchId: BRANCH });
    order.updateMany.mockResolvedValue({ count: 1 });
    order.findUnique.mockResolvedValue(makeOrder({ status: 'ready' }));
    await service.markReady(actor(), ID);
    await service.markCollected(actor(), ID);
    expect(order.updateMany.mock.calls[0][0].data.readyById).toBe('user-1');
    expect(order.updateMany.mock.calls[1][0].data.collectedById).toBe('user-1');
  });

  it('keeps a cashier inside their branch, whatever branch they ask for', async () => {
    const { service, order, branch } = setup();
    order.create.mockImplementation(({ data }) => Promise.resolve(makeOrder(data)));
    await service.create(actor(VENUE, 'mine'), '1', 'someone-elses');
    expect(branch.findFirst.mock.calls[0][0].where).toEqual({ id: 'mine', venueId: VENUE });
    order.findMany.mockResolvedValue([]);
    await service.listOpen(actor(VENUE, 'mine'), 'someone-elses');
    expect(order.findMany.mock.calls[0][0].where.branchId).toBe('mine');
    order.updateMany.mockResolvedValue({ count: 0 });
    order.findUnique.mockResolvedValue(null);
    await expect(service.markReady(actor(VENUE, 'mine'), ID)).rejects.toBeInstanceOf(NotFoundException);
    expect(order.updateMany.mock.calls[0][0].where.branchId).toBe('mine');
  });

  it('blocks new orders only once the branch subscription has expired', async () => {
    const { service, order, branch } = setup();
    branch.findFirst.mockResolvedValue({ id: BRANCH, paidUntil: new Date(Date.now() - 30 * 86_400_000) });
    await expect(service.create(actor(), '1')).rejects.toMatchObject({ status: 402 });
    expect(order.create).not.toHaveBeenCalled();
  });
});
