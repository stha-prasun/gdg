import type {
  DisasterStatus,
  DisasterType,
  UrgencyLevel,
} from '../../../prisma/generated/client';
import type {
  Source,
  UrgencyResult,
  VerificationResult,
} from '../agents/types';
import type { Country } from '../constants/disaster.constants';

function dateOnly(date: Date | null): string | null {
  return date ? date.toISOString().slice(0, 10) : null;
}

export class DisasterEntity {
  constructor(
    public readonly id: string,
    public readonly title: string,
    public readonly type: DisasterType,
    public readonly country: Country,
    public readonly location: string,
    public readonly eventDate: Date | null,
    public readonly summary: string,
    public readonly sources: Source[],
    public readonly verification: VerificationResult,
    public readonly urgency: UrgencyResult,
    public readonly urgencyLevel: UrgencyLevel,
    public readonly status: DisasterStatus,
    public readonly fingerprint: string,
    public readonly decidedAt: Date | null,
    public readonly decidedByUserId: string | null,
    public readonly createdAt: Date,
    public readonly updatedAt: Date,
  ) {}

  toPublic() {
    return {
      id: this.id,
      title: this.title,
      type: this.type,
      country: this.country,
      location: this.location,
      eventDate: dateOnly(this.eventDate),
      summary: this.summary,
      sources: this.sources,
      urgency: this.urgency,
      sentAt: this.decidedAt,
    };
  }

  toAdmin() {
    return {
      id: this.id,
      title: this.title,
      type: this.type,
      country: this.country,
      location: this.location,
      eventDate: dateOnly(this.eventDate),
      summary: this.summary,
      sources: this.sources,
      verification: this.verification,
      urgency: this.urgency,
      urgencyLevel: this.urgencyLevel,
      status: this.status,
      fingerprint: this.fingerprint,
      decidedAt: this.decidedAt,
      decidedByUserId: this.decidedByUserId,
      createdAt: this.createdAt,
      updatedAt: this.updatedAt,
    };
  }
}
