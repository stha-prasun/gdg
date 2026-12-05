import {
  type ExecutionContext,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import type { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import type { AuthContext } from '../../../../common';
import { ROLES_KEY } from '../decorators/roles.decorator';
import type { UserEntity } from '../entities/user.entity';
import type { UserRepository } from '../interface/user-repository.interface';
import { RolesGuard } from './roles.guard';

const handler = () => undefined;
const controller = class TestController {};

function buildContext(auth?: AuthContext): ExecutionContext {
  const request = { auth } as Partial<Request> & { auth?: AuthContext };

  return {
    getHandler: () => handler,
    getClass: () => controller,
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext;
}

function buildGuard() {
  const reflector = { getAllAndOverride: jest.fn() };
  const users = {
    findById: jest.fn(),
    findByEmail: jest.fn(),
    create: jest.fn(),
  };
  const guard = new RolesGuard(
    reflector as unknown as Reflector,
    users as unknown as UserRepository,
  );

  return { guard, reflector, users };
}

function buildAuth(userId = 'user-1'): AuthContext {
  return {
    sessionToken: 'token',
    session: {
      userId,
      csrfToken: 'csrf',
      createdAt: new Date().toISOString(),
      lastSeenAt: new Date().toISOString(),
      absoluteExpiresAt: new Date(Date.now() + 60_000).toISOString(),
    },
  };
}

function buildUser(role = 'ADMIN'): UserEntity {
  return {
    id: 'user-1',
    email: 'admin@example.com',
    passwordHash: 'hash',
    role: role as UserEntity['role'],
    createdAt: new Date(),
    updatedAt: new Date(),
  } as UserEntity;
}

describe('RolesGuard', () => {
  it('allows requests when no roles are required', async () => {
    const { guard, reflector, users } = buildGuard();
    reflector.getAllAndOverride.mockReturnValue(undefined);

    await expect(guard.canActivate(buildContext())).resolves.toBe(true);

    expect(users.findById).not.toHaveBeenCalled();
    expect(reflector.getAllAndOverride).toHaveBeenCalledWith(ROLES_KEY, [
      handler,
      controller,
    ]);
  });

  it('allows requests when the required role list is empty', async () => {
    const { guard, reflector } = buildGuard();
    reflector.getAllAndOverride.mockReturnValue([]);

    await expect(guard.canActivate(buildContext())).resolves.toBe(true);
  });

  it('rejects unauthenticated requests', async () => {
    const { guard, reflector } = buildGuard();
    reflector.getAllAndOverride.mockReturnValue(['ADMIN']);

    await expect(guard.canActivate(buildContext())).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('rejects sessions whose user no longer exists', async () => {
    const { guard, reflector, users } = buildGuard();
    reflector.getAllAndOverride.mockReturnValue(['ADMIN']);
    users.findById.mockResolvedValue(null);

    await expect(
      guard.canActivate(buildContext(buildAuth())),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    expect(users.findById).toHaveBeenCalledWith('user-1');
  });

  it('rejects users without a required role', async () => {
    const { guard, reflector, users } = buildGuard();
    reflector.getAllAndOverride.mockReturnValue(['ADMIN']);
    users.findById.mockResolvedValue(buildUser('VIEWER'));

    await expect(
      guard.canActivate(buildContext(buildAuth())),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('allows users with a required role', async () => {
    const { guard, reflector, users } = buildGuard();
    reflector.getAllAndOverride.mockReturnValue(['ADMIN']);
    users.findById.mockResolvedValue(buildUser('ADMIN'));

    await expect(guard.canActivate(buildContext(buildAuth()))).resolves.toBe(
      true,
    );
  });
});
