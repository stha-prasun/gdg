import { Module } from '@nestjs/common';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { USER_REPOSITORY } from './constants/auth.constants';
import { UserFactory } from './factory/user.factory';
import { RolesGuard } from './guards/roles.guard';
import { PrismaUserRepository } from './repository/prisma-user.repository';

@Module({
  controllers: [AuthController],
  providers: [
    AuthService,
    UserFactory,
    RolesGuard,
    {
      provide: USER_REPOSITORY,
      useClass: PrismaUserRepository,
    },
  ],
  exports: [UserFactory, USER_REPOSITORY, RolesGuard],
})
export class AuthModule {}
