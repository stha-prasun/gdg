import type { RedisService } from '../../module/redis/redis.service';
import { BloomFilterService } from './bloom-filter.service';

function buildService() {
  const redis = {
    getBits: jest.fn(),
    setBits: jest.fn(),
  };
  const service = new BloomFilterService(redis as unknown as RedisService);

  return { service, redis };
}

describe('BloomFilterService', () => {
  it('reports a value as present when all bits are set', async () => {
    const { service, redis } = buildService();
    redis.getBits.mockResolvedValue([1, 1, 1, 1, 1, 1, 1]);

    await expect(
      service.mightContain('mail:test', 'citizen@example.com'),
    ).resolves.toBe(true);
    expect(redis.getBits).toHaveBeenCalledWith(
      'bloom:mail:test',
      expect.arrayContaining([expect.any(Number)]),
    );
    expect(redis.getBits.mock.calls[0][1]).toHaveLength(7);
  });

  it('reports a value as absent when any bit is clear', async () => {
    const { service, redis } = buildService();
    redis.getBits.mockResolvedValue([1, 1, 0, 1, 1, 1, 1]);

    await expect(
      service.mightContain('mail:test', 'citizen@example.com'),
    ).resolves.toBe(false);
  });

  it('fails open when Redis cannot be read', async () => {
    const { service, redis } = buildService();
    redis.getBits.mockRejectedValue(new Error('redis down'));

    await expect(
      service.mightContain('mail:test', 'citizen@example.com'),
    ).resolves.toBe(false);
  });

  it('sets the expected bits and TTL when adding a value', async () => {
    const { service, redis } = buildService();
    redis.setBits.mockResolvedValue(undefined);

    await service.add('mail:test', 'citizen@example.com');

    expect(redis.setBits).toHaveBeenCalledWith(
      'bloom:mail:test',
      expect.arrayContaining([expect.any(Number)]),
      2592000,
    );
    expect(redis.setBits.mock.calls[0][1]).toHaveLength(7);
  });

  it('swallows Redis write failures', async () => {
    const { service, redis } = buildService();
    redis.setBits.mockRejectedValue(new Error('redis down'));

    await expect(
      service.add('mail:test', 'citizen@example.com'),
    ).resolves.toBeUndefined();
  });
});
