import { Inject, Injectable } from '@nestjs/common';
import type {
  Disaster,
  DisasterAlertEmail,
  DisasterCountry,
  DisasterStatus,
} from '../../../prisma/generated/client';
import { PrismaService } from '../../../prisma/prisma.service';
import type {
  Source,
  UrgencyResult,
  VerificationResult,
} from '../agents/types';
import type { Country } from '../constants/disaster.constants';
import { DisasterEntity } from '../entities/disaster.entity';
import type {
  DisasterDispatch,
  DisasterListOptions,
  DisasterRepository,
} from '../interface/disaster-repository.interface';

const COUNTRY_TO_DB: Record<Country, DisasterCountry> = {
  Nepal: 'NEPAL',
  India: 'INDIA',
  China: 'CHINA',
};

const DB_TO_COUNTRY: Record<DisasterCountry, Country> = {
  NEPAL: 'Nepal',
  INDIA: 'India',
  CHINA: 'China',
};

@Injectable()
export class PrismaDisasterRepository implements DisasterRepository {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async findApproved(
    country: Country | undefined,
    limit: number,
  ): Promise<DisasterEntity[]> {
    const rows = await this.prisma.disaster.findMany({
      where: {
        status: 'APPROVED',
        ...(country ? { country: COUNTRY_TO_DB[country] } : {}),
      },
      orderBy: { decidedAt: 'desc' },
      take: limit,
    });

    return rows.map((row) => this.toEntity(row));
  }

  async findMany(options: DisasterListOptions): Promise<DisasterEntity[]> {
    const rows = await this.prisma.disaster.findMany({
      where: {
        ...(options.status ? { status: options.status } : {}),
        ...(options.country ? { country: COUNTRY_TO_DB[options.country] } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: options.limit,
    });

    return rows.map((row) => this.toEntity(row));
  }

  async findById(id: string): Promise<DisasterEntity | null> {
    const row = await this.prisma.disaster.findUnique({ where: { id } });

    return row ? this.toEntity(row) : null;
  }

  async transition(
    id: string,
    from: DisasterStatus[],
    to: DisasterStatus,
    decidedAt: Date | null,
    decidedByUserId: string | null,
  ): Promise<boolean> {
    const result = await this.prisma.disaster.updateMany({
      where: { id, status: { in: from } },
      data: { status: to, decidedAt, decidedByUserId },
    });

    return result.count === 1;
  }

  async findDispatches(id: string): Promise<DisasterDispatch[]> {
    const rows = await this.prisma.disasterAlertEmail.findMany({
      where: { disasterId: id },
      orderBy: { createdAt: 'asc' },
    });

    return rows.map((row) => this.toDispatch(row));
  }

  private toEntity(row: Disaster): DisasterEntity {
    return new DisasterEntity(
      row.id,
      row.title,
      row.type,
      DB_TO_COUNTRY[row.country],
      row.location,
      row.eventDate,
      row.summary,
      row.sources as unknown as Source[],
      row.verification as unknown as VerificationResult,
      row.urgency as unknown as UrgencyResult,
      row.urgencyLevel,
      row.status,
      row.fingerprint,
      row.decidedAt,
      row.decidedByUserId,
      row.createdAt,
      row.updatedAt,
    );
  }

  private toDispatch(row: DisasterAlertEmail): DisasterDispatch {
    return {
      id: row.id,
      recipientEmail: row.recipientEmail,
      kind: row.kind,
      status: row.status,
      attempts: row.attempts,
      messageId: row.messageId,
      lastError: row.lastError,
      sentAt: row.sentAt,
      createdAt: row.createdAt,
    };
  }
}
