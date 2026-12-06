import { Body, Controller, Get, NotFoundException, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { AuthGuard, CurrentVenueId, Roles } from '../auth/auth.guard.js';
import { OrdersService, type CustomerOrder, type PublicOrder } from './orders.service.js';
import { isValidToken } from './token.js';

@Controller('orders')
export class OrdersController {
  constructor(private readonly orders: OrdersService) {}

  /** Staff: create an order from the number on the receipt. */
  @Post()
  @UseGuards(AuthGuard)
  @Roles('owner')
  create(@CurrentVenueId() venueId: string, @Body() body: { displayNumber?: unknown }): Promise<PublicOrder> {
    return this.orders.create(venueId, body?.displayNumber);
  }

  /** Staff: orders of my venue that are not yet collected. */
  @Get('open')
  @UseGuards(AuthGuard)
  @Roles('owner')
  listOpen(@CurrentVenueId() venueId: string): Promise<PublicOrder[]> {
    return this.orders.listOpen(venueId);
  }

  /** Customer: look up an order by its link token (public: the token is the key). */
  @Get('by-token/:token')
  byToken(@Param('token') token: string): Promise<CustomerOrder> {
    if (!isValidToken(token)) throw new NotFoundException('Order not found');
    return this.orders.findByToken(token);
  }

  @Post(':id/ready')
  @UseGuards(AuthGuard)
  @Roles('owner')
  ready(@CurrentVenueId() venueId: string, @Param('id', ParseUUIDPipe) id: string): Promise<PublicOrder> {
    return this.orders.markReady(venueId, id);
  }

  @Post(':id/collected')
  @UseGuards(AuthGuard)
  @Roles('owner')
  collected(@CurrentVenueId() venueId: string, @Param('id', ParseUUIDPipe) id: string): Promise<PublicOrder> {
    return this.orders.markCollected(venueId, id);
  }
}
