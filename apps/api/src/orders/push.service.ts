import { Injectable, Logger } from '@nestjs/common';
import { sendNotification, setVapidDetails } from 'web-push';
import { EventsService } from '../events/events.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { PublicOrder } from './orders.service.js';

export interface PushSubscriptionInput {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

/** Parse and validate the subscription object a browser gives us. */
export function parseSubscription(body: unknown): PushSubscriptionInput | null {
  if (typeof body !== 'object' || body === null) return null;
  const { endpoint, keys } = body as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } };
  if (typeof endpoint !== 'string' || endpoint.length > 2048) return null;
  try {
    if (new URL(endpoint).protocol !== 'https:') return null;
  } catch {
    return null;
  }
  if (typeof keys?.p256dh !== 'string' || typeof keys.auth !== 'string') return null;
  if (keys.p256dh.length > 256 || keys.auth.length > 64) return null;
  return { endpoint, keys: { p256dh: keys.p256dh, auth: keys.auth } };
}

@Injectable()
export class PushService {
  private readonly logger = new Logger(PushService.name);
  private readonly publicKey: string | null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly events: EventsService,
  ) {
    const { VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT } = process.env;
    if (VAPID_PUBLIC_KEY && VAPID_PRIVATE_KEY && VAPID_SUBJECT) {
      setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);
      this.publicKey = VAPID_PUBLIC_KEY;
    } else {
      this.publicKey = null;
      this.logger.warn('VAPID keys are not set: Web Push is disabled (run `pnpm --filter api vapid`)');
    }
  }

  getPublicKey(): string | null {
    return this.publicKey;
  }

  async save(orderId: string, sub: PushSubscriptionInput, userAgent: string | undefined): Promise<void> {
    const data = {
      orderId,
      p256dh: sub.keys.p256dh,
      auth: sub.keys.auth,
      userAgent: userAgent?.slice(0, 512) ?? null,
    };
    await this.prisma.pushSubscription.upsert({
      where: { endpoint: sub.endpoint },
      create: { endpoint: sub.endpoint, ...data },
      update: data,
    });
  }

  /** Send the "your order is ready" notification to every browser subscribed to this order. */
  async sendReady(order: PublicOrder): Promise<{ sent: number; failed: number }> {
    if (!this.publicKey) return { sent: 0, failed: 0 };

    const subs = await this.prisma.pushSubscription.findMany({ where: { orderId: order.id } });
    const payload = JSON.stringify({
      title: 'طلبك جاهز!',
      body: `الطلب رقم ${order.displayNumber} جاهز للاستلام`,
      url: `/o/${order.token}`,
      tag: `order-${order.id}`,
    });

    let sent = 0;
    let failed = 0;
    await Promise.all(
      subs.map(async (s) => {
        const started = Date.now();
        try {
          await sendNotification(
            { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
            payload,
            { TTL: 300, urgency: 'high' },
          );
          sent++;
          await this.events.record({
            orderId: order.id,
            type: 'push_sent',
            channel: 'push',
            userAgent: s.userAgent,
            ok: true,
            latencyMs: Date.now() - started,
          });
        } catch (err) {
          failed++;
          await this.events.record({
            orderId: order.id,
            type: 'push_sent',
            channel: 'push',
            userAgent: s.userAgent,
            ok: false,
            latencyMs: Date.now() - started,
          });
          const status = (err as { statusCode?: number }).statusCode;
          if (status === 404 || status === 410) {
            // The browser unsubscribed or the subscription expired.
            await this.prisma.pushSubscription.deleteMany({ where: { endpoint: s.endpoint } });
          } else {
            this.logger.warn(`Push failed (${status ?? 'network'}): ${String(err)}`);
          }
        }
      }),
    );
    return { sent, failed };
  }
}
