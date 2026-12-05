import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import bcrypt from 'bcrypt';
import {
  PASSWORD_MAX_BYTES,
  PASSWORD_MIN_LENGTH,
} from '../src/common/hashing/password-policy';
import { PrismaClient, UserRole } from '../src/module/prisma/generated/client';

const DEFAULT_BCRYPT_ROUNDS = 12;

function resolveBcryptRounds(): number {
  const rounds = Number(process.env.BCRYPT_ROUNDS);

  return Number.isInteger(rounds) && rounds > 0
    ? rounds
    : DEFAULT_BCRYPT_ROUNDS;
}

function getRequiredEnv(name: string): string {
  const value = process.env[name]?.trim();

  if (!value) {
    throw new Error(`${name} environment variable is not set`);
  }

  return value;
}

async function main(): Promise<void> {
  const connectionString = getRequiredEnv('DATABASE_URL');
  const email = getRequiredEnv('SEED_ADMIN_EMAIL').toLowerCase();
  const password = getRequiredEnv('SEED_ADMIN_PASSWORD');

  if (password.length < PASSWORD_MIN_LENGTH) {
    throw new Error(
      `SEED_ADMIN_PASSWORD must be at least ${PASSWORD_MIN_LENGTH} characters long`,
    );
  }

  if (Buffer.byteLength(password, 'utf8') > PASSWORD_MAX_BYTES) {
    throw new Error(
      `SEED_ADMIN_PASSWORD must be at most ${PASSWORD_MAX_BYTES} bytes long`,
    );
  }

  const passwordHash = await bcrypt.hash(password, resolveBcryptRounds());
  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString }),
  });

  try {
    const user = await prisma.user.upsert({
      where: { email },
      update: { passwordHash, role: UserRole.ADMIN },
      create: { email, passwordHash, role: UserRole.ADMIN },
    });

    console.log(`Seeded admin user: ${user.email} (${user.role})`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(
    'Seed failed:',
    error instanceof Error ? error.message : String(error),
  );
  process.exitCode = 1;
});
