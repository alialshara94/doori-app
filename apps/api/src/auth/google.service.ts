import { ForbiddenException, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { OAuth2Client, type TokenPayload } from 'google-auth-library';
import { PrismaService } from '../prisma/prisma.service.js';
import type { SessionUser } from './session.js';

export type GoogleOutcome =
  | { status: 'ok'; user: SessionUser }
  /** asked to join already, the admin has not decided */
  | { status: 'pending' }
  /** no account: the web app offers the join form with this email filled in */
  | { status: 'unknown'; email: string };

/** "Sign in with Google". Google only proves who the person is; the admin still decides who gets in. */
@Injectable()
export class GoogleService {
  private readonly client = new OAuth2Client();

  constructor(private readonly prisma: PrismaService) {}

  /** Signature, audience, issuer and expiry are checked by Google's library. */
  protected async verify(idToken: string, clientId: string): Promise<TokenPayload | undefined> {
    const ticket = await this.client.verifyIdToken({ idToken, audience: clientId });
    return ticket.getPayload();
  }

  async signIn(credential: unknown): Promise<GoogleOutcome> {
    const clientId = process.env.GOOGLE_CLIENT_ID;
    if (!clientId) throw new NotFoundException('Google sign-in is not set up');
    if (typeof credential !== 'string' || !credential) throw new UnauthorizedException('Missing Google credential');

    const payload = await this.verify(credential, clientId).catch(() => undefined);
    if (!payload?.email) throw new UnauthorizedException('Google sign-in failed');
    const email = payload.email.toLowerCase();
    // Google vouches for the owner of an address only for Gmail and Workspace accounts.
    if (!payload.email_verified || !(email.endsWith('@gmail.com') || payload.hd)) {
      throw new ForbiddenException('This email must sign in with a password');
    }

    const user = await this.prisma.user.findUnique({ where: { email }, include: { venue: true } });
    if (user) {
      if (!user.active || (user.venue && !user.venue.active)) throw new UnauthorizedException('Account is disabled');
      return { status: 'ok', user: { id: user.id, role: user.role, venueId: user.venueId, branchId: user.branchId } };
    }
    const pending = await this.prisma.accessRequest.findFirst({ where: { email, status: 'pending' } });
    return pending ? { status: 'pending' } : { status: 'unknown', email };
  }
}
