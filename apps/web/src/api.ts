export type OrderStatus = 'created' | 'ready' | 'collected';

export interface Order {
  id: string;
  displayNumber: string;
  token: string;
  status: OrderStatus;
  createdAt: string;
  readyAt: string | null;
  collectedAt: string | null;
}

export type ClientEventType = 'scanned' | 'enabled' | 'push_permission' | 'ring_started' | 'customer_heard';

export interface ChannelStat {
  attempts: number;
  delivered: number;
  rate: number | null;
  avgLatencyMs: number | null;
}
export type DeviceKey = 'ios' | 'android' | 'huawei' | 'other';
export interface Stats {
  generatedAt: string;
  funnel: { orders: number; scanned: number; enabled: number; readyEnabled: number; delivered: number };
  rates: { scan: number | null; enable: number | null; reach: number | null };
  heard: { yes: number; no: number };
  byDevice: Record<DeviceKey, { orders: number; push: ChannelStat; page: ChannelStat }>;
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...init?.headers },
  });
  if (!res.ok) throw new ApiError(res.status, await res.text());
  return (await res.json()) as T;
}

export const api = {
  orderByToken: (token: string) => request<Order>(`/orders/by-token/${encodeURIComponent(token)}`),
  pushPublicKey: () => request<{ publicKey: string }>('/push/public-key'),
  savePushSubscription: (token: string, subscription: unknown) =>
    request<{ ok: true }>(`/orders/by-token/${encodeURIComponent(token)}/push`, {
      method: 'POST',
      body: JSON.stringify(subscription),
    }),
  stats: () => request<Stats>('/stats'),
  /** Fire-and-forget: reporting an event must never disturb the customer. */
  trackEvent: (token: string, event: { type: ClientEventType; channel?: 'push' | 'page'; ok?: boolean }): Promise<void> =>
    fetch(`/api/orders/by-token/${encodeURIComponent(token)}/events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(event),
      keepalive: true,
    }).then(
      () => undefined,
      () => undefined,
    ),
  config: () => request<{ publicWebUrl: string }>('/config'),
  listOpen: () => request<Order[]>('/orders/open'),
  createOrder: (displayNumber: string) =>
    request<Order>('/orders', { method: 'POST', body: JSON.stringify({ displayNumber }) }),
  markReady: (id: string) => request<Order>(`/orders/${id}/ready`, { method: 'POST' }),
  markCollected: (id: string) => request<Order>(`/orders/${id}/collected`, { method: 'POST' }),
};

/** The link a customer opens (and the QR encodes) for an order. */
export const customerUrl = (baseUrl: string, token: string): string => `${baseUrl}/o/${token}`;
