import { createHash } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { RedisService } from '../../module/redis/redis.service';
import type { SessionEntity } from './session.entity';
import type { SessionRepository } from './session-repository.interface';

@Injectable()
export class RedisSessionRepository implements SessionRepository {
  constructor(@Inject(RedisService) private readonly redis: RedisService) {}

  private buildKey(token: string): string {
    const tokenHash = createHash('sha256').update(token).digest('hex');

    return `auth:session:${tokenHash}`;
  }

  async create(
    token: string,
    session: SessionEntity,
    ttlSeconds: number,
  ): Promise<void> {
    await this.redis.set(
      this.buildKey(token),
      JSON.stringify(session),
      ttlSeconds,
    );
  }

  async find(token: string): Promise<SessionEntity | null> {
    const raw = await this.redis.get(this.buildKey(token));

    if (!raw) {
      return null;
    }

    try {
      return JSON.parse(raw) as SessionEntity;
    } catch {
      return null;
    }
  }

  async touch(token: string, ttlSeconds: number): Promise<void> {
    const key = this.buildKey(token);
    const raw = await this.redis.get(key);

    if (!raw) {
      return;
    }

    let session: SessionEntity;

    try {
      session = JSON.parse(raw) as SessionEntity;
    } catch {
      return;
    }

    session.lastSeenAt = new Date().toISOString();
    await this.redis.set(key, JSON.stringify(session), ttlSeconds);
  }

  async destroy(token: string): Promise<void> {
    await this.redis.del(this.buildKey(token));
  }
}
