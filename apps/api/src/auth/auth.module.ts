import { Global, Module } from '@nestjs/common';
import { AuthController } from './auth.controller.js';
import { AuthGuard } from './auth.guard.js';
import { AuthService } from './auth.service.js';
import { RefreshService } from './refresh.service.js';

@Global()
@Module({
  controllers: [AuthController],
  providers: [AuthService, AuthGuard, RefreshService],
  exports: [AuthService, AuthGuard, RefreshService],
})
export class AuthModule {}
