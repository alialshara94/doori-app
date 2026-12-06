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

export interface Venue {
  slug: string;
  name: string;
  logoUrl: string | null;
  welcome: string | null;
  websiteUrl: string | null;
  reviewUrl: string | null;
  instagramUrl: string | null;
  phone: string | null;
}

/** What the customer page gets: the order plus the venue's public profile. */
export type CustomerOrder = Order & { venue: Venue };

export interface Me {
  id: string;
  email: string;
  role: 'admin' | 'owner';
  venue: { id: string; slug: string; name: string } | null;
}

export interface AccessRequest {
  id: string;
  venueName: string;
  email: string;
  phone: string | null;
  note: string | null;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: string;
}

export interface AdminVenue {
  id: string;
  slug: string;
  name: string;
  active: boolean;
  createdAt: string;
  ownerEmail: string | null;
  orders: number;
}

export interface Created {
  venue: { id: string; slug: string; name: string };
  email: string;
  tempPassword: string;
  emailed: boolean;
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
    credentials: 'include',
    ...init,
    headers: { 'Content-Type': 'application/json', ...init?.headers },
  });
  if (res.status === 401 && path !== '/auth/login' && path !== '/auth/me' && !path.startsWith('/orders/by-token')) {
    // Session expired while using a staff page: go and log in again.
    window.location.assign('/login');
  }
  if (!res.ok) throw new ApiError(res.status, await res.text());
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export const api = {
  orderByToken: (token: string) => request<CustomerOrder>(`/orders/by-token/${encodeURIComponent(token)}`),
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
  login: (email: string, password: string) =>
    request<Me>('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }),
  logout: () => request<void>('/auth/logout', { method: 'POST' }),
  me: () => request<Me>('/auth/me'),
  getVenue: () => request<Venue>('/venue'),
  updateVenue: (data: Partial<Venue>) => request<Venue>('/venue', { method: 'PATCH', body: JSON.stringify(data) }),
  requestAccess: (data: { venueName: string; email: string; phone: string; note: string }) =>
    request<void>('/access-requests', { method: 'POST', body: JSON.stringify(data) }),
  admin: {
    requests: () => request<AccessRequest[]>('/admin/requests'),
    approve: (id: string, slug?: string) =>
      request<Created>(`/admin/requests/${id}/approve`, { method: 'POST', body: JSON.stringify(slug ? { slug } : {}) }),
    reject: (id: string) => request<void>(`/admin/requests/${id}/reject`, { method: 'POST' }),
    venues: () => request<AdminVenue[]>('/admin/venues'),
    createVenue: (data: { name: string; email: string; slug?: string }) =>
      request<Created>('/admin/venues', { method: 'POST', body: JSON.stringify(data) }),
    setActive: (id: string, active: boolean) =>
      request<void>(`/admin/venues/${id}`, { method: 'PATCH', body: JSON.stringify({ active }) }),
    createOwner: (id: string, email: string) =>
      request<{ email: string; tempPassword: string }>(`/admin/venues/${id}/owner`, {
        method: 'POST',
        body: JSON.stringify({ email }),
      }),
    resetPassword: (id: string) =>
      request<{ email: string; tempPassword: string }>(`/admin/venues/${id}/reset-password`, { method: 'POST' }),
  },
  config: () => request<{ publicWebUrl: string }>('/config'),
  listOpen: () => request<Order[]>('/orders/open'),
  createOrder: (displayNumber: string) =>
    request<Order>('/orders', { method: 'POST', body: JSON.stringify({ displayNumber }) }),
  markReady: (id: string) => request<Order>(`/orders/${id}/ready`, { method: 'POST' }),
  markCollected: (id: string) => request<Order>(`/orders/${id}/collected`, { method: 'POST' }),
};

/** The link a customer opens (and the QR encodes) for an order. */
export const customerUrl = (baseUrl: string, token: string): string => `${baseUrl}/o/${token}`;
