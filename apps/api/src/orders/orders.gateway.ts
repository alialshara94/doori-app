import {
  ConnectedSocket,
  MessageBody,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import type { Server, Socket } from 'socket.io';
import { sessionFromCookieHeader } from '../auth/session.js';
import { isValidToken } from './token.js';
import type { PublicOrder } from './orders.service.js';

export const orderRoom = (token: string): string => `order:${token}`;
/** One staff room per venue: a venue only ever hears its own orders. */
export const staffRoom = (venueId: string): string => `staff:${venueId}`;
/** A cashier only hears their own branch. */
export const branchRoom = (branchId: string): string => `branch:${branchId}`;

/**
 * Real-time channel. A customer page joins the room of its own order token;
 * the staff page joins the staff room. Status changes are pushed to both.
 */
// CORS for the socket server is set in RedisIoAdapter (src/redis-io.adapter.ts).
@WebSocketGateway()
export class OrdersGateway {
  @WebSocketServer()
  server!: Server;

  @SubscribeMessage('order:join')
  joinOrder(@ConnectedSocket() client: Socket, @MessageBody() body: { token?: unknown }): { ok: boolean } {
    if (!isValidToken(body?.token)) return { ok: false };
    void client.join(orderRoom(body.token));
    return { ok: true };
  }

  @SubscribeMessage('staff:join')
  joinStaff(@ConnectedSocket() client: Socket): { ok: boolean } {
    // The staff room is chosen from the login cookie, never from client input.
    const user = sessionFromCookieHeader(client.handshake.headers.cookie);
    if (user?.role === 'owner' && user.venueId) void client.join(staffRoom(user.venueId));
    else if (user?.role === 'cashier' && user.branchId) void client.join(branchRoom(user.branchId));
    else return { ok: false };
    return { ok: true };
  }

  emitStatus(order: PublicOrder, venueId: string): void {
    if (!this.server) return;
    this.server.to(orderRoom(order.token)).to(staffRoom(venueId)).to(branchRoom(order.branchId)).emit('order:status', order);
  }
}
