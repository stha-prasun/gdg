import type {
  DisasterStatus,
  DisasterType,
  UrgencyLevel,
} from '../../../prisma/generated/client';
import type { UrgencyResult, VerificationResult } from '../agents/types';
import type { Country } from '../constants/disaster.constants';
import { DisasterEntity } from './disaster.entity';

function buildEntity(overrides: Partial<DisasterEntity> = {}): DisasterEntity {
  const entity = new DisasterEntity(
    'd1',
    'Flood in Kathmandu',
    'flood' as DisasterType,
    'Nepal' as Country,
    'Kathmandu',
    new Date('2026-12-01T12:00:00.000Z'),
    'Summary',
    [
      {
        url: 'https://example.com',
        domain: 'example.com',
        title: 'Report',
        snippet: 'Snippet',
        published: null,
      },
    ],
    { verified: true, confidence: 0.9 } as VerificationResult,
    {
      level: 'high',
      model_level: 'high',
      model_score: 0.9,
      all_scores: { high: 0.9 },
      overridden: false,
      override_reasons: [],
    } as UrgencyResult,
    'HIGH' as UrgencyLevel,
    'PENDING_REVIEW' as DisasterStatus,
    'fingerprint',
    null,
    null,
    new Date('2026-12-01T00:00:00.000Z'),
    new Date('2026-12-01T00:00:00.000Z'),
  );

  return Object.assign(entity, overrides);
}

describe('DisasterEntity', () => {
  it('exposes a public view with a date-only event date', () => {
    const decidedAt = new Date('2026-12-02T03:04:05.000Z');
    const publicView = buildEntity({ decidedAt }).toPublic();

    expect(publicView).toMatchObject({
      id: 'd1',
      eventDate: '2026-12-01',
      sentAt: decidedAt,
    });
    expect(publicView).not.toHaveProperty('verification');
    expect(publicView).not.toHaveProperty('status');
  });

  it('exposes an admin view with verification and status fields', () => {
    const adminView = buildEntity().toAdmin();

    expect(adminView).toMatchObject({
      id: 'd1',
      eventDate: '2026-12-01',
      urgencyLevel: 'HIGH',
      status: 'PENDING_REVIEW',
      fingerprint: 'fingerprint',
      decidedByUserId: null,
    });
    expect(adminView.verification).toEqual({ verified: true, confidence: 0.9 });
  });

  it('returns null dates when the event date is unknown', () => {
    const entity = buildEntity({ eventDate: null });

    expect(entity.toPublic().eventDate).toBeNull();
    expect(entity.toAdmin().eventDate).toBeNull();
  });
});
