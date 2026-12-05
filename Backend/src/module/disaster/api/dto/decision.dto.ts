import { ApiProperty } from '@nestjs/swagger';
import { IsIn } from 'class-validator';

export const DECISIONS = ['APPROVE', 'HOLD', 'RESTORE'] as const;

export type DecisionValue = (typeof DECISIONS)[number];

export class DecisionDto {
  @ApiProperty({ enum: DECISIONS, example: 'APPROVE' })
  @IsIn(DECISIONS)
  decision!: DecisionValue;
}
