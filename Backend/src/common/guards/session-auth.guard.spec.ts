import {
  type ExecutionContext,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request } from 'express';
import { getSessionCookieName } from '../session/session.constants';
import type { AuthContext, SessionEntity } from '../session/session.entity';
import type { SessionRepository } from '../session/session-repository.interface';
import { SessionAuthGuard } from './session-auth.guard';

function buildContext(request: Partial<Request>): ExecutionContext {
  return {
    switchToHttp: () => ({
      getRequest: () => request,
    }),
  } as unknown as ExecutionContext;
}

function buildSession(overrides: Partial<SessionEntity> = {}): SessionEntity {
  return {
    userId: 'user-1',
    csrfToken: 'csrf-token',
    createdAt: new Date().toISOString(),
    lastSeenAt: new Date().toISOString(),
    absoluteExpiresAt: new Date(Date.now() + 60_000).toISOString(),
    ...overrides,
  } as SessionEntity;
}

function buildGuard() {
  const sessions: jest.Mocked<SessionRepository> = {
    create: jest.fn(),
    find: jest.fn(),
    touch: jest.fn().mockResolvedValue(undefined),
    destroy: jest.fn().mockResolvedValue(undefined),
  };

  return { guard: new SessionAuthGuard(sessions), sessions };
}

describe('SessionAuthGuard', () => {
  it('rejects requests without a session cookie', async () => {
    const { guard, sessions } = buildGuard();

    await expect(
      guard.canActivate(buildContext({ cookies: {} })),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    expect(sessions.find).not.toHaveBeenCalled();
  });

  it('rejects requests with an unknown session', async () => {
    const { guard, sessions } = buildGuard();
    sessions.find.mockResolvedValue(null);

    await expect(
      guard.canActivate(
        buildContext({
          cookies: { [getSessionCookieName()]: 'token' },
        }),
      ),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('rejects and deletes a session past its absolute expiry', async () => {
    const { guard, sessions } = buildGuard();
    sessions.find.mockResolvedValue(
      buildSession({
        absoluteExpiresAt: new Date(Date.now() - 1000).toISOString(),
      }),
    );

    await expect(
      guard.canActivate(
        buildContext({
          cookies: { [getSessionCookieName()]: 'token' },
        }),
      ),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    expect(sessions.destroy).toHaveBeenCalledWith('token');
    expect(sessions.touch).not.toHaveBeenCalled();
  });

  it('attaches the session and refreshes the idle TTL', async () => {
    const { guard, sessions } = buildGuard();
    sessions.find.mockResolvedValue(buildSession());
    const request = {
      cookies: { [getSessionCookieName()]: 'token' },
    } as Partial<Request> & { auth?: AuthContext };

    await expect(guard.canActivate(buildContext(request))).resolves.toBe(true);

    expect(sessions.touch).toHaveBeenCalledWith('token', expect.any(Number));
    expect(request.auth?.sessionToken).toBe('token');
    expect(request.auth?.session.userId).toBe('user-1');
  });

  it('caps the refreshed TTL at the remaining absolute lifetime', async () => {
    const { guard, sessions } = buildGuard();
    sessions.find.mockResolvedValue(
      buildSession({
        absoluteExpiresAt: new Date(Date.now() + 100_000).toISOString(),
      }),
    );

    await guard.canActivate(
      buildContext({
        cookies: { [getSessionCookieName()]: 'token' },
      }),
    );

    const ttl = sessions.touch.mock.calls[0][1];
    expect(ttl).toBeGreaterThan(0);
    expect(ttl).toBeLessThanOrEqual(100);
  });

  it('fails closed when the session store is unavailable', async () => {
    const { guard, sessions } = buildGuard();
    sessions.find.mockRejectedValue(new Error('redis down'));

    await expect(
      guard.canActivate(
        buildContext({
          cookies: { [getSessionCookieName()]: 'token' },
        }),
      ),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
  });
});
