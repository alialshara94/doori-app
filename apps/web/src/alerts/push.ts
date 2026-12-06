import { api } from '../api';

export type PushResult = 'subscribed' | 'denied' | 'unsupported' | 'error';

export function pushSupported(): boolean {
  return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

/** iPhone/iPad only deliver Web Push to sites added to the Home Screen. */
export function needsHomeScreenInstall(): boolean {
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent);
  const standalone =
    (navigator as unknown as { standalone?: boolean }).standalone === true ||
    window.matchMedia?.('(display-mode: standalone)').matches === true;
  return ios && !standalone;
}

export function urlBase64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
  const raw = atob(padded.replace(/-/g, '+').replace(/_/g, '/'));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

/**
 * Ask permission, register the service worker, subscribe to Web Push and send
 * the subscription to the server. `permission` is the promise from
 * `Notification.requestPermission()`, started by the caller *inside the click
 * handler* (iOS requires the prompt to come straight from the tap).
 */
export async function enablePush(token: string, permission: Promise<NotificationPermission>): Promise<PushResult> {
  if (!pushSupported()) return 'unsupported';
  try {
    if ((await permission) !== 'granted') return 'denied';

    const [{ publicKey }, registration] = await Promise.all([
      api.pushPublicKey(),
      navigator.serviceWorker.register('/sw.js').then(() => navigator.serviceWorker.ready),
    ]);

    const subscription =
      (await registration.pushManager.getSubscription()) ??
      (await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey),
      }));

    await api.savePushSubscription(token, subscription.toJSON());
    return 'subscribed';
  } catch {
    return 'error';
  }
}
