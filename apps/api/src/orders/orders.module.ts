import { Module } from '@nestjs/common';
import { EventsModule } from '../events/events.module.js';
import { OrdersController } from './orders.controller.js';
import { OrdersGateway } from './orders.gateway.js';
import { OrdersService } from './orders.service.js';
import { PushController } from './push.controller.js';
import { PushService } from './push.service.js';

@Module({
  imports: [EventsModule],
  controllers: [OrdersController, PushController],
  providers: [OrdersService, OrdersGateway, PushService],
})
export class OrdersModule {}
