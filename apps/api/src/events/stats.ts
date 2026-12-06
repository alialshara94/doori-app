import { detectDevice, type Device } from './device.js';

export interface StatsOrder {
  id: string;
  readyAt: Date | null;
}

export interface StatsEvent {
  orderId: string;
  type: string;
  channel: string | null;
  ok: boolean;
  latencyMs: number | null;
  userAgent: string | null;
}

export interface ChannelStat {
  /** Orders where this channel was expected to alert the customer */
  attempts: number;
  delivered: number;
  rate: number | null;
  avgLatencyMs: number | null;
}

export interface StatsResult {
  generatedAt: string;
  funnel: {
    orders: number;
    scanned: number;
    enabled: number;
    /** Orders with the alert enabled that were then marked ready */
    readyEnabled: number;
    /** Of those, orders where at least one channel reached the customer */
    delivered: number;
  };
  /** Fractions 0..1, or null when there is nothing to divide by yet */
  rates: { scan: number | null; enable: number | null; reach: number | null };
  heard: { yes: number; no: number };
  byDevice: Record<Device, { orders: number; push: ChannelStat; page: ChannelStat }>;
}

const DEVICES: Device[] = ['ios', 'android', 'huawei', 'other'];

const ratio = (a: number, b: number): number | null => (b === 0 ? null : a / b);

function channelStat(attempts: number, delivered: number, latencies: number[]): ChannelStat {
  return {
    attempts,
    delivered,
    rate: ratio(delivered, attempts),
    avgLatencyMs: latencies.length ? Math.round(latencies.reduce((a, b) => a + b, 0) / latencies.length) : null,
  };
}

/** Pure calculation: easy to test, no database. */
export function computeStats(orders: StatsOrder[], events: StatsEvent[], now = new Date()): StatsResult {
  const byOrder = new Map<string, StatsEvent[]>();
  for (const e of events) {
    const list = byOrder.get(e.orderId);
    if (list) list.push(e);
    else byOrder.set(e.orderId, [e]);
  }

  const funnel = { orders: orders.length, scanned: 0, enabled: 0, readyEnabled: 0, delivered: 0 };
  const heard = { yes: 0, no: 0 };
  const acc = Object.fromEntries(
    DEVICES.map((d) => [
      d,
      { orders: 0, pushAttempts: 0, pushDelivered: 0, pushLat: [] as number[], pageAttempts: 0, pageDelivered: 0, pageLat: [] as number[] },
    ]),
  ) as Record<Device, { orders: number; pushAttempts: number; pushDelivered: number; pushLat: number[]; pageAttempts: number; pageDelivered: number; pageLat: number[] }>;

  for (const order of orders) {
    const evs = byOrder.get(order.id) ?? [];
    const first = (type: string) => evs.find((e) => e.type === type);
    const has = (type: string, ok = true) => evs.some((e) => e.type === type && e.ok === ok);

    const scanned = has('scanned');
    const enabled = has('enabled');
    if (scanned) funnel.scanned++;
    if (enabled) funnel.enabled++;

    // Device: from the phone's own events, preferring the moment it enabled the alert.
    const ua = first('enabled')?.userAgent ?? first('scanned')?.userAgent ?? evs.find((e) => e.userAgent)?.userAgent;
    const device = detectDevice(ua);
    if (evs.length > 0) acc[device].orders++;

    const readyEnabled = enabled && order.readyAt !== null;
    const pushShown = evs.filter((e) => e.type === 'push_shown' && e.ok);
    const ringStarted = evs.filter((e) => e.type === 'ring_started' && e.ok);
    const heardEvents = evs.filter((e) => e.type === 'customer_heard');
    const lastHeard = heardEvents[heardEvents.length - 1];
    if (lastHeard) lastHeard.ok ? heard.yes++ : heard.no++;

    if (readyEnabled) {
      funnel.readyEnabled++;
      acc[device].pageAttempts++;
      if (ringStarted.length) acc[device].pageDelivered++;
      for (const e of ringStarted.slice(0, 1)) if (e.latencyMs !== null) acc[device].pageLat.push(e.latencyMs);
      if (pushShown.length || ringStarted.length || lastHeard?.ok) funnel.delivered++;
    }

    if (has('push_sent') || has('push_sent', false)) {
      acc[device].pushAttempts++;
      if (pushShown.length) acc[device].pushDelivered++;
      for (const e of pushShown.slice(0, 1)) if (e.latencyMs !== null) acc[device].pushLat.push(e.latencyMs);
    }
  }

  const byDevice = Object.fromEntries(
    DEVICES.map((d) => {
      const a = acc[d];
      return [
        d,
        {
          orders: a.orders,
          push: channelStat(a.pushAttempts, a.pushDelivered, a.pushLat),
          page: channelStat(a.pageAttempts, a.pageDelivered, a.pageLat),
        },
      ];
    }),
  ) as StatsResult['byDevice'];

  return {
    generatedAt: now.toISOString(),
    funnel,
    rates: {
      scan: ratio(funnel.scanned, funnel.orders),
      enable: ratio(funnel.enabled, funnel.scanned),
      reach: ratio(funnel.delivered, funnel.readyEnabled),
    },
    heard,
    byDevice,
  };
}
