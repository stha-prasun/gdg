import { Module } from '@nestjs/common';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { USER_REPOSITORY } from './constants/auth.constants';
import { UserFactory } from './factory/user.factory';
import { PrismaUserRepository } from './repository/prisma-user.repository';

@Module({
  controllers: [AuthController],
  providers: [
    AuthService,
    UserFactory,
    {
      provide: USER_REPOSITORY,
      useClass: PrismaUserRepository,
    },
  ],
  exports: [UserFactory],
})
export class AuthModule {}
