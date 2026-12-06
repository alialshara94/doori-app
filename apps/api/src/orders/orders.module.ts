import { Module } from '@nestjs/common';
import { OrdersController } from './orders.controller.js';
import { OrdersGateway } from './orders.gateway.js';
import { OrdersService } from './orders.service.js';
import { PushController } from './push.controller.js';
import { PushService } from './push.service.js';

@Module({
  controllers: [OrdersController, PushController],
  providers: [OrdersService, OrdersGateway, PushService],
})
export class OrdersModule {}
