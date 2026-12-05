import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { LoginDto } from './login.dto';

function buildDto(payload: Record<string, unknown>): LoginDto {
  return plainToInstance(LoginDto, payload);
}

describe('LoginDto', () => {
  it('does not enforce the 12-character minimum on login', async () => {
    const errors = await validate(
      buildDto({ email: 'admin@example.com', password: 'short' }),
    );

    expect(errors).toHaveLength(0);
  });

  it('rejects an empty password', async () => {
    const errors = await validate(
      buildDto({ email: 'admin@example.com', password: '' }),
    );

    expect(errors.some((error) => error.property === 'password')).toBe(true);
  });

  it('rejects a password over 72 bytes', async () => {
    const errors = await validate(
      buildDto({ email: 'admin@example.com', password: 'a'.repeat(73) }),
    );

    expect(errors.some((error) => error.property === 'password')).toBe(true);
  });

  it('rejects an invalid email', async () => {
    const errors = await validate(
      buildDto({ email: 'not-an-email', password: 'some-password' }),
    );

    expect(errors.some((error) => error.property === 'email')).toBe(true);
  });

  it('normalizes the email to lowercase and trims whitespace', () => {
    const dto = buildDto({
      email: '  ADMIN@Example.COM ',
      password: 'some-password',
    });

    expect(dto.email).toBe('admin@example.com');
  });
});
