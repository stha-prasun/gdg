import {
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import Redis from 'ioredis';

@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  private readonly client: Redis;

  constructor() {
    const url = process.env.REDIS_URL;

    if (!url) {
      throw new Error('REDIS_URL environment variable is not set');
    }

    this.client = new Redis(url, {
      lazyConnect: true,
      maxRetriesPerRequest: 3,
    });
  }

  async onModuleInit(): Promise<void> {
    await this.client.connect();
    this.logger.log('Connected to Redis');
  }

  async onModuleDestroy(): Promise<void> {
    await this.client.quit();
  }

  get(key: string): Promise<string | null> {
    return this.client.get(key);
  }

  set(key: string, value: string, ttlSeconds?: number): Promise<string | null> {
    if (ttlSeconds === undefined) {
      return this.client.set(key, value);
    }

    return this.client.set(key, value, 'EX', ttlSeconds);
  }

  del(key: string): Promise<number> {
    return this.client.del(key);
  }

  expire(key: string, ttlSeconds: number): Promise<number> {
    return this.client.expire(key, ttlSeconds);
  }

  incr(key: string): Promise<number> {
    return this.client.incr(key);
  }

  pexpire(key: string, ttlMilliseconds: number): Promise<number> {
    return this.client.pexpire(key, ttlMilliseconds);
  }

  pttl(key: string): Promise<number> {
    return this.client.pttl(key);
  }

  exists(key: string): Promise<number> {
    return this.client.exists(key);
  }

  async setBits(
    key: string,
    offsets: number[],
    ttlSeconds: number,
  ): Promise<void> {
    const pipeline = this.client.pipeline();

    for (const offset of offsets) {
      pipeline.setbit(key, offset, 1);
    }

    pipeline.expire(key, ttlSeconds);
    await pipeline.exec();
  }

  async getBits(key: string, offsets: number[]): Promise<number[]> {
    const pipeline = this.client.pipeline();

    for (const offset of offsets) {
      pipeline.getbit(key, offset);
    }

    const results = await pipeline.exec();

    return (results ?? []).map(([error, value]) => {
      if (error) {
        throw error;
      }

      return Number(value);
    });
  }

  ping(): Promise<string> {
    return this.client.ping();
  }
}
