import { Body, Controller, Get, Patch, UseGuards } from '@nestjs/common';
import { AuthGuard, CurrentVenueId, Roles } from '../auth/auth.guard.js';
import { toPublicVenue, VenuesService, type PublicVenue } from './venues.service.js';

/** The logged-in owner's own venue profile. */
@Controller('venue')
@UseGuards(AuthGuard)
@Roles('owner')
export class VenuesController {
  constructor(private readonly venues: VenuesService) {}

  @Get()
  async get(@CurrentVenueId() venueId: string): Promise<PublicVenue> {
    return toPublicVenue(await this.venues.get(venueId));
  }

  @Patch()
  async update(@CurrentVenueId() venueId: string, @Body() body: Record<string, unknown>): Promise<PublicVenue> {
    return toPublicVenue(await this.venues.update(venueId, body ?? {}));
  }
}
