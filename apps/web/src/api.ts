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
};
