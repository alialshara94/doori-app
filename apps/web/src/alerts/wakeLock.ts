/**
 * Keeps the screen on while the customer waits, so the page (and its socket)
 * is not suspended. The browser drops the lock when the tab is hidden, so it
 * is requested again when the tab becomes visible.
 */
export interface WakeLockHandle {
  acquire(): Promise<boolean>;
  release(): void;
}

export function createWakeLock(): WakeLockHandle {
  let sentinel: WakeLockSentinel | null = null;
  let wanted = false;

  async function request(): Promise<boolean> {
    if (!('wakeLock' in navigator)) return false;
    try {
      sentinel = await navigator.wakeLock.request('screen');
      sentinel.addEventListener('release', () => {
        sentinel = null;
      });
      return true;
    } catch {
      return false; // e.g. battery saver
    }
  }

  const onVisible = () => {
    if (wanted && !sentinel && document.visibilityState === 'visible') void request();
  };

  return {
    async acquire() {
      wanted = true;
      document.addEventListener('visibilitychange', onVisible);
      return request();
    },
    release() {
      wanted = false;
      document.removeEventListener('visibilitychange', onVisible);
      void sentinel?.release();
      sentinel = null;
    },
  };
}
