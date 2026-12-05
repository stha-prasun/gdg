import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { NormalizeEmail, Trim } from '../../../../common';

export class SubscribeDto {
  @ApiProperty({ example: 'citizen@example.com' })
  @Trim()
  @NormalizeEmail()
  @IsString()
  @IsNotEmpty()
  @IsEmail()
  @MaxLength(320)
  email!: string;
}
