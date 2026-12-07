import { Module } from '@nestjs/common';
import { AdminBillingController, VenueBillingController } from './billing.controller.js';
import { BillingService } from './billing.service.js';

@Module({
  controllers: [VenueBillingController, AdminBillingController],
  providers: [BillingService],
})
export class BillingModule {}
