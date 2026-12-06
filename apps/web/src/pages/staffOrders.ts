import type { Order } from '../api';

/** Apply a status update to the open-orders list: collected orders leave it. */
export function applyOrderUpdate(list: Order[], updated: Order): Order[] {
  const without = list.filter((o) => o.id !== updated.id);
  if (updated.status === 'collected') return without;
  return [...without, updated].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

/** How long ago, in short Arabic ("الآن", "قبل 3 د", "قبل 2 س"). */
export function waitText(iso: string, now: number): string {
  const minutes = Math.max(0, Math.floor((now - new Date(iso).getTime()) / 60_000));
  if (minutes < 1) return 'الآن';
  if (minutes < 60) return `قبل ${minutes} د`;
  return `قبل ${Math.floor(minutes / 60)} س`;
}
