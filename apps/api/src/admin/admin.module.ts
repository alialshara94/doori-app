import { Module } from '@nestjs/common';
import { AccessRequestsController, AdminController } from './admin.controller.js';
import { AdminService } from './admin.service.js';

@Module({
  controllers: [AccessRequestsController, AdminController],
  providers: [AdminService],
})
export class AdminModule {}
