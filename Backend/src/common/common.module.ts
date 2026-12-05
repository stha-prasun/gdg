import { Global, Module } from '@nestjs/common';
import { BloomFilterService } from './bloom/bloom-filter.service';
import { CsrfGuard } from './guards/csrf.guard';
import { SessionAuthGuard } from './guards/session-auth.guard';
import { BcryptPasswordHasher } from './hashing/bcrypt-password-hasher';
import { PASSWORD_HASHER } from './hashing/password-hasher.interface';
import { RedisThrottlerStorage } from './rate-limit/redis-throttler.storage';
import { RedisSessionRepository } from './session/redis-session.repository';
import { SESSION_REPOSITORY } from './session/session.constants';

@Global()
@Module({
  providers: [
    BloomFilterService,
    RedisThrottlerStorage,
    {
      provide: PASSWORD_HASHER,
      useClass: BcryptPasswordHasher,
    },
    {
      provide: SESSION_REPOSITORY,
      useClass: RedisSessionRepository,
    },
    SessionAuthGuard,
    CsrfGuard,
  ],
  exports: [
    BloomFilterService,
    RedisThrottlerStorage,
    PASSWORD_HASHER,
    SESSION_REPOSITORY,
    SessionAuthGuard,
    CsrfGuard,
  ],
})
export class CommonModule {}
