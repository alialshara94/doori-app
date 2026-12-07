import { Body, Controller, Get, HttpCode, Post, Req, Res, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import { AuthGuard, CurrentUser, type AuthedRequest } from './auth.guard.js';
import { AuthService, type MeResponse } from './auth.service.js';
import { GoogleService } from './google.service.js';
import { RefreshService } from './refresh.service.js';
import { cookieHeader, createSession, parseCookies, REFRESH_COOKIE, refreshCookieHeader, type SessionUser } from './session.js';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly refreshTokens: RefreshService,
    private readonly google: GoogleService,
  ) {}

  /** `email` is the manager's email or the cashier's username; `password` the password or PIN. */
  @Post('login')
  @HttpCode(200)
  async login(
    @Body() body: { email?: unknown; password?: unknown },
    @Req() req: AuthedRequest,
    @Res({ passthrough: true }) res: Response,
  ): Promise<MeResponse> {
    const user = await this.auth.login(body?.email, body?.password, req.ip ?? 'unknown');
    await this.signIn(user, res);
    return this.auth.me(user);
  }

  /** Google ID token from the browser. Signs in approved accounts only. */
  @Post('google')
  @HttpCode(200)
  async googleLogin(
    @Body() body: { credential?: unknown },
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ status: 'ok'; me: MeResponse } | { status: 'pending' } | { status: 'unknown'; email: string }> {
    const outcome = await this.google.signIn(body?.credential);
    if (outcome.status !== 'ok') return outcome;
    await this.signIn(outcome.user, res);
    return { status: 'ok', me: await this.auth.me(outcome.user) };
  }

  private async signIn(user: SessionUser, res: Response): Promise<void> {
    const refresh = await this.refreshTokens.issue(user.id);
    res.setHeader('Set-Cookie', [cookieHeader(createSession(user)), refreshCookieHeader(refresh)]);
  }

  /** New access token from the refresh cookie: this is what keeps people signed in. */
  @Post('refresh')
  @HttpCode(204)
  async refresh(@Req() req: AuthedRequest, @Res({ passthrough: true }) res: Response): Promise<void> {
    const { user, next } = await this.refreshTokens.rotate(parseCookies(req.headers.cookie)[REFRESH_COOKIE]);
    const cookies = [cookieHeader(createSession(user))];
    if (next) cookies.push(refreshCookieHeader(next));
    res.setHeader('Set-Cookie', cookies);
  }

  @Post('logout')
  @HttpCode(204)
  async logout(@Req() req: AuthedRequest, @Res({ passthrough: true }) res: Response): Promise<void> {
    await this.refreshTokens.revokeToken(parseCookies(req.headers.cookie)[REFRESH_COOKIE]);
    res.setHeader('Set-Cookie', [cookieHeader('', 0), refreshCookieHeader('', 0)]);
  }

  @Get('me')
  @UseGuards(AuthGuard)
  me(@CurrentUser() user: SessionUser): Promise<MeResponse> {
    return this.auth.me(user);
  }
}
