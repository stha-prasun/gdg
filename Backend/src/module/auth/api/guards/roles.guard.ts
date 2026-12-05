import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import type { AuthContext } from '../../../../common';
import type { UserRole } from '../../../prisma/generated/client';
import { USER_REPOSITORY } from '../constants/auth.constants';
import { ROLES_KEY } from '../decorators/roles.decorator';
import type { UserRepository } from '../interface/user-repository.interface';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(USER_REPOSITORY) private readonly users: UserRepository,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const required = this.reflector.getAllAndOverride<UserRole[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (!required || required.length === 0) {
      return true;
    }

    const request = context
      .switchToHttp()
      .getRequest<Request & { auth?: AuthContext }>();
    const auth = request.auth;

    if (!auth?.session) {
      throw new UnauthorizedException();
    }

    const user = await this.users.findById(auth.session.userId);

    if (!user) {
      throw new UnauthorizedException();
    }

    if (!required.includes(user.role)) {
      throw new ForbiddenException('Insufficient role');
    }

    return true;
  }
}
