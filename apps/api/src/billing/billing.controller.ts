import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Put, UseGuards } from '@nestjs/common';
import { AuthGuard, CurrentActor, CurrentVenueId, Roles } from '../auth/auth.guard.js';
import type { Actor } from '../orders/orders.service.js';
import { BillingService, type BranchInfo, type Overview } from './billing.service.js';
import type { Prices } from './subscription.js';

/** The venue's own branches and subscription. */
@Controller()
@UseGuards(AuthGuard)
export class VenueBillingController {
  constructor(private readonly billing: BillingService) {}

  /** Staff need the branch list too: a cashier only gets their own. */
  @Get('branches')
  @Roles('owner', 'cashier')
  async branches(@CurrentActor() actor: Actor): Promise<{ id: string; name: string; blocked: boolean }[]> {
    const { branches } = await this.billing.forVenue(actor.venueId);
    return branches
      .filter((b) => !actor.branchId || b.id === actor.branchId)
      .map((b) => ({ id: b.id, name: b.name, blocked: b.status === 'expired' }));
  }

  @Patch('branches/:id')
  @Roles('owner')
  @HttpCode(204)
  rename(@CurrentVenueId() venueId: string, @Param('id', ParseUUIDPipe) id: string, @Body() body: { name?: unknown }): Promise<void> {
    return this.billing.renameBranch(venueId, id, body?.name);
  }

  @Get('subscription')
  @Roles('owner')
  subscription(@CurrentVenueId() venueId: string): Promise<{ prices: Prices; branches: BranchInfo[] }> {
    return this.billing.forVenue(venueId);
  }
}

/** System admin: prices, branches and payments. */
@Controller('admin')
@UseGuards(AuthGuard)
@Roles('admin')
export class AdminBillingController {
  constructor(private readonly billing: BillingService) {}

  @Get('subscriptions')
  overview(): Promise<Overview> {
    return this.billing.overview();
  }

  @Put('pricing')
  pricing(@Body() body: Record<string, unknown>): Promise<Prices> {
    return this.billing.setPrices(body ?? {});
  }

  @Post('venues/:id/branches')
  addBranch(@Param('id', ParseUUIDPipe) id: string, @Body() body: { name?: unknown }): Promise<{ id: string }> {
    return this.billing.addBranch(id, body?.name);
  }

  @Post('branches/:id/payments')
  pay(@Param('id', ParseUUIDPipe) id: string, @Body() body: Record<string, unknown>): Promise<{ amount: number; paidUntil: Date }> {
    return this.billing.recordPayment(id, body ?? {});
  }
}
