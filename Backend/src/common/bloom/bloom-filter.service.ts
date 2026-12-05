import { createHash } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { RedisService } from '../../module/redis/redis.service';

const DEFAULT_BIT_SIZE = 1 << 22;
const DEFAULT_HASH_COUNT = 7;
const DEFAULT_TTL_SECONDS = 60 * 60 * 24 * 30;

function readPositiveInt(name: string, fallback: number): number {
  const parsed = Number(process.env[name]);

  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

@Injectable()
export class BloomFilterService {
  private readonly logger = new Logger(BloomFilterService.name);
  private readonly bitSize = readPositiveInt(
    'BLOOM_FILTER_BITS',
    DEFAULT_BIT_SIZE,
  );
  private readonly hashCount = readPositiveInt(
    'BLOOM_FILTER_HASHES',
    DEFAULT_HASH_COUNT,
  );
  private readonly ttlSeconds = readPositiveInt(
    'BLOOM_FILTER_TTL_SECONDS',
    DEFAULT_TTL_SECONDS,
  );

  constructor(@Inject(RedisService) private readonly redis: RedisService) {}

  async mightContain(namespace: string, value: string): Promise<boolean> {
    try {
      const bits = await this.redis.getBits(
        this.key(namespace),
        this.offsets(value),
      );

      return bits.length > 0 && bits.every((bit) => bit === 1);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);

      this.logger.debug(
        `Bloom filter read failed for ${namespace}: ${message}`,
      );

      return false;
    }
  }

  async add(namespace: string, value: string): Promise<void> {
    try {
      await this.redis.setBits(
        this.key(namespace),
        this.offsets(value),
        this.ttlSeconds,
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);

      this.logger.debug(
        `Bloom filter write failed for ${namespace}: ${message}`,
      );
    }
  }

  private key(namespace: string): string {
    return `bloom:${namespace}`;
  }

  private offsets(value: string): number[] {
    const digest = createHash('sha256').update(value).digest();
    const first = digest.readUInt32BE(0);
    const second = digest.readUInt32BE(4);

    return Array.from(
      { length: this.hashCount },
      (_, index) => (first + index * second) % this.bitSize,
    );
  }
}
