import { randomUUID } from 'node:crypto';
import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import {
  assertPasswordPolicy,
  normalizeEmail,
  PASSWORD_HASHER,
  type PasswordHasher,
} from '../../../../common';
import type { UserRole } from '../../../prisma/generated/client';
import { UserEntity } from '../entities/user.entity';

export interface CreateUserInput {
  email: string;
  password: string;
  role: UserRole;
}

@Injectable()
export class UserFactory {
  constructor(
    @Inject(PASSWORD_HASHER)
    private readonly passwordHasher: PasswordHasher,
  ) {}

  async create(input: CreateUserInput): Promise<UserEntity> {
    if (!input.role) {
      throw new BadRequestException('Role is required');
    }

    const email = normalizeEmail(input.email);
    assertPasswordPolicy(input.password);

    const passwordHash = await this.passwordHasher.hash(input.password);
    const now = new Date();

    return new UserEntity(
      randomUUID(),
      email,
      passwordHash,
      input.role,
      now,
      now,
    );
  }
}
