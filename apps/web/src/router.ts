/**
 * Minimal path router: three routes don't justify a router library,
 * and the customer page must stay under 100KB of gzipped JS.
 */
export type Route =
  | { name: 'customer'; token: string }
  | { name: 'staff' }
  | { name: 'stats' }
  | { name: 'not-found' };

export function matchRoute(pathname: string): Route {
  const path = pathname.replace(/\/+$/, '') || '/';
  const customer = /^\/o\/([A-Za-z0-9]{10,32})$/.exec(path);
  if (customer) return { name: 'customer', token: customer[1] };
  if (path === '/staff') return { name: 'staff' };
  if (path === '/stats') return { name: 'stats' };
  return { name: 'not-found' };
}
