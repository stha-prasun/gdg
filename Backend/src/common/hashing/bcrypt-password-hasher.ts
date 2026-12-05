import { Injectable, type OnModuleInit } from '@nestjs/common';
import bcrypt from 'bcrypt';
import type { PasswordHasher } from './password-hasher.interface';

const DEFAULT_BCRYPT_ROUNDS = 12;
const DUMMY_PASSWORD = 'dummy-password-used-for-timing-only';

@Injectable()
export class BcryptPasswordHasher implements PasswordHasher, OnModuleInit {
  private readonly rounds: number;
  private dummyHash = '';

  constructor() {
    const configuredRounds = Number(process.env.BCRYPT_ROUNDS);
    this.rounds =
      Number.isInteger(configuredRounds) && configuredRounds > 0
        ? configuredRounds
        : DEFAULT_BCRYPT_ROUNDS;
  }

  async onModuleInit(): Promise<void> {
    this.dummyHash = await bcrypt.hash(DUMMY_PASSWORD, this.rounds);
  }

  hash(plainPassword: string): Promise<string> {
    return bcrypt.hash(plainPassword, this.rounds);
  }

  compare(plainPassword: string, passwordHash: string): Promise<boolean> {
    return bcrypt.compare(plainPassword, passwordHash);
  }

  async compareDummy(plainPassword: string): Promise<boolean> {
    if (this.dummyHash) {
      await bcrypt.compare(plainPassword, this.dummyHash);
    }

    return false;
  }
}
