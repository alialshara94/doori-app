import { Body, Controller, Get, NotFoundException, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';
import { AuthGuard, CurrentActor, Roles } from '../auth/auth.guard.js';
import { OrdersService, type Actor, type CustomerOrder, type PublicOrder } from './orders.service.js';
import { isValidToken } from './token.js';

@Controller('orders')
export class OrdersController {
  constructor(private readonly orders: OrdersService) {}

  /** Staff: create an order from the number on the receipt. */
  @Post()
  @UseGuards(AuthGuard)
  @Roles('owner', 'cashier')
  create(@CurrentActor() actor: Actor, @Body() body: { displayNumber?: unknown; branchId?: unknown }): Promise<PublicOrder> {
    return this.orders.create(actor, body?.displayNumber, body?.branchId);
  }

  /** Staff: orders of my venue (or my branch) that are not yet collected. */
  @Get('open')
  @UseGuards(AuthGuard)
  @Roles('owner', 'cashier')
  listOpen(
    @CurrentActor() actor: Actor,
    @Query('branchId', new ParseUUIDPipe({ optional: true })) branchId?: string,
  ): Promise<PublicOrder[]> {
    return this.orders.listOpen(actor, branchId);
  }

  /** Customer: look up an order by its link token (public: the token is the key). */
  @Get('by-token/:token')
  byToken(@Param('token') token: string): Promise<CustomerOrder> {
    if (!isValidToken(token)) throw new NotFoundException('Order not found');
    return this.orders.findByToken(token);
  }

  @Post(':id/ready')
  @UseGuards(AuthGuard)
  @Roles('owner', 'cashier')
  ready(@CurrentActor() actor: Actor, @Param('id', ParseUUIDPipe) id: string): Promise<PublicOrder> {
    return this.orders.markReady(actor, id);
  }

  @Post(':id/collected')
  @UseGuards(AuthGuard)
  @Roles('owner', 'cashier')
  collected(@CurrentActor() actor: Actor, @Param('id', ParseUUIDPipe) id: string): Promise<PublicOrder> {
    return this.orders.markCollected(actor, id);
  }
}
