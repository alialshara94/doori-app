import { Global, Module } from '@nestjs/common';
import { AuthController } from './auth.controller.js';
import { AuthGuard } from './auth.guard.js';
import { AuthService } from './auth.service.js';
import { GoogleService } from './google.service.js';
import { RefreshService } from './refresh.service.js';

@Global()
@Module({
  controllers: [AuthController],
  providers: [AuthService, AuthGuard, RefreshService, GoogleService],
  exports: [AuthService, AuthGuard, RefreshService],
})
export class AuthModule {}
