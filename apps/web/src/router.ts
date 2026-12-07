/**
 * Minimal path router: a handful of routes don't justify a router library,
 * and the customer page must stay under 100KB of gzipped JS.
 */
export type VenuePage = 'staff' | 'stats' | 'team' | 'settings';

export type Route =
  | { name: 'customer'; token: string }
  | { name: 'venue'; slug: string; page: VenuePage }
  | { name: 'login' }
  | { name: 'request-access' }
  | { name: 'admin' }
  | { name: 'admin-subscriptions' }
  /** Old short links (/staff, /stats, /): send the user to their own venue. */
  | { name: 'home'; page: VenuePage }
  | { name: 'not-found' };

export const venuePath = (slug: string, page: VenuePage): string => `/v/${slug}/${page}`;

export function matchRoute(pathname: string): Route {
  const path = pathname.replace(/\/+$/, '') || '/';
  const customer = /^\/o\/([A-Za-z0-9]{10,32})$/.exec(path);
  if (customer) return { name: 'customer', token: customer[1] };
  const venue = /^\/v\/([a-z0-9][a-z0-9-]{0,38})\/(staff|stats|team|settings)$/.exec(path);
  if (venue) return { name: 'venue', slug: venue[1], page: venue[2] as VenuePage };
  if (path === '/login') return { name: 'login' };
  if (path === '/request-access') return { name: 'request-access' };
  if (path === '/admin') return { name: 'admin' };
  if (path === '/admin/subscriptions') return { name: 'admin-subscriptions' };
  if (path === '/staff') return { name: 'home', page: 'staff' };
  if (path === '/stats') return { name: 'home', page: 'stats' };
  if (path === '/') return { name: 'home', page: 'staff' };
  return { name: 'not-found' };
}
