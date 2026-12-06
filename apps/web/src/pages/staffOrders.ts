import type { Order } from '../api';

/** Apply a status update to the open-orders list: collected orders leave it. */
export function applyOrderUpdate(list: Order[], updated: Order): Order[] {
  const without = list.filter((o) => o.id !== updated.id);
  if (updated.status === 'collected') return without;
  return [...without, updated].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}
