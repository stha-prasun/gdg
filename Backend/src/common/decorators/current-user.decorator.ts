import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import type { AuthContext } from '../session/session.entity';

export const CurrentUser = createParamDecorator(
  (property: keyof AuthContext | undefined, context: ExecutionContext) => {
    const request = context
      .switchToHttp()
      .getRequest<Request & { auth?: AuthContext }>();
    const auth = request.auth;

    if (!auth) {
      return undefined;
    }

    return property ? auth[property] : auth;
  },
);
