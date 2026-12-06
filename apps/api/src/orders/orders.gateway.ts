import {
  ConnectedSocket,
  MessageBody,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import type { Server, Socket } from 'socket.io';
import { isValidToken } from './token.js';
import type { PublicOrder } from './orders.service.js';

export const orderRoom = (token: string): string => `order:${token}`;
export const STAFF_ROOM = 'staff';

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
    void client.join(STAFF_ROOM);
    return { ok: true };
  }

  emitStatus(order: PublicOrder): void {
    if (!this.server) return;
    this.server.to(orderRoom(order.token)).to(STAFF_ROOM).emit('order:status', order);
  }
}
