import { Module } from '@nestjs/common';
import { ConfigController } from './config.controller.js';
import { EventsModule } from './events/events.module.js';
import { HealthController } from './health.controller.js';
import { OrdersModule } from './orders/orders.module.js';
import { PrismaModule } from './prisma/prisma.module.js';

@Module({
  imports: [PrismaModule, EventsModule, OrdersModule],
  controllers: [HealthController, ConfigController],
})
export class AppModule {}
