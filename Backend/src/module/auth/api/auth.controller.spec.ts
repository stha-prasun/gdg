import type { Request, Response } from 'express';
import type { AuthContext } from '../../../common';
import { AuthController } from './auth.controller';
import type { AuthService } from './auth.service';

describe('AuthController', () => {
  let controller: AuthController;
  let authService: jest.Mocked<AuthService>;

  beforeEach(() => {
    authService = {
      login: jest.fn().mockResolvedValue({}),
      logout: jest.fn().mockResolvedValue(undefined),
      me: jest.fn().mockResolvedValue({}),
    } as unknown as jest.Mocked<AuthService>;

    controller = new AuthController(authService);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('delegates login to the service with request context', async () => {
    const request = {
      ip: '127.0.0.1',
      headers: { 'user-agent': 'jest' },
    } as unknown as Request;
    const response = {} as Response;
    const dto = { email: 'admin@example.com', password: 'some-password' };

    await controller.login(dto, request, response);

    expect(authService.login).toHaveBeenCalledWith(
      dto,
      { ip: '127.0.0.1', userAgent: 'jest' },
      response,
    );
  });

  it('delegates me to the service with the auth context', async () => {
    const auth = { sessionToken: 'token' } as AuthContext;

    await controller.me(auth);

    expect(authService.me).toHaveBeenCalledWith(auth);
  });

  it('delegates logout to the service with the auth context', async () => {
    const auth = { sessionToken: 'token' } as AuthContext;
    const response = {} as Response;

    await controller.logout(auth, response);

    expect(authService.logout).toHaveBeenCalledWith(auth, response);
  });
});
