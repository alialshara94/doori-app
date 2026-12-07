import { Module } from '@nestjs/common';
import { AdminModule } from './admin/admin.module.js';
import { AuthModule } from './auth/auth.module.js';
import { ConfigController } from './config.controller.js';
import { EventsModule } from './events/events.module.js';
import { HealthController } from './health.controller.js';
import { BillingModule } from './billing/billing.module.js';
import { MailModule } from './mail/mail.module.js';
import { TeamModule } from './team/team.module.js';
import { OrdersModule } from './orders/orders.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { VenuesModule } from './venues/venues.module.js';

@Module({
  imports: [PrismaModule, MailModule, AuthModule, AdminModule, VenuesModule, EventsModule, OrdersModule, TeamModule, BillingModule],
  controllers: [HealthController, ConfigController],
})
export class AppModule {}
