import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Req, UseGuards } from '@nestjs/common';
import type { AccessRequest } from '../generated/prisma/client.js';
import { AuthGuard, Roles, type AuthedRequest } from '../auth/auth.guard.js';
import { AdminService, type Created } from './admin.service.js';

/** Anyone: ask to join. The admin decides. */
@Controller('access-requests')
export class AccessRequestsController {
  constructor(private readonly admin: AdminService) {}

  @Post()
  @HttpCode(204)
  async submit(@Body() body: Record<string, unknown>, @Req() req: AuthedRequest): Promise<void> {
    await this.admin.submitRequest(body ?? {}, req.ip ?? 'unknown');
  }
}

/** System admin only. */
@Controller('admin')
@UseGuards(AuthGuard)
@Roles('admin')
export class AdminController {
  constructor(private readonly admin: AdminService) {}

  @Get('requests')
  requests(): Promise<AccessRequest[]> {
    return this.admin.listRequests();
  }

  @Post('requests/:id/approve')
  approve(@Param('id', ParseUUIDPipe) id: string, @Body() body: { slug?: unknown; name?: unknown }): Promise<Created> {
    return this.admin.approve(id, body ?? {});
  }

  @Post('requests/:id/reject')
  @HttpCode(204)
  reject(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.admin.reject(id);
  }

  @Get('venues')
  venues() {
    return this.admin.listVenues();
  }

  @Post('venues')
  create(@Body() body: { name?: unknown; slug?: unknown; email?: unknown }): Promise<Created> {
    return this.admin.createVenueWithOwner({ name: body?.name, slug: body?.slug, email: body?.email });
  }

  @Patch('venues/:id')
  @HttpCode(204)
  setActive(@Param('id', ParseUUIDPipe) id: string, @Body() body: { active?: unknown }): Promise<void> {
    return this.admin.setActive(id, body?.active);
  }

  @Post('venues/:id/owner')
  owner(@Param('id', ParseUUIDPipe) id: string, @Body() body: { email?: unknown }): Promise<{ email: string; tempPassword: string }> {
    return this.admin.createOwner(id, body?.email);
  }

  @Post('venues/:id/reset-password')
  reset(@Param('id', ParseUUIDPipe) id: string): Promise<{ email: string; tempPassword: string }> {
    return this.admin.resetPassword(id);
  }
}
