import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, type AccessRequest } from '../generated/prisma/client.js';
import { generateTempPassword, hashPassword } from '../auth/password.js';
import { RefreshService } from '../auth/refresh.service.js';
import { MAIN_BRANCH_NAME, trialEnd } from '../billing/subscription.js';
import { SLUG_PATTERN, slugify } from '../auth/slug.js';
import { MailService } from '../mail/mail.service.js';
import { accessRequestMail, approvedMail } from '../mail/templates.js';
import { PrismaService } from '../prisma/prisma.service.js';

const webUrl = (): string => (process.env.PUBLIC_WEB_URL ?? process.env.WEB_ORIGIN ?? 'http://localhost:5173').replace(/\/+$/, '');

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const RESERVED_SLUGS = new Set(['admin', 'api', 'login', 'request-access', 'staff', 'stats', 'o', 'v']);

function cleanEmail(value: unknown): string {
  const email = typeof value === 'string' ? value.trim().toLowerCase() : '';
  if (!EMAIL_PATTERN.test(email) || email.length > 254) throw new BadRequestException('A valid email is required');
  return email;
}

function optionalText(value: unknown, max: number, field: string): string | null {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string' || value.trim().length > max) throw new BadRequestException(`${field} is invalid`);
  return value.trim();
}

export interface Created {
  venue: { id: string; slug: string; name: string };
  email: string;
  /** Shown once: the admin gives it to the venue, who should change it. */
  tempPassword: string;
  /** True if the login details were also emailed to the owner. */
  emailed: boolean;
}

