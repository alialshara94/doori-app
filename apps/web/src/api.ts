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
  config: () => request<{ publicWebUrl: string }>('/config'),
  listOpen: () => request<Order[]>('/orders/open'),
  createOrder: (displayNumber: string) =>
    request<Order>('/orders', { method: 'POST', body: JSON.stringify({ displayNumber }) }),
  markReady: (id: string) => request<Order>(`/orders/${id}/ready`, { method: 'POST' }),
  markCollected: (id: string) => request<Order>(`/orders/${id}/collected`, { method: 'POST' }),
};

/** The link a customer opens (and the QR encodes) for an order. */
export const customerUrl = (baseUrl: string, token: string): string => `${baseUrl}/o/${token}`;
