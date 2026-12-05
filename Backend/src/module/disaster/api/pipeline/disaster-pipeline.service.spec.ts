jest.mock('@nestjs/bullmq', () => ({
  InjectQueue: () => () => undefined,
}));

import type { Queue } from 'bullmq';
import type { MailService } from '../../../mail/api/mail.service';
import type { PrismaService } from '../../../prisma/prisma.service';
import { DISASTER_PIPELINE_JOB } from '../../../queue/queue.constants';
import type { ClassifyUrgencyAgent } from '../agents/classify-urgency.agent';
import type { SearchDisasterAgent } from '../agents/search-disaster.agent';
import type {
  CandidateEvent,
  ClassifiedEvent,
  VerifiedEvent,
} from '../agents/types';
import type { VerifyDisasterAgent } from '../agents/verify-disaster.agent';
import type { DisasterEventsService } from '../disaster-events.service';
import type { DisasterRepository } from '../interface/disaster-repository.interface';
import { DisasterPipelineService } from './disaster-pipeline.service';

function buildCandidate(
  overrides: Partial<CandidateEvent> = {},
): CandidateEvent {
  return {
    title: 'Flood in Kathmandu',
    is_natural_disaster: true,
    type: 'flood',
    country: 'Nepal',
    location: 'Kathmandu',
    event_date: '2026-12-05',
    report_type: 'new_event',
    summary: 'Heavy rainfall caused flooding.',
    sources: [
      {
        url: 'https://example.com/report',
        domain: 'example.com',
        title: 'Report',
        snippet: 'Snippet',
        published: '2026-12-05',
      },
    ],
    ...overrides,
  };
}

function buildVerified(overrides: Partial<VerifiedEvent> = {}): VerifiedEvent {
  return {
    ...buildCandidate(),
    verification: {
      verified: true,
      layer1: {
        distinct_domains: 2,
        has_trusted: true,
        event_age_days: 0,
        latest_report_age_hours: 1,
        fresh: true,
      },
      confidence: 0.9,
    },
    ...overrides,
  };
}

function buildClassified(
  overrides: Partial<ClassifiedEvent> = {},
): ClassifiedEvent {
  return {
    ...buildVerified(),
    urgency: {
      level: 'high',
      model_level: 'high',
      model_score: 0.9,
      all_scores: { high: 0.9 },
      overridden: false,
      override_reasons: [],
    },
    ...overrides,
  };
}

function buildService() {
  const search = { search: jest.fn() };
  const verify = { verify: jest.fn() };
  const classify = { classify: jest.fn() };
  const mail = {
    sendAdminAlert: jest.fn(),
    sendCitizenAlert: jest.fn(),
    sendSubscribeConfirm: jest.fn(),
  };
  const prisma = { disaster: { create: jest.fn() } };
  const disasters = { findById: jest.fn() };
  const events = {
    disasterCreated: jest.fn(),
    pipelineCompleted: jest.fn(),
    pipelineFailed: jest.fn(),
  };
  const queue = { add: jest.fn() };
  const service = new DisasterPipelineService(
    search as unknown as SearchDisasterAgent,
    verify as unknown as VerifyDisasterAgent,
    classify as unknown as ClassifyUrgencyAgent,
    mail as unknown as MailService,
    prisma as unknown as PrismaService,
    disasters as unknown as DisasterRepository,
    events as unknown as DisasterEventsService,
    queue as unknown as Queue,
  );

  return {
    service,
    search,
    verify,
    classify,
    mail,
    prisma,
    disasters,
    events,
    queue,
  };
}