@Injectable()
export class AdminService {
  private readonly requestsByIp = new Map<string, number[]>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
    private readonly refreshTokens: RefreshService,
  ) {}

  /** Public "request access" form. Light rate limit: 5 per hour per IP. */
  async submitRequest(body: Record<string, unknown>, ip: string, now = Date.now()): Promise<void> {
    const recent = (this.requestsByIp.get(ip) ?? []).filter((t) => now - t < 3_600_000);
    if (recent.length >= 5) throw new BadRequestException('Too many requests, try again later');
    const venueName = optionalText(body.venueName, 80, 'venueName');
    if (!venueName) throw new BadRequestException('venueName is required');
    const email = cleanEmail(body.email);
    const phone = optionalText(body.phone, 32, 'phone');
    const note = optionalText(body.note, 500, 'note');

    const duplicate = await this.prisma.accessRequest.findFirst({ where: { email, status: 'pending' } });
    if (!duplicate) {
      await this.prisma.accessRequest.create({ data: { venueName, email, phone, note } });
      const notify = (process.env.ADMIN_NOTIFY_EMAIL ?? process.env.ADMIN_EMAIL)?.trim();
      if (notify) void this.mail.send(accessRequestMail(notify, { venueName, email, phone, note }, `${webUrl()}/admin`));
    }
    this.requestsByIp.set(ip, [...recent, now]);
  }

  listRequests(): Promise<AccessRequest[]> {
    return this.prisma.accessRequest.findMany({ orderBy: [{ status: 'asc' }, { createdAt: 'desc' }], take: 200 });
  }

  async approve(id: string, body: { slug?: unknown; name?: unknown }): Promise<Created> {
    const request = await this.prisma.accessRequest.findUnique({ where: { id } });
    if (!request) throw new NotFoundException('Request not found');
    if (request.status !== 'pending') throw new ConflictException(`Request is already ${request.status}`);
    const created = await this.createVenueWithOwner({
      name: typeof body?.name === 'string' && body.name.trim() ? body.name : request.venueName,
      slug: body?.slug,
      email: request.email,
    });
    await this.prisma.accessRequest.update({ where: { id }, data: { status: 'approved', resolvedAt: new Date() } });
    return created;
  }

  async reject(id: string): Promise<void> {
    const { count } = await this.prisma.accessRequest.updateMany({
      where: { id, status: 'pending' },
      data: { status: 'rejected', resolvedAt: new Date() },
    });
    if (count === 0) throw new NotFoundException('No pending request with this id');
  }

  /** New venue + its owner login. Used by both "approve a request" and "create manually". */
  async createVenueWithOwner(input: { name: unknown; slug?: unknown; email: unknown }): Promise<Created> {
    const name = optionalText(input.name, 80, 'name');
    if (!name) throw new BadRequestException('name is required');
    const email = cleanEmail(input.email);
    const slug = await this.pickSlug(name, input.slug);
    if (await this.prisma.user.findUnique({ where: { email } })) {
      throw new ConflictException('A user with this email already exists');
    }
    const tempPassword = generateTempPassword();
    try {
      const venue = await this.prisma.venue.create({
        data: {
          name,
          slug,
          users: { create: { email, passwordHash: hashPassword(tempPassword), role: 'owner' } },
          branches: { create: { name: MAIN_BRANCH_NAME, isMain: true, paidUntil: trialEnd() } },
        },
      });
      const emailed = await this.mail.send(approvedMail(email, venue.name, tempPassword, `${webUrl()}/login`));
      return { venue: { id: venue.id, slug: venue.slug, name: venue.name }, email, tempPassword, emailed };
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        throw new ConflictException('Slug or email already in use');
      }
      throw err;
    }
  }

  private async pickSlug(name: string, requested: unknown): Promise<string> {
    if (typeof requested === 'string' && requested.trim()) {
      const slug = requested.trim().toLowerCase();
      if (!SLUG_PATTERN.test(slug) || RESERVED_SLUGS.has(slug)) throw new BadRequestException('Invalid slug');
      if (await this.prisma.venue.findUnique({ where: { slug } })) throw new ConflictException('Slug already in use');
      return slug;
    }
    const base = slugify(name) || 'venue';
    for (let i = 0; i < 20; i++) {
      const slug = i === 0 ? base : `${base.slice(0, 36)}-${i + 1}`;
      if (!RESERVED_SLUGS.has(slug) && !(await this.prisma.venue.findUnique({ where: { slug } }))) return slug;
    }
    throw new ConflictException('Could not find a free slug, please choose one');
  }

  async listVenues() {
    const venues = await this.prisma.venue.findMany({
      orderBy: { createdAt: 'desc' },
      include: { users: { where: { role: 'owner' }, select: { email: true } }, _count: { select: { orders: true } } },
    });
    return venues.map((v) => ({
      id: v.id,
      slug: v.slug,
      name: v.name,
      active: v.active,
      createdAt: v.createdAt,
      ownerEmail: v.users[0]?.email ?? null,
      orders: v._count.orders,
    }));
  }

  async setActive(id: string, active: unknown): Promise<void> {
    if (typeof active !== 'boolean') throw new BadRequestException('active must be a boolean');
    const { count } = await this.prisma.venue.updateMany({ where: { id }, data: { active } });
    if (count === 0) throw new NotFoundException('Venue not found');
  }

  /** Give a venue without an owner (e.g. the migrated pilot venue) its first login. */
  async createOwner(venueId: string, emailInput: unknown): Promise<{ email: string; tempPassword: string }> {
    const email = cleanEmail(emailInput);
    if (!(await this.prisma.venue.findUnique({ where: { id: venueId } }))) throw new NotFoundException('Venue not found');
    if (await this.prisma.user.findFirst({ where: { venueId, role: 'owner' } })) {
      throw new ConflictException('This venue already has an owner');
    }
    if (await this.prisma.user.findUnique({ where: { email } })) throw new ConflictException('Email already in use');
    const tempPassword = generateTempPassword();
    await this.prisma.user.create({ data: { email, passwordHash: hashPassword(tempPassword), role: 'owner', venueId } });
    return { email, tempPassword };
  }

  async resetPassword(venueId: string): Promise<{ email: string; tempPassword: string }> {
    const owner = await this.prisma.user.findFirst({ where: { venueId, role: 'owner' } });
    if (!owner) throw new NotFoundException('Venue owner not found');
    const tempPassword = generateTempPassword();
    await this.prisma.user.update({ where: { id: owner.id }, data: { passwordHash: hashPassword(tempPassword) } });
    await this.refreshTokens.revokeUser(owner.id);
    return { email: owner.email!, tempPassword };
  }
}
