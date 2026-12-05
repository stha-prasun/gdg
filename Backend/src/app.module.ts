import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ThrottlerModule } from '@nestjs/throttler';
import { CommonModule, RedisThrottlerStorage } from './common';
import { AuthModule } from './module/auth/api/auth.module';
import { PrismaModule } from './module/prisma/prisma.module';
import { QueueModule } from './module/queue/queue.module';
import { RedisModule } from './module/redis/redis.module';

const DEFAULT_LOGIN_RATE_LIMIT = 10;
const DEFAULT_LOGIN_RATE_TTL_SECONDS = 60;

function readRateLimit(name: string, fallback: number): number {
  const parsed = Number(process.env[name]);

  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    PrismaModule,
    RedisModule,
    CommonModule,
    QueueModule,
    ThrottlerModule.forRootAsync({
      imports: [CommonModule],
      inject: [RedisThrottlerStorage],
      useFactory: (storage: RedisThrottlerStorage) => ({
        throttlers: [
          {
            name: 'login',
            limit: readRateLimit('LOGIN_RATE_LIMIT', DEFAULT_LOGIN_RATE_LIMIT),
            ttl:
              readRateLimit(
                'LOGIN_RATE_TTL_SECONDS',
                DEFAULT_LOGIN_RATE_TTL_SECONDS,
              ) * 1000,
          },
        ],
        storage,
      }),
    }),
    AuthModule,
  ],
  controllers: [],
  providers: [],
})
export class AppModule {}
