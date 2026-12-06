import { Module } from '@nestjs/common';
import { HealthController } from './health.controller.js';
import { OrdersModule } from './orders/orders.module.js';
import { PrismaModule } from './prisma/prisma.module.js';

@Module({
  imports: [PrismaModule, OrdersModule],
  controllers: [HealthController],
})
export class AppModule {}
