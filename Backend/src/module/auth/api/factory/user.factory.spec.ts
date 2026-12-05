import { BadRequestException } from '@nestjs/common';
import type { PasswordHasher } from '../../../../common';
import { UserRole } from '../../../prisma/generated/client';
import { UserFactory } from './user.factory';

function buildHasher(): jest.Mocked<PasswordHasher> {
  return {
    hash: jest.fn().mockResolvedValue('hashed-password'),
    compare: jest.fn().mockResolvedValue(true),
    compareDummy: jest.fn().mockResolvedValue(false),
  };
}

describe('UserFactory', () => {
  const validPassword = 'Gdg-Admin-S3ed-2026!';

  it('enforces the 12-character minimum', async () => {
    const factory = new UserFactory(buildHasher());

    await expect(
      factory.create({
        email: 'admin@example.com',
        password: 'short',
        role: UserRole.ADMIN,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('enforces the 72-byte maximum', async () => {
    const factory = new UserFactory(buildHasher());

    await expect(
      factory.create({
        email: 'admin@example.com',
        password: 'a'.repeat(73),
        role: UserRole.ADMIN,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('requires an explicit role', async () => {
    const factory = new UserFactory(buildHasher());

    await expect(
      factory.create({
        email: 'admin@example.com',
        password: validPassword,
      } as never),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('normalizes the email and hashes the password', async () => {
    const hasher = buildHasher();
    const factory = new UserFactory(hasher);

    const user = await factory.create({
      email: '  ADMIN@Example.COM ',
      password: validPassword,
      role: UserRole.ADMIN,
    });

    expect(user.email).toBe('admin@example.com');
    expect(user.passwordHash).toBe('hashed-password');
    expect(user.role).toBe(UserRole.ADMIN);
    expect(hasher.hash).toHaveBeenCalledWith(validPassword);
  });
});
