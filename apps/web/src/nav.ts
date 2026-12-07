/** Client-side navigation: swap pages without reloading the document. */
export const NAVIGATE = 'doori:navigate';
/** Fired after the venue profile changes, so the logged-in user is read again. */
export const ME_CHANGED = 'doori:me-changed';

export function navigate(path: string, { replace = false } = {}): void {
  window.history[replace ? 'replaceState' : 'pushState'](null, '', path);
  document.documentElement.scrollTop = 0;
  window.dispatchEvent(new Event(NAVIGATE));
}

/** The path to open in-app for a link click, or null to let the browser handle it. */
export function internalPath(e: MouseEvent): string | null {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return null;
  const link = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
  if (!link || link.target || link.hasAttribute('download')) return null;
  const url = new URL(link.href, window.location.href);
  if (url.origin !== window.location.origin || url.hash || url.pathname.startsWith('/api/')) return null;
  return url.pathname + url.search;
}
