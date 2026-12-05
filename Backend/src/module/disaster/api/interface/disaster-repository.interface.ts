import type {
  DisasterStatus,
  MailKind,
  MailStatus,
} from '../../../prisma/generated/client';
import type { Country } from '../constants/disaster.constants';
import type { DisasterEntity } from '../entities/disaster.entity';

export interface DisasterListOptions {
  status?: DisasterStatus;
  country?: Country;
  limit: number;
}

export interface DisasterDispatch {
  id: string;
  recipientEmail: string;
  kind: MailKind;
  status: MailStatus;
  attempts: number;
  messageId: string | null;
  lastError: string | null;
  sentAt: Date | null;
  createdAt: Date;
}

export interface DisasterRepository {
  findApproved(
    country: Country | undefined,
    limit: number,
  ): Promise<DisasterEntity[]>;
  findMany(options: DisasterListOptions): Promise<DisasterEntity[]>;
  findById(id: string): Promise<DisasterEntity | null>;
  transition(
    id: string,
    from: DisasterStatus[],
    to: DisasterStatus,
    decidedAt: Date | null,
    decidedByUserId: string | null,
  ): Promise<boolean>;
  findDispatches(id: string): Promise<DisasterDispatch[]>;
}
