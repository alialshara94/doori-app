import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, UseGuards } from '@nestjs/common';
import { AuthGuard, CurrentVenueId, Roles } from '../auth/auth.guard.js';
import { TeamService, type Cashier } from './team.service.js';

/** Venue manager only: a cashier can never reach these. */
@Controller('cashiers')
@UseGuards(AuthGuard)
@Roles('owner')
export class TeamController {
  constructor(private readonly team: TeamService) {}

  @Get()
  list(@CurrentVenueId() venueId: string): Promise<Cashier[]> {
    return this.team.list(venueId);
  }

  @Post()
  create(@CurrentVenueId() venueId: string, @Body() body: Record<string, unknown>): Promise<{ id: string }> {
    return this.team.create(venueId, body ?? {});
  }

  @Patch(':id')
  @HttpCode(204)
  update(@CurrentVenueId() venueId: string, @Param('id', ParseUUIDPipe) id: string, @Body() body: Record<string, unknown>): Promise<void> {
    return this.team.update(venueId, id, body ?? {});
  }
}
