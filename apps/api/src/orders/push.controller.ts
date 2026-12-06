import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Headers,
  NotFoundException,
  Param,
  Post,
  ServiceUnavailableException,
} from '@nestjs/common';
import { OrdersService } from './orders.service.js';
import { parseSubscription, PushService } from './push.service.js';
import { isValidToken } from './token.js';

@Controller()
export class PushController {
  constructor(
    private readonly push: PushService,
    private readonly orders: OrdersService,
  ) {}

  /** Public VAPID key the browser needs to subscribe. */
  @Get('push/public-key')
  publicKey(): { publicKey: string } {
    const publicKey = this.push.getPublicKey();
    if (!publicKey) throw new ServiceUnavailableException('Web Push is not configured');
    return { publicKey };
  }

  /** Customer: attach this browser's push subscription to the order. */
  @Post('orders/by-token/:token/push')
  async subscribe(
    @Param('token') token: string,
    @Body() body: unknown,
    @Headers('user-agent') userAgent?: string,
  ): Promise<{ ok: true }> {
    if (!isValidToken(token)) throw new NotFoundException('Order not found');
    const sub = parseSubscription(body);
    if (!sub) throw new BadRequestException('Invalid push subscription');
    const order = await this.orders.findByToken(token);
    await this.push.save(order.id, sub, userAgent);
    return { ok: true };
  }
}
