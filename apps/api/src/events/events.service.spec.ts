import { BadRequestException, NotFoundException } from '@nestjs/common';
import type { PrismaService } from '../prisma/prisma.service.js';
import { EventsService } from './events.service.js';

const TOKEN = 'abcDEF234567';

function setup(order: { id: string; readyAt: Date | null } | null = { id: 'o1', readyAt: null }) {
  const event = { create: vi.fn().mockResolvedValue({}) };
  const orderModel = { findUnique: vi.fn().mockResolvedValue(order) };
  const service = new EventsService({ event, order: orderModel } as unknown as PrismaService);
  return { service, event };
}

describe('EventsService.recordFromClient', () => {
  it('stores the event with the phone user agent', async () => {
    const { service, event } = setup();
    await service.recordFromClient(TOKEN, { type: 'scanned' }, 'iPhone UA');
    expect(event.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ orderId: 'o1', type: 'scanned', userAgent: 'iPhone UA', ok: true, latencyMs: null }),
    });
  });

  it('measures latency since the order became ready', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-06T08:05:02Z'));
    const { service, event } = setup({ id: 'o1', readyAt: new Date('2026-12-06T08:05:00Z') });
    await service.recordFromClient(TOKEN, { type: 'push_shown', channel: 'push' }, 'UA');
    expect(event.create.mock.calls[0][0].data).toMatchObject({ latencyMs: 2000, channel: 'push' });
    vi.useRealTimers();
  });

  it('does not set latency for events unrelated to readiness', async () => {
    const { service, event } = setup({ id: 'o1', readyAt: new Date() });
    await service.recordFromClient(TOKEN, { type: 'enabled' }, 'UA');
    expect(event.create.mock.calls[0][0].data.latencyMs).toBeNull();
  });

  it('records ok=false for a denied permission', async () => {
    const { service, event } = setup();
    await service.recordFromClient(TOKEN, { type: 'push_permission', ok: false }, 'UA');
    expect(event.create.mock.calls[0][0].data.ok).toBe(false);
  });

  it.each([
    [{ type: 'collected' }], // server-only event
    [{ type: 'push_sent' }], // server-only event
    [{ type: 'nope' }],
    [{}],
    [null],
    [{ type: 'scanned', channel: 'carrier-pigeon' }],
    [{ type: 'scanned', ok: 'yes' }],
  ])('rejects %j', async (body) => {
    const { service, event } = setup();
    await expect(service.recordFromClient(TOKEN, body, 'UA')).rejects.toBeInstanceOf(BadRequestException);
    expect(event.create).not.toHaveBeenCalled();
  });

  it('404s for a malformed or unknown token', async () => {
    await expect(setup().service.recordFromClient('x', { type: 'scanned' }, 'UA')).rejects.toBeInstanceOf(NotFoundException);
    await expect(setup(null).service.recordFromClient(TOKEN, { type: 'scanned' }, 'UA')).rejects.toBeInstanceOf(NotFoundException);
  });
});

describe('EventsService.record', () => {
  it('never throws if the database write fails', async () => {
    const event = { create: vi.fn().mockRejectedValue(new Error('db down')) };
    const service = new EventsService({ event } as unknown as PrismaService);
    await expect(service.record({ orderId: 'o1', type: 'collected' })).resolves.toBeUndefined();
  });
});
