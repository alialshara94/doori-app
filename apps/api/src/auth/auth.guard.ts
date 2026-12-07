import {
  type CanActivate,
  type ExecutionContext,
  createParamDecorator,
  ForbiddenException,
  Injectable,
  SetMetadata,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { type Role, type SessionUser, sessionFromCookieHeader } from './session.js';

const ROLES_KEY = 'roles';

/** Require a logged-in user with one of these roles. */
export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);

export type AuthedRequest = Request & { user?: SessionUser };

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<AuthedRequest>();
    const user = sessionFromCookieHeader(req.headers.cookie);
    if (!user) throw new UnauthorizedException('Not logged in');
    const roles = this.reflector.getAllAndOverride<Role[] | undefined>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (roles && !roles.includes(user.role)) throw new ForbiddenException('Not allowed');
    req.user = user;
    return true;
  }
}

/** The logged-in user (set by AuthGuard). */
export const CurrentUser = createParamDecorator((_data: unknown, ctx: ExecutionContext): SessionUser => {
  return ctx.switchToHttp().getRequest<AuthedRequest>().user!;
});

/** The venue of the logged-in owner. Every staff query is scoped by this. */
export const CurrentVenueId = createParamDecorator((_data: unknown, ctx: ExecutionContext): string => {
  const user = ctx.switchToHttp().getRequest<AuthedRequest>().user!;
  if (!user.venueId) throw new ForbiddenException('This account has no venue');
  return user.venueId;
});

/** Who is acting on orders: venue, user, and the branch a cashier is limited to. */
export const CurrentActor = createParamDecorator((_data: unknown, ctx: ExecutionContext) => {
  const user = ctx.switchToHttp().getRequest<AuthedRequest>().user!;
  if (!user.venueId) throw new ForbiddenException('This account has no venue');
  // A cashier without a branch must not fall through to "all branches".
  if (user.role === 'cashier' && !user.branchId) throw new ForbiddenException('This account has no branch');
  return { userId: user.id, venueId: user.venueId, branchId: user.role === 'cashier' ? user.branchId! : null };
});
