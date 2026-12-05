import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsNotEmpty, IsString } from 'class-validator';
import {
  MaxByteLength,
  NormalizeEmail,
  PASSWORD_MAX_BYTES,
} from '../../../../common';

export class LoginDto {
  @ApiProperty({ example: 'admin@example.com' })
  @NormalizeEmail()
  @IsEmail()
  email: string;

  @ApiProperty({ example: 'Gdg-Admin-S3ed-2026!' })
  @IsString()
  @IsNotEmpty()
  @MaxByteLength(PASSWORD_MAX_BYTES)
  password: string;
}
