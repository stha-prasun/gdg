import { UnauthorizedException } from '@nestjs/common';
import type { Response } from 'express';
import {
  type AuthContext,
  getSessionCookieName,
  type PasswordHasher,
  type SessionEntity,
  type SessionRepository,
} from '../../../common';
import { UserRole } from '../../prisma/generated/client';
import { AuthService } from './auth.service';
import { UserEntity } from './entities/user.entity';
import type { UserRepository } from './interface/user-repository.interface';

function buildUser(): UserEntity {
  return new UserEntity(
    'user-1',
    'admin@example.com',
    'hashed-password',
    UserRole.ADMIN,
    new Date('2026-01-01T00:00:00.000Z'),
    new Date('2026-01-01T00:00:00.000Z'),
  );
}

function buildResponse(): Response {
  return {
    cookie: jest.fn(),
    clearCookie: jest.fn(),
  } as unknown as Response;
}

function buildAuth(session: Partial<SessionEntity> = {}): AuthContext {
  return {
    sessionToken: 'session-token',
    session: {
      userId: 'user-1',
      csrfToken: 'csrf-token',
      createdAt: new Date().toISOString(),
      lastSeenAt: new Date().toISOString(),
      absoluteExpiresAt: new Date(Date.now() + 60_000).toISOString(),
      ...session,
    } as SessionEntity,
  };
}

describe('AuthService', () => {
  let users: jest.Mocked<UserRepository>;
  let passwordHasher: jest.Mocked<PasswordHasher>;
  let sessions: jest.Mocked<SessionRepository>;
  let service: AuthService;

  beforeEach(() => {
    users = {
      findByEmail: jest.fn(),
      findById: jest.fn(),
      create: jest.fn(),
    };
    passwordHasher = {
      hash: jest.fn(),
      compare: jest.fn(),
      compareDummy: jest.fn().mockResolvedValue(false),
    };
    sessions = {
      create: jest.fn().mockResolvedValue(undefined),
      find: jest.fn(),
      touch: jest.fn(),
      destroy: jest.fn().mockResolvedValue(undefined),
    };

    service = new AuthService(users, passwordHasher, sessions);
  });

  it('calls the dummy comparison for an unknown email', async () => {
    users.findByEmail.mockResolvedValue(null);

    await expect(
      service.login(
        { email: 'missing@example.com', password: 'some-password' },
        {},
        buildResponse(),
      ),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    expect(passwordHasher.compareDummy).toHaveBeenCalledWith('some-password');
    expect(sessions.create).not.toHaveBeenCalled();
  });

  it('returns a generic 401 for a wrong password', async () => {
    users.findByEmail.mockResolvedValue(buildUser());
    passwordHasher.compare.mockResolvedValue(false);

    await expect(
      service.login(
        { email: 'admin@example.com', password: 'wrong-password' },
        {},
        buildResponse(),
      ),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    expect(sessions.create).not.toHaveBeenCalled();
  });

  it('creates a session and sets a cookie on success', async () => {
    users.findByEmail.mockResolvedValue(buildUser());
    passwordHasher.compare.mockResolvedValue(true);
    const response = buildResponse();

    const result = await service.login(
      { email: 'admin@example.com', password: 'Gdg-Admin-S3ed-2026!' },
      { ip: '127.0.0.1', userAgent: 'jest' },
      response,
    );

    expect(result.user.email).toBe('admin@example.com');
    expect(result.csrfToken).toEqual(expect.any(String));
    expect(sessions.create).toHaveBeenCalledTimes(1);

    const [token, session, ttl] = sessions.create.mock.calls[0];
    expect(typeof token).toBe('string');
    expect(token.length).toBeGreaterThan(20);
    expect(session.userId).toBe('user-1');
    expect(session.csrfToken).toBe(result.csrfToken);
    expect(ttl).toBeGreaterThan(0);

    expect(response.cookie).toHaveBeenCalledWith(
      getSessionCookieName(),
      token,
      expect.objectContaining({ httpOnly: true, path: '/' }),
    );
  });

  it('destroys the session and clears the cookie on logout', async () => {
    const response = buildResponse();
    const auth = buildAuth();

    await service.logout(auth, response);

    expect(sessions.destroy).toHaveBeenCalledWith('session-token');
    expect(response.clearCookie).toHaveBeenCalledWith(
      getSessionCookieName(),
      expect.objectContaining({ path: '/' }),
    );
  });

  it('destroys the session when the user no longer exists', async () => {
    users.findById.mockResolvedValue(null);

    await expect(service.me(buildAuth())).rejects.toBeInstanceOf(
      UnauthorizedException,
    );

    expect(sessions.destroy).toHaveBeenCalledWith('session-token');
  });

  it('returns the public user and session CSRF token', async () => {
    users.findById.mockResolvedValue(buildUser());

    const result = await service.me(buildAuth());

    expect(result.user.email).toBe('admin@example.com');
    expect(result.csrfToken).toBe('csrf-token');
  });
});
