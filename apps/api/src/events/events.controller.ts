import { Body, Controller, HttpCode, Param, Post, Headers } from '@nestjs/common';
import { EventsService } from './events.service.js';

@Controller('orders/by-token/:token/events')
export class EventsController {
  constructor(private readonly events: EventsService) {}

  /** Customer phone / service worker reports what happened (scanned, enabled, ...). */
  @Post()
  @HttpCode(204)
  async report(
    @Param('token') token: string,
    @Body() body: unknown,
    @Headers('user-agent') userAgent?: string,
  ): Promise<void> {
    await this.events.recordFromClient(token, body, userAgent);
  }
}