describe('DisasterPipelineService', () => {
  const originalCountries = process.env.DISASTER_COUNTRIES;

  beforeEach(() => {
    process.env.DISASTER_COUNTRIES = 'Nepal';
  });

  afterEach(() => {
    if (originalCountries === undefined) {
      delete process.env.DISASTER_COUNTRIES;
    } else {
      process.env.DISASTER_COUNTRIES = originalCountries;
    }
  });

  describe('enqueue', () => {
    it('adds a pipeline job and returns its id', async () => {
      const { service, queue } = buildService();
      queue.add.mockResolvedValue({ id: 'job-1' });

      await expect(service.enqueue()).resolves.toBe('job-1');
      expect(queue.add).toHaveBeenCalledWith(DISASTER_PIPELINE_JOB, {});
    });

    it('returns undefined when the queue does not assign an id', async () => {
      const { service, queue } = buildService();
      queue.add.mockResolvedValue({});

      await expect(service.enqueue()).resolves.toBeUndefined();
    });
  });

  describe('run', () => {
    it('verifies, classifies, persists and notifies for new events', async () => {
      const {
        service,
        search,
        verify,
        classify,
        mail,
        prisma,
        disasters,
        events,
      } = buildService();
      const first = buildCandidate({ title: 'Flood A' });
      const second = buildCandidate({ title: 'Quake B', type: 'earthquake' });
      search.search.mockResolvedValue([first, second]);
      verify.verify.mockImplementation(async (candidate: CandidateEvent) => ({
        ...candidate,
        verification: { verified: candidate.title === 'Flood A' },
      }));
      classify.classify.mockResolvedValue(buildClassified());
      prisma.disaster.create.mockResolvedValue({ id: 'd1' });
      disasters.findById.mockResolvedValue({
        toAdmin: () => ({ id: 'd1', view: 'admin' }),
      });
      mail.sendAdminAlert.mockResolvedValue(undefined);

      const summary = await service.run();

      expect(search.search).toHaveBeenCalledWith(['Nepal']);
      expect(summary).toEqual({
        scanned: 2,
        verified: 1,
        inserted: 1,
        skipped: 0,
      });
      expect(prisma.disaster.create).toHaveBeenCalledTimes(1);

      const data = prisma.disaster.create.mock.calls[0][0].data;
      expect(data).toMatchObject({
        country: 'NEPAL',
        urgencyLevel: 'HIGH',
        status: 'PENDING_REVIEW',
      });
      expect(data.fingerprint).toMatch(/^[a-f0-9]{64}$/);
      expect(mail.sendAdminAlert).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'd1', urgencyLevel: 'high' }),
      );
      expect(events.disasterCreated).toHaveBeenCalledWith({
        id: 'd1',
        view: 'admin',
      });
      expect(events.pipelineCompleted).toHaveBeenCalledWith(summary);
    });

    it('skips duplicates reported by the database', async () => {
      const { service, search, verify, classify, mail, prisma, events } =
        buildService();
      search.search.mockResolvedValue([buildCandidate()]);
      verify.verify.mockResolvedValue(buildVerified());
      classify.classify.mockResolvedValue(buildClassified());
      prisma.disaster.create.mockRejectedValue({ code: 'P2002' });

      const summary = await service.run();

      expect(summary).toEqual({
        scanned: 1,
        verified: 1,
        inserted: 0,
        skipped: 1,
      });
      expect(mail.sendAdminAlert).not.toHaveBeenCalled();
      expect(events.pipelineCompleted).toHaveBeenCalledWith(summary);
    });

    it('drops events whose urgency classification fails', async () => {
      const { service, search, verify, classify, prisma } = buildService();
      search.search.mockResolvedValue([buildCandidate()]);
      verify.verify.mockResolvedValue(buildVerified());
      classify.classify.mockRejectedValue(new Error('nli down'));

      const summary = await service.run();

      expect(summary).toEqual({
        scanned: 1,
        verified: 0,
        inserted: 0,
        skipped: 0,
      });
      expect(prisma.disaster.create).not.toHaveBeenCalled();
    });

    it('persists higher urgency events first', async () => {
      const { service, search, verify, classify, mail, prisma } =
        buildService();
      search.search.mockResolvedValue([
        buildCandidate({ title: 'High event' }),
        buildCandidate({ title: 'Critical event' }),
      ]);
      verify.verify.mockImplementation(async (candidate: CandidateEvent) => ({
        ...candidate,
        verification: { verified: true },
      }));
      classify.classify
        .mockResolvedValueOnce(buildClassified({ title: 'High event' }))
        .mockResolvedValueOnce(
          buildClassified({
            title: 'Critical event',
            urgency: {
              level: 'critical',
              model_level: 'critical',
              model_score: 0.99,
              all_scores: { critical: 0.99 },
              overridden: false,
              override_reasons: [],
            },
          }),
        );
      prisma.disaster.create
        .mockResolvedValueOnce({ id: 'd1' })
        .mockResolvedValueOnce({ id: 'd2' });
      mail.sendAdminAlert.mockResolvedValue(undefined);

      await service.run();

      expect(prisma.disaster.create.mock.calls[0][0].data.urgencyLevel).toBe(
        'CRITICAL',
      );
      expect(prisma.disaster.create.mock.calls[1][0].data.urgencyLevel).toBe(
        'HIGH',
      );
    });

    it('propagates unexpected database errors', async () => {
      const { service, search, verify, classify, prisma, events } =
        buildService();
      search.search.mockResolvedValue([buildCandidate()]);
      verify.verify.mockResolvedValue(buildVerified());
      classify.classify.mockResolvedValue(buildClassified());
      prisma.disaster.create.mockRejectedValue(new Error('db down'));

      await expect(service.run()).rejects.toThrow('db down');
      expect(events.pipelineFailed).toHaveBeenCalledWith('db down');
    });

    it('does not fail the run when the admin alert cannot be queued', async () => {
      const { service, search, verify, classify, mail, prisma } =
        buildService();
      search.search.mockResolvedValue([buildCandidate()]);
      verify.verify.mockResolvedValue(buildVerified());
      classify.classify.mockResolvedValue(buildClassified());
      prisma.disaster.create.mockResolvedValue({ id: 'd1' });
      mail.sendAdminAlert.mockRejectedValue(new Error('mail down'));

      await expect(service.run()).resolves.toEqual({
        scanned: 1,
        verified: 1,
        inserted: 1,
        skipped: 0,
      });
    });
  });
});
