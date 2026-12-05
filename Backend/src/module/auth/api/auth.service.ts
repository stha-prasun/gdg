import { randomBytes } from 'node:crypto';
import {
  Inject,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import type { CookieOptions, Response } from 'express';
import {
  type AuthContext,
  capSessionTtlSeconds,
  getSessionAbsoluteTtlSeconds,
  getSessionCookieName,
  getSessionIdleTtlSeconds,
  normalizeEmail,
  PASSWORD_HASHER,
  type PasswordHasher,
  SESSION_REPOSITORY,
  SessionEntity,
  type SessionRepository,
} from '../../../common';
import { USER_REPOSITORY } from './constants/auth.constants';
import type { LoginDto } from './dto/login.dto';
import type { UserRepository } from './interface/user-repository.interface';

export interface LoginContext {
  ip?: string;
  userAgent?: string;
}

function resolveSameSite(): CookieOptions['sameSite'] {
  const value = process.env.SESSION_COOKIE_SAME_SITE?.trim().toLowerCase();

  if (value === 'none' || value === 'strict' || value === 'lax') {
    return value;
  }

  return 'lax';
}

function buildCookieOptions(maxAgeMilliseconds?: number): CookieOptions {
  return {
    httpOnly: true,
    secure: process.env.SESSION_COOKIE_SECURE === 'true',
    sameSite: resolveSameSite(),
    path: '/',
    ...(maxAgeMilliseconds === undefined ? {} : { maxAge: maxAgeMilliseconds }),
  };
}

@Injectable()
export class AuthService {
  constructor(
    @Inject(USER_REPOSITORY)
    private readonly users: UserRepository,
    @Inject(PASSWORD_HASHER)
    private readonly passwordHasher: PasswordHasher,
    @Inject(SESSION_REPOSITORY)
    private readonly sessions: SessionRepository,
  ) {}

  async login(dto: LoginDto, context: LoginContext, response: Response) {
    const email = normalizeEmail(dto.email);
    const user = await this.users.findByEmail(email);

    if (!user) {
      await this.passwordHasher.compareDummy(dto.password);
      throw new UnauthorizedException('Invalid credentials');
    }

    const passwordMatches = await this.passwordHasher.compare(
      dto.password,
      user.passwordHash,
    );

    if (!passwordMatches) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const now = new Date();
    const idleTtlSeconds = getSessionIdleTtlSeconds();
    const absoluteExpiresAt = new Date(
      now.getTime() + getSessionAbsoluteTtlSeconds() * 1000,
    );
    const sessionToken = randomBytes(32).toString('base64url');
    const csrfToken = randomBytes(32).toString('base64url');
    const session = new SessionEntity(
      user.id,
      csrfToken,
      now.toISOString(),
      now.toISOString(),
      absoluteExpiresAt.toISOString(),
      context.ip,
      context.userAgent,
    );
    const ttlSeconds = capSessionTtlSeconds(
      idleTtlSeconds,
      absoluteExpiresAt.getTime(),
      now.getTime(),
    );

    try {
      await this.sessions.create(sessionToken, session, ttlSeconds);
    } catch {
      throw new ServiceUnavailableException('Session store unavailable');
    }

    response.cookie(
      getSessionCookieName(),
      sessionToken,
      buildCookieOptions(idleTtlSeconds * 1000),
    );

    return {
      user: user.toPublic(),
      csrfToken,
    };
  }

  async logout(auth: AuthContext, response: Response): Promise<void> {
    try {
      await this.sessions.destroy(auth.sessionToken);
    } catch {
      throw new ServiceUnavailableException('Session store unavailable');
    }

    response.clearCookie(getSessionCookieName(), buildCookieOptions());
  }

  async me(auth: AuthContext) {
    const user = await this.users.findById(auth.session.userId);

    if (!user) {
      await this.sessions.destroy(auth.sessionToken).catch(() => undefined);
      throw new UnauthorizedException();
    }

    return {
      user: user.toPublic(),
      csrfToken: auth.session.csrfToken,
    };
  }
}
