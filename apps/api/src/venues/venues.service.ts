import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { Venue } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

/** What a customer sees about the venue on their order page. */
export interface PublicVenue {
  slug: string;
  name: string;
  logoUrl: string | null;
  welcome: string | null;
  websiteUrl: string | null;
  reviewUrl: string | null;
  instagramUrl: string | null;
  phone: string | null;
}

export const toPublicVenue = (v: Venue): PublicVenue => ({
  slug: v.slug,
  name: v.name,
  logoUrl: v.logoUrl,
  welcome: v.welcome,
  websiteUrl: v.websiteUrl,
  reviewUrl: v.reviewUrl,
  instagramUrl: v.instagramUrl,
  phone: v.phone,
});

const URL_FIELDS = ['logoUrl', 'websiteUrl', 'reviewUrl', 'instagramUrl'] as const;

/** Accept only http(s) links (they end up as <a href> / <img src> on the customer page). */
export function cleanUrl(value: unknown, field: string): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value !== 'string') throw new BadRequestException(`${field} must be text`);
  const text = value.trim();
  if (!text) return null;
  if (text.length > 500) throw new BadRequestException(`${field} is too long`);
  try {
    const url = new URL(text);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') throw new Error('protocol');
  } catch {
    throw new BadRequestException(`${field} must be a valid http(s) link`);
  }
  return text;
}

function cleanText(value: unknown, field: string, max: number): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value !== 'string') throw new BadRequestException(`${field} must be text`);
  const text = value.trim();
  if (text.length > max) throw new BadRequestException(`${field} is too long (max ${max})`);
  return text || null;
}

@Injectable()
export class VenuesService {
  constructor(private readonly prisma: PrismaService) {}

  async get(venueId: string): Promise<Venue> {
    const venue = await this.prisma.venue.findUnique({ where: { id: venueId } });
    if (!venue) throw new NotFoundException('Venue not found');
    return venue;
  }

  /** The owner edits their own venue profile (the slug and status stay admin-only). */
  async update(venueId: string, body: Record<string, unknown>): Promise<Venue> {
    const data: Record<string, string | null> = {};
    if ('name' in body) {
      const name = cleanText(body.name, 'name', 80);
      if (!name) throw new BadRequestException('name is required');
      data.name = name;
    }
    if ('welcome' in body) data.welcome = cleanText(body.welcome, 'welcome', 280);
    if ('phone' in body) data.phone = cleanText(body.phone, 'phone', 32);
    for (const field of URL_FIELDS) {
      if (field in body) data[field] = cleanUrl(body[field], field);
    }
    return this.prisma.venue.update({ where: { id: venueId }, data });
  }
}
