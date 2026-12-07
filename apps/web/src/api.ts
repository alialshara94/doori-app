export type OrderStatus = 'created' | 'ready' | 'collected';

export interface Order {
  id: string;
  branchId?: string;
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
  email: string | null;
  /** the cashier's name, otherwise the email */
  name: string;
  role: 'admin' | 'owner' | 'cashier';
  venue: { id: string; slug: string; name: string } | null;
  /** cashiers only */
  branch: { id: string; name: string } | null;
}

export type GoogleResult = { status: 'ok'; me: Me } | { status: 'pending' } | { status: 'unknown'; email: string };

export interface Branch {
  id: string;
  name: string;
  /** subscription expired: no new orders */
  blocked: boolean;
}

export interface Cashier {
  id: string;
  name: string;
  username: string;
  active: boolean;
  branchId: string;
  created: number;
  collected: number;
}

export type SubscriptionStatus = 'trial' | 'active' | 'expiring' | 'grace' | 'expired';

export interface Prices {
  baseMonthly: number;
  extraBranchMonthly: number;
  yearlyMonths: number;
}

export interface BranchSubscription {
  id: string;
  name: string;
  isMain: boolean;
  paidUntil: string;
  status: SubscriptionStatus;
  monthly: number;
}

export interface SubscriptionOverview {
  prices: Prices;
  branches: (BranchSubscription & { venueId: string; venueName: string; venueActive: boolean })[];
  payments: { id: string; venueName: string; branchName: string; amount: number; months: number; note: string | null; createdAt: string; periodEnd: string }[];
  receivedThisMonth: number;
  monthlyRecurring: number;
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

let refreshing: Promise<boolean> | null = null;

/**
 * Trade the long-lived refresh cookie for a new access cookie. One request at a time.
 * false = really signed out; a server or network problem throws instead.
 */
export function refreshSession(): Promise<boolean> {
  refreshing ??= fetch('/api/auth/refresh', { method: 'POST', credentials: 'include' })
    .then((res) => {
      if (res.ok) return true;
      if (res.status === 401) return false;
      throw new ApiError(res.status, 'Could not refresh the session');
    })
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const send = () =>
    fetch(`/api${path}`, {
      credentials: 'include',
      ...init,
      headers: { 'Content-Type': 'application/json', ...init?.headers },
    });
  let res = await send();
  // The access token lives 15 minutes: renew it quietly and repeat the request.
  if (res.status === 401 && path !== '/auth/login' && path !== '/auth/google' && path !== '/auth/logout' && !path.startsWith('/orders/by-token')) {
    if (await refreshSession()) res = await send();
    else if (path !== '/auth/me') window.location.assign('/login');
  }
  if (!res.ok) throw new ApiError(res.status, await res.text());
  if (res.status === 204 || res.headers.get('content-length') === '0') return undefined as T;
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
  stats: (branchId?: string) => request<Stats>(branchId ? `/stats?branchId=${branchId}` : '/stats'),
  branches: () => request<Branch[]>('/branches'),
  renameBranch: (id: string, name: string) => request<void>(`/branches/${id}`, { method: 'PATCH', body: JSON.stringify({ name }) }),
  subscription: () => request<{ prices: Prices; branches: BranchSubscription[] }>('/subscription'),
  cashiers: () => request<Cashier[]>('/cashiers'),
  addCashier: (data: { name: string; username: string; pin: string; branchId?: string }) =>
    request<{ id: string }>('/cashiers', { method: 'POST', body: JSON.stringify(data) }),
  updateCashier: (id: string, data: { pin?: string; active?: boolean; branchId?: string }) =>
    request<void>(`/cashiers/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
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
  googleLogin: (credential: string) =>
    request<GoogleResult>('/auth/google', { method: 'POST', body: JSON.stringify({ credential }) }),
  logout: () => request<void>('/auth/logout', { method: 'POST' }),
  me: () => request<Me>('/auth/me'),
  getVenue: () => request<Venue>('/venue'),
  updateVenue: (data: Partial<Venue>) => request<Venue>('/venue', { method: 'PATCH', body: JSON.stringify(data) }),
  requestAccess: (data: { venueName: string; email: string; phone: string; note: string }) =>
    request<void>('/access-requests', { method: 'POST', body: JSON.stringify(data) }),
  admin: {
    subscriptions: () => request<SubscriptionOverview>('/admin/subscriptions'),
    setPrices: (prices: Prices) => request<Prices>('/admin/pricing', { method: 'PUT', body: JSON.stringify(prices) }),
    addBranch: (venueId: string, name: string) =>
      request<{ id: string }>(`/admin/venues/${venueId}/branches`, { method: 'POST', body: JSON.stringify({ name }) }),
    recordPayment: (branchId: string, data: { months: number; amount?: number; note?: string }) =>
      request<{ amount: number; paidUntil: string }>(`/admin/branches/${branchId}/payments`, {
        method: 'POST',
        body: JSON.stringify(data),
      }),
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
  config: () => request<{ publicWebUrl: string; googleClientId: string | null }>('/config'),
  listOpen: () => request<Order[]>('/orders/open'),
  createOrder: (displayNumber: string, branchId?: string) =>
    request<Order>('/orders', { method: 'POST', body: JSON.stringify({ displayNumber, branchId }) }),
  markReady: (id: string) => request<Order>(`/orders/${id}/ready`, { method: 'POST' }),
  markCollected: (id: string) => request<Order>(`/orders/${id}/collected`, { method: 'POST' }),
};

/** The link a customer opens (and the QR encodes) for an order. */
export const customerUrl = (baseUrl: string, token: string): string => `${baseUrl}/o/${token}`;
