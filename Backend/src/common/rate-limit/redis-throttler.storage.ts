import { Inject, Injectable } from '@nestjs/common';
import type { ThrottlerStorage } from '@nestjs/throttler';
import { RedisService } from '../../module/redis/redis.service';

@Injectable()
export class RedisThrottlerStorage implements ThrottlerStorage {
  constructor(@Inject(RedisService) private readonly redis: RedisService) {}

  private hitsKey(throttlerName: string, key: string): string {
    return `throttle:hits:${throttlerName}:${key}`;
  }

  private blockKey(throttlerName: string, key: string): string {
    return `throttle:block:${throttlerName}:${key}`;
  }

  async increment(
    key: string,
    ttl: number,
    limit: number,
    blockDuration: number,
    throttlerName: string,
  ): Promise<{
    totalHits: number;
    timeToExpire: number;
    isBlocked: boolean;
    timeToBlockExpire: number;
  }> {
    const hitsKey = this.hitsKey(throttlerName, key);
    const blockKey = this.blockKey(throttlerName, key);

    const blockTtlMs = await this.redis.pttl(blockKey);

    if (blockTtlMs > 0) {
      const hitsTtlMs = await this.redis.pttl(hitsKey);

      return {
        totalHits: limit + 1,
        timeToExpire:
          hitsTtlMs > 0 ? Math.ceil(hitsTtlMs / 1000) : Math.ceil(ttl / 1000),
        isBlocked: true,
        timeToBlockExpire: Math.ceil(blockTtlMs / 1000),
      };
    }

    const totalHits = await this.redis.incr(hitsKey);

    if (totalHits === 1) {
      await this.redis.pexpire(hitsKey, ttl);
    }

    const hitsTtlMs = await this.redis.pttl(hitsKey);
    const timeToExpire =
      hitsTtlMs > 0 ? Math.ceil(hitsTtlMs / 1000) : Math.ceil(ttl / 1000);

    if (totalHits > limit && blockDuration > 0) {
      await this.redis.set(blockKey, '1');
      await this.redis.pexpire(blockKey, blockDuration);

      return {
        totalHits,
        timeToExpire,
        isBlocked: true,
        timeToBlockExpire: Math.ceil(blockDuration / 1000),
      };
    }

    return {
      totalHits,
      timeToExpire,
      isBlocked: false,
      timeToBlockExpire: 0,
    };
  }
}
