import { BullModule } from '@nestjs/bullmq';
import { Global, Module } from '@nestjs/common';

function parseRedisConnection() {
  const rawUrl = process.env.REDIS_URL;

  if (!rawUrl) {
    throw new Error('REDIS_URL environment variable is not set');
  }

  const url = new URL(rawUrl);

  return {
    host: url.hostname,
    port: Number(url.port || 6379),
    username: url.username || undefined,
    password: url.password || undefined,
    db: url.pathname ? Number(url.pathname.slice(1) || 0) : 0,
    maxRetriesPerRequest: null,
  };
}

@Global()
@Module({
  imports: [
    BullModule.forRootAsync({
      useFactory: () => ({
        connection: parseRedisConnection(),
      }),
    }),
  ],
})
export class QueueModule {}
