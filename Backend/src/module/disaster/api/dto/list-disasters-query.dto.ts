import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsEnum, IsIn, IsInt, IsOptional, Max, Min } from 'class-validator';
import { DisasterStatus } from '../../../prisma/generated/client';

export const COUNTRY_FILTERS = ['all', 'Nepal', 'India', 'China'] as const;

export type CountryFilter = (typeof COUNTRY_FILTERS)[number];

export class ListDisastersQueryDto {
  @ApiPropertyOptional({ enum: COUNTRY_FILTERS, default: 'all' })
  @IsOptional()
  @IsIn(COUNTRY_FILTERS)
  country?: CountryFilter;

  @ApiPropertyOptional({ minimum: 1, maximum: 100, default: 50 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}

export class AdminListDisastersQueryDto {
  @ApiPropertyOptional({ enum: DisasterStatus })
  @IsOptional()
  @IsEnum(DisasterStatus)
  status?: DisasterStatus;

  @ApiPropertyOptional({ enum: COUNTRY_FILTERS, default: 'all' })
  @IsOptional()
  @IsIn(COUNTRY_FILTERS)
  country?: CountryFilter;
}
