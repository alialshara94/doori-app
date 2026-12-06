import { computeStats, type StatsEvent, type StatsOrder } from './stats.js';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)';
const ANDROID = 'Mozilla/5.0 (Linux; Android 15; SM-S928B)';
const READY = new Date('2026-12-06T08:05:00Z');

const ev = (orderId: string, type: string, over: Partial<StatsEvent> = {}): StatsEvent => ({
  orderId,
  type,
  channel: null,
  ok: true,
  latencyMs: null,
  userAgent: null,
  ...over,
});

describe('computeStats', () => {
  it('returns nulls, not NaN, when there is no data', () => {
    const s = computeStats([], []);
    expect(s.rates).toEqual({ scan: null, enable: null, reach: null });
    expect(s.funnel.orders).toBe(0);
    expect(s.byDevice.ios.push.rate).toBeNull();
  });

  it('computes the funnel and the three pilot rates', () => {
    const orders: StatsOrder[] = [
      { id: '1', readyAt: READY },
      { id: '2', readyAt: READY },
      { id: '3', readyAt: READY },
      { id: '4', readyAt: null },
    ];
    const events: StatsEvent[] = [
      // 1: scanned, enabled, phone rang
      ev('1', 'scanned', { userAgent: ANDROID }),
      ev('1', 'enabled', { userAgent: ANDROID }),
      ev('1', 'ring_started', { channel: 'page', latencyMs: 400 }),
      // 2: scanned, enabled, nothing reached it
      ev('2', 'scanned', { userAgent: IPHONE }),
      ev('2', 'enabled', { userAgent: IPHONE }),
      // 3: scanned only (never enabled)
      ev('3', 'scanned', { userAgent: IPHONE }),
      // 4: nothing
    ];
    const s = computeStats(orders, events);

    expect(s.funnel).toEqual({ orders: 4, scanned: 3, enabled: 2, readyEnabled: 2, delivered: 1 });
    expect(s.rates.scan).toBeCloseTo(3 / 4);
    expect(s.rates.enable).toBeCloseTo(2 / 3);
    expect(s.rates.reach).toBeCloseTo(1 / 2);
  });

  it('counts an order as reached by push even if the page never rang', () => {
    const s = computeStats(
      [{ id: '1', readyAt: READY }],
      [
        ev('1', 'enabled', { userAgent: IPHONE }),
        ev('1', 'push_sent', { channel: 'push', userAgent: IPHONE, latencyMs: 90 }),
        ev('1', 'push_shown', { channel: 'push', userAgent: IPHONE, latencyMs: 1500 }),
      ],
    );
    expect(s.funnel.delivered).toBe(1);
    expect(s.byDevice.ios.push).toEqual({ attempts: 1, delivered: 1, rate: 1, avgLatencyMs: 1500 });
    expect(s.byDevice.ios.page).toMatchObject({ attempts: 1, delivered: 0, rate: 0 });
  });

  it('separates devices and channels, and averages latency', () => {
    const orders: StatsOrder[] = [
      { id: '1', readyAt: READY },
      { id: '2', readyAt: READY },
      { id: '3', readyAt: READY },
    ];
    const events: StatsEvent[] = [
      ev('1', 'enabled', { userAgent: ANDROID }),
      ev('1', 'push_sent', { channel: 'push' }),
      ev('1', 'push_shown', { channel: 'push', latencyMs: 1000 }),
      ev('2', 'enabled', { userAgent: ANDROID }),
      ev('2', 'push_sent', { channel: 'push' }),
      ev('2', 'push_shown', { channel: 'push', latencyMs: 3000 }),
      ev('3', 'enabled', { userAgent: IPHONE }),
      ev('3', 'push_sent', { channel: 'push' }), // sent, never shown
    ];
    const s = computeStats(orders, events);
    expect(s.byDevice.android.push).toEqual({ attempts: 2, delivered: 2, rate: 1, avgLatencyMs: 2000 });
    expect(s.byDevice.ios.push).toEqual({ attempts: 1, delivered: 0, rate: 0, avgLatencyMs: null });
  });

  it('counts a failed push attempt too, and unknown devices as "other"', () => {
    const s = computeStats(
      [{ id: '1', readyAt: READY }],
      [ev('1', 'enabled'), ev('1', 'push_sent', { channel: 'push', ok: false })],
    );
    expect(s.byDevice.other.push).toMatchObject({ attempts: 1, delivered: 0 });
  });

  it('uses the last answer to "did you hear it?" per order', () => {
    const s = computeStats(
      [
        { id: '1', readyAt: READY },
        { id: '2', readyAt: READY },
      ],
      [
        ev('1', 'customer_heard', { ok: false }),
        ev('1', 'customer_heard', { ok: true }),
        ev('2', 'customer_heard', { ok: false }),
      ],
    );
    expect(s.heard).toEqual({ yes: 1, no: 1 });
  });

  it('ignores events of orders that no longer exist', () => {
    const s = computeStats([], [ev('ghost', 'scanned')]);
    expect(s.funnel.scanned).toBe(0);
  });
});
