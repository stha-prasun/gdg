import { timingSafeEqual } from 'node:crypto';
import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request } from 'express';
import { CSRF_HEADER_NAME } from '../session/session.constants';
import type { AuthContext } from '../session/session.entity';

function safeCompare(left: string, right: string): boolean {
  const leftBuffer = Buffer.from(left, 'utf8');
  const rightBuffer = Buffer.from(right, 'utf8');

  if (leftBuffer.length !== rightBuffer.length) {
    return false;
  }

  return timingSafeEqual(leftBuffer, rightBuffer);
}

@Injectable()
export class CsrfGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context
      .switchToHttp()
      .getRequest<Request & { auth?: AuthContext }>();
    const auth = request.auth;

    if (!auth?.session) {
      throw new UnauthorizedException();
    }

    const provided = request.headers[CSRF_HEADER_NAME];

    if (typeof provided !== 'string' || !provided) {
      throw new ForbiddenException('Missing CSRF token');
    }

    if (!safeCompare(provided, auth.session.csrfToken)) {
      throw new ForbiddenException('Invalid CSRF token');
    }

    return true;
  }
}
