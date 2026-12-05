import { ApiProperty } from '@nestjs/swagger';

export class DisasterSourceResponseDto {
  @ApiProperty()
  url: string;

  @ApiProperty()
  domain: string;

  @ApiProperty()
  title: string;

  @ApiProperty({ required: false, nullable: true })
  snippet?: string | null;

  @ApiProperty({ required: false, nullable: true })
  published?: string | null;
}

export class DisasterUrgencyResponseDto {
  @ApiProperty()
  level: string;

  @ApiProperty()
  model_level: string;

  @ApiProperty()
  model_score: number;

  @ApiProperty({ type: Object })
  all_scores: Record<string, number>;

  @ApiProperty()
  overridden: boolean;

  @ApiProperty({ type: [String] })
  override_reasons: string[];
}

export class DisasterVerificationResponseDto {
  @ApiProperty()
  verified: boolean;

  @ApiProperty({ required: false })
  confidence?: number;

  @ApiProperty({ required: false })
  reasoning?: string;

  @ApiProperty({ required: false, type: Object })
  layer1?: Record<string, unknown>;

  @ApiProperty({ required: false })
  used_extra_search?: boolean;
}

export class DisasterResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  title: string;

  @ApiProperty()
  type: string;

  @ApiProperty()
  country: string;

  @ApiProperty()
  location: string;

  @ApiProperty({ nullable: true, example: '2026-12-05' })
  eventDate: string | null;

  @ApiProperty()
  summary: string;

  @ApiProperty({ type: [DisasterSourceResponseDto] })
  sources: DisasterSourceResponseDto[];

  @ApiProperty({ type: DisasterVerificationResponseDto, required: false })
  verification?: DisasterVerificationResponseDto;

  @ApiProperty({ type: DisasterUrgencyResponseDto })
  urgency: DisasterUrgencyResponseDto;

  @ApiProperty({ required: false })
  urgencyLevel?: string;

  @ApiProperty({ required: false })
  status?: string;

  @ApiProperty({ required: false })
  fingerprint?: string;

  @ApiProperty({
    required: false,
    nullable: true,
    type: String,
    format: 'date-time',
  })
  decidedAt?: Date | null;

  @ApiProperty({ required: false, nullable: true })
  decidedByUserId?: string | null;

  @ApiProperty({ required: false, type: String, format: 'date-time' })
  createdAt?: Date;

  @ApiProperty({ required: false, type: String, format: 'date-time' })
  updatedAt?: Date;

  @ApiProperty({
    required: false,
    nullable: true,
    type: String,
    format: 'date-time',
  })
  sentAt?: Date | null;
}
