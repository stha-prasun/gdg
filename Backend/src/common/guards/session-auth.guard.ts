import {
  type CanActivate,
  type ExecutionContext,
  Inject,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request } from 'express';
import {
  capSessionTtlSeconds,
  getSessionCookieName,
  getSessionIdleTtlSeconds,
  SESSION_REPOSITORY,
} from '../session/session.constants';
import type { AuthContext } from '../session/session.entity';
import type { SessionRepository } from '../session/session-repository.interface';

@Injectable()
export class SessionAuthGuard implements CanActivate {
  constructor(
    @Inject(SESSION_REPOSITORY)
    private readonly sessions: SessionRepository,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();
    const token = request.cookies?.[getSessionCookieName()] as
      | string
      | undefined;

    if (!token) {
      throw new UnauthorizedException();
    }

    let session = await this.sessions.find(token).catch(() => {
      throw new ServiceUnavailableException('Session store unavailable');
    });

    if (!session) {
      throw new UnauthorizedException();
    }

    const now = new Date();
    const absoluteExpiresAtMs = new Date(session.absoluteExpiresAt).getTime();

    if (
      Number.isNaN(absoluteExpiresAtMs) ||
      now.getTime() >= absoluteExpiresAtMs
    ) {
      await this.sessions.destroy(token).catch(() => undefined);
      throw new UnauthorizedException();
    }

    const ttlSeconds = capSessionTtlSeconds(
      getSessionIdleTtlSeconds(),
      absoluteExpiresAtMs,
      now.getTime(),
    );

    if (ttlSeconds > 0) {
      await this.sessions.touch(token, ttlSeconds).catch(() => undefined);
      session = { ...session, lastSeenAt: now.toISOString() };
    }

    (request as Request & { auth?: AuthContext }).auth = {
      sessionToken: token,
      session,
    };

    return true;
  }
}
