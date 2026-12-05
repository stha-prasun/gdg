import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsEnum, IsString, MinLength } from 'class-validator';
import {
  MaxByteLength,
  NormalizeEmail,
  PASSWORD_MAX_BYTES,
  PASSWORD_MIN_LENGTH,
} from '../../../../common';
import { UserRole } from '../../../prisma/generated/client';

export class CreateUserDto {
  @ApiProperty({ example: 'admin@example.com' })
  @NormalizeEmail()
  @IsEmail()
  email: string;

  @ApiProperty({ minLength: PASSWORD_MIN_LENGTH })
  @IsString()
  @MinLength(PASSWORD_MIN_LENGTH)
  @MaxByteLength(PASSWORD_MAX_BYTES)
  password: string;

  @ApiProperty({ enum: UserRole, example: UserRole.ADMIN })
  @IsEnum(UserRole)
  role: UserRole;
}
