import { Body, Controller, Get, NotFoundException, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { OrdersService, type PublicOrder } from './orders.service.js';
import { isValidToken } from './token.js';

@Controller('orders')
export class OrdersController {
  constructor(private readonly orders: OrdersService) {}

  /** Staff: create an order from the number on the receipt. */
  @Post()
  create(@Body() body: { displayNumber?: unknown }): Promise<PublicOrder> {
    return this.orders.create(body?.displayNumber);
  }

  /** Staff: orders that are not yet collected. */
  @Get('open')
  listOpen(): Promise<PublicOrder[]> {
    return this.orders.listOpen();
  }

  /** Customer: look up an order by its link token. */
  @Get('by-token/:token')
  byToken(@Param('token') token: string): Promise<PublicOrder> {
    if (!isValidToken(token)) throw new NotFoundException('Order not found');
    return this.orders.findByToken(token);
  }

  @Post(':id/ready')
  ready(@Param('id', ParseUUIDPipe) id: string): Promise<PublicOrder> {
    return this.orders.markReady(id);
  }

  @Post(':id/collected')
  collected(@Param('id', ParseUUIDPipe) id: string): Promise<PublicOrder> {
    return this.orders.markCollected(id);
  }
}
