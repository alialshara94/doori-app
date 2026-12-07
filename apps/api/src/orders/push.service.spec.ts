import { sendNotification } from 'web-push';
import { parseSubscription, PushService } from './push.service.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import type { EventsService } from '../events/events.service.js';

vi.mock('web-push', () => ({
  setVapidDetails: vi.fn(),
  sendNotification: vi.fn(),
}));

const sub = { endpoint: 'https://push.example.com/abc', keys: { p256dh: 'p', auth: 'a' } };
const order = {
  id: 'o1',
  branchId: 'b1',
  displayNumber: '47',
  token: 'abcDEF234567',
  status: 'ready' as const,
  createdAt: new Date(),
  readyAt: new Date(),
  collectedAt: null,
};

function setup() {
  const pushSubscription = { findMany: vi.fn(), deleteMany: vi.fn(), upsert: vi.fn() };
  const events = { record: vi.fn().mockResolvedValue(undefined) };
  const service = new PushService({ pushSubscription } as unknown as PrismaService, events as unknown as EventsService);
  return { service, pushSubscription, events };
}

const ENV = { ...process.env };
beforeEach(() => {
  process.env.VAPID_PUBLIC_KEY = 'pub';
  process.env.VAPID_PRIVATE_KEY = 'priv';
  process.env.VAPID_SUBJECT = 'mailto:test@example.com';
  vi.mocked(sendNotification).mockReset();
});
afterEach(() => {
  process.env = { ...ENV };
});

describe('parseSubscription', () => {
  it('accepts a valid subscription', () => {
    expect(parseSubscription(sub)).toEqual(sub);
  });

  it.each([
    null,
    'x',
    {},
    { endpoint: 'http://insecure.example.com', keys: { p256dh: 'p', auth: 'a' } },
    { endpoint: 'not a url', keys: { p256dh: 'p', auth: 'a' } },
    { endpoint: sub.endpoint, keys: { p256dh: 'p' } },
    { endpoint: sub.endpoint },
  ])('rejects %j', (input) => {
    expect(parseSubscription(input)).toBeNull();
  });
});

describe('PushService', () => {
  it('sends the ready payload to every subscription of the order', async () => {
    const { service, pushSubscription } = setup();
    pushSubscription.findMany.mockResolvedValue([
      { endpoint: 'https://a.example.com/1', p256dh: 'p1', auth: 'a1' },
      { endpoint: 'https://b.example.com/2', p256dh: 'p2', auth: 'a2' },
    ]);
    vi.mocked(sendNotification).mockResolvedValue({} as never);

    await expect(service.sendReady(order)).resolves.toEqual({ sent: 2, failed: 0 });

    expect(sendNotification).toHaveBeenCalledTimes(2);
    const [, payload, options] = vi.mocked(sendNotification).mock.calls[0];
    expect(JSON.parse(payload as string)).toMatchObject({ url: '/o/abcDEF234567', body: expect.stringContaining('47') });
    expect(options).toMatchObject({ urgency: 'high' });
  });

  it('deletes subscriptions the push service reports as gone', async () => {
    const { service, pushSubscription } = setup();
    pushSubscription.findMany.mockResolvedValue([{ endpoint: 'https://a.example.com/1', p256dh: 'p', auth: 'a' }]);
    vi.mocked(sendNotification).mockRejectedValue({ statusCode: 410 });

    await expect(service.sendReady(order)).resolves.toEqual({ sent: 0, failed: 1 });
    expect(pushSubscription.deleteMany).toHaveBeenCalledWith({ where: { endpoint: 'https://a.example.com/1' } });
  });

  it('keeps the subscription on a temporary failure', async () => {
    const { service, pushSubscription } = setup();
    pushSubscription.findMany.mockResolvedValue([{ endpoint: 'https://a.example.com/1', p256dh: 'p', auth: 'a' }]);
    vi.mocked(sendNotification).mockRejectedValue({ statusCode: 503 });

    await service.sendReady(order);
    expect(pushSubscription.deleteMany).not.toHaveBeenCalled();
  });

  it('records push_sent events with the phone user agent, ok or failed', async () => {
    const { service, pushSubscription, events } = setup();
    pushSubscription.findMany.mockResolvedValue([
      { endpoint: 'https://a.example.com/1', p256dh: 'p', auth: 'a', userAgent: 'iPhone UA' },
      { endpoint: 'https://b.example.com/2', p256dh: 'p', auth: 'a', userAgent: 'Android UA' },
    ]);
    vi.mocked(sendNotification).mockResolvedValueOnce({} as never).mockRejectedValueOnce({ statusCode: 503 });

    await service.sendReady(order);

    const recorded = events.record.mock.calls.map(([e]) => [e.type, e.channel, e.userAgent, e.ok]);
    expect(recorded).toContainEqual(['push_sent', 'push', 'iPhone UA', true]);
    expect(recorded).toContainEqual(['push_sent', 'push', 'Android UA', false]);
  });

  it('does nothing when VAPID keys are missing', async () => {
    delete process.env.VAPID_PUBLIC_KEY;
    const { service, pushSubscription } = setup();
    expect(service.getPublicKey()).toBeNull();
    await expect(service.sendReady(order)).resolves.toEqual({ sent: 0, failed: 0 });
    expect(pushSubscription.findMany).not.toHaveBeenCalled();
  });

  it('upserts by endpoint so re-subscribing does not duplicate', async () => {
    const { service, pushSubscription } = setup();
    await service.save('o1', sub, 'UA');
    expect(pushSubscription.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ where: { endpoint: sub.endpoint } }),
    );
  });
});
