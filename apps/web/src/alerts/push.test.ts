import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../api', () => ({
  api: {
    pushPublicKey: vi.fn().mockResolvedValue({ publicKey: 'BAAA' }),
    savePushSubscription: vi.fn().mockResolvedValue({ ok: true }),
  },
}));

import { api } from '../api';
import { enablePush, needsHomeScreenInstall, urlBase64ToUint8Array } from './push';

function stubBrowser(opts: { existing?: boolean } = {}) {
  const subscription = { toJSON: () => ({ endpoint: 'https://push.example.com/x', keys: { p256dh: 'p', auth: 'a' } }) };
  const pushManager = {
    getSubscription: vi.fn().mockResolvedValue(opts.existing ? subscription : null),
    subscribe: vi.fn().mockResolvedValue(subscription),
  };
  const registration = { pushManager };
  vi.stubGlobal('navigator', {
    userAgent: 'test',
    serviceWorker: { register: vi.fn().mockResolvedValue(registration), ready: Promise.resolve(registration) },
  });
  vi.stubGlobal('PushManager', class {});
  vi.stubGlobal('Notification', class {});
  return { pushManager };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe('urlBase64ToUint8Array', () => {
  it('decodes url-safe base64', () => {
    expect(Array.from(urlBase64ToUint8Array('AQID'))).toEqual([1, 2, 3]);
    expect(Array.from(urlBase64ToUint8Array('-_8'))).toEqual([251, 255]);
  });
});

describe('enablePush', () => {
  it('subscribes and sends the subscription to the server', async () => {
    const { pushManager } = stubBrowser();
    await expect(enablePush('abcDEF234567', Promise.resolve('granted'))).resolves.toBe('subscribed');
    expect(pushManager.subscribe).toHaveBeenCalledWith(expect.objectContaining({ userVisibleOnly: true }));
    expect(api.savePushSubscription).toHaveBeenCalledWith('abcDEF234567', expect.objectContaining({ endpoint: expect.any(String) }));
  });

  it('reuses an existing subscription', async () => {
    const { pushManager } = stubBrowser({ existing: true });
    await enablePush('abcDEF234567', Promise.resolve('granted'));
    expect(pushManager.subscribe).not.toHaveBeenCalled();
  });

  it('stops when permission is denied', async () => {
    const { pushManager } = stubBrowser();
    await expect(enablePush('abcDEF234567', Promise.resolve('denied'))).resolves.toBe('denied');
    expect(pushManager.subscribe).not.toHaveBeenCalled();
    expect(api.savePushSubscription).not.toHaveBeenCalled();
  });

  it('reports unsupported browsers', async () => {
    vi.stubGlobal('navigator', { userAgent: 'old' });
    await expect(enablePush('abcDEF234567', Promise.resolve('granted'))).resolves.toBe('unsupported');
  });

  it('reports an error if the server rejects the subscription', async () => {
    stubBrowser();
    vi.mocked(api.savePushSubscription).mockRejectedValueOnce(new Error('500'));
    await expect(enablePush('abcDEF234567', Promise.resolve('granted'))).resolves.toBe('error');
  });
});

describe('needsHomeScreenInstall', () => {
  it('is true on iPhone in a normal tab, false once installed or on Android', () => {
    vi.stubGlobal('navigator', { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)' });
    expect(needsHomeScreenInstall()).toBe(true);
    vi.stubGlobal('navigator', { userAgent: 'Mozilla/5.0 (iPhone)', standalone: true });
    expect(needsHomeScreenInstall()).toBe(false);
    vi.stubGlobal('navigator', { userAgent: 'Mozilla/5.0 (Linux; Android 15)' });
    expect(needsHomeScreenInstall()).toBe(false);
  });
});
