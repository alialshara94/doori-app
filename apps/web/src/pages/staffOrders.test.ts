import { describe, expect, it } from 'vitest';
import type { Order } from '../api';
import { applyOrderUpdate, waitText } from './staffOrders';

const make = (id: string, status: Order['status'], createdAt: string): Order => ({
  id,
  displayNumber: id,
  token: `tok${id}`.padEnd(12, 'x'),
  status,
  createdAt,
  readyAt: null,
  collectedAt: null,
});

describe('applyOrderUpdate', () => {
  const a = make('1', 'created', '2026-12-06T08:00:00Z');
  const b = make('2', 'created', '2026-12-06T08:05:00Z');

  it('adds a new order in creation order', () => {
    expect(applyOrderUpdate([b], a).map((o) => o.id)).toEqual(['1', '2']);
  });

  it('replaces an order when its status changes', () => {
    const next = applyOrderUpdate([a, b], { ...a, status: 'ready' });
    expect(next.map((o) => [o.id, o.status])).toEqual([
      ['1', 'ready'],
      ['2', 'created'],
    ]);
  });

  it('removes a collected order', () => {
    expect(applyOrderUpdate([a, b], { ...a, status: 'collected' }).map((o) => o.id)).toEqual(['2']);
  });
});

describe('waitText', () => {
  const base = new Date('2026-12-06T08:00:00Z').getTime();
  const at = (minutes: number) => base + minutes * 60_000;

  it('says "now" for the first minute', () => {
    expect(waitText('2026-12-06T08:00:00Z', at(0))).toBe('الآن');
    expect(waitText('2026-12-06T08:00:00Z', base + 59_000)).toBe('الآن');
  });

  it('counts minutes then hours', () => {
    expect(waitText('2026-12-06T08:00:00Z', at(3))).toBe('قبل 3 د');
    expect(waitText('2026-12-06T08:00:00Z', at(59))).toBe('قبل 59 د');
    expect(waitText('2026-12-06T08:00:00Z', at(125))).toBe('قبل 2 س');
  });

  it('never goes negative if the clocks differ slightly', () => {
    expect(waitText('2026-12-06T08:00:30Z', base)).toBe('الآن');
  });
});
