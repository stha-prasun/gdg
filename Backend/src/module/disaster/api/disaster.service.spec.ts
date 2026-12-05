jest.mock('@nestjs/bullmq', () => ({
  InjectQueue: () => () => undefined,
}));

import { ConflictException, NotFoundException } from '@nestjs/common';
import type { MailService } from '../../mail/api/mail.service';
import type { MailDisaster } from '../../mail/api/types/mail.types';
import type {
  DisasterStatus,
  DisasterType,
  UrgencyLevel,
} from '../../prisma/generated/client';
import type { RagService } from '../../rag/api/rag.service';
import type { SubscriberEntity } from '../../subscriber/api/entities/subscriber.entity';
import type { SubscriberRepository } from '../../subscriber/api/interface/subscriber-repository.interface';
import type { UrgencyResult, VerificationResult } from './agents/types';
import type { Country } from './constants/disaster.constants';
import { DisasterService } from './disaster.service';
import type { DisasterEventsService } from './disaster-events.service';
import type { DecisionDto } from './dto/decision.dto';
import type {
  AdminListDisastersQueryDto,
  ListDisastersQueryDto,
} from './dto/list-disasters-query.dto';
import type { DisasterEntity } from './entities/disaster.entity';
import type { DisasterRepository } from './interface/disaster-repository.interface';
import type { DisasterPipelineService } from './pipeline/disaster-pipeline.service';

function buildEntity(overrides: Partial<DisasterEntity> = {}): DisasterEntity {
  const entity = {
    id: 'd1',
    title: 'Flood in Kathmandu',
    type: 'flood' as DisasterType,
    country: 'Nepal' as Country,
    location: 'Kathmandu',
    eventDate: new Date('2026-12-01T00:00:00.000Z'),
    summary: 'Summary',
    sources: [],
    verification: { verified: true } as VerificationResult,
    urgency: { level: 'high' } as UrgencyResult,
    urgencyLevel: 'HIGH' as UrgencyLevel,
    status: 'PENDING_REVIEW' as DisasterStatus,
    fingerprint: 'fp',
    decidedAt: null,
    decidedByUserId: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    toPublic: jest.fn().mockReturnValue({ id: 'd1', view: 'public' }),
    toAdmin: jest.fn().mockReturnValue({ id: 'd1', view: 'admin' }),
  };

  return Object.assign(entity, overrides) as unknown as DisasterEntity;
}

function buildSubscriber(id: string): SubscriberEntity {
  return {
    id,
    email: `${id}@example.com`,
    isActive: true,
    confirmToken: null,
    confirmedAt: new Date(),
    unsubscribeToken: `unsub-${id}`,
    createdAt: new Date(),
    updatedAt: new Date(),
  } as SubscriberEntity;
}

function buildService() {
  const disasters = {
    findApproved: jest.fn(),
    findMany: jest.fn(),
    findById: jest.fn(),
    transition: jest.fn(),
    findDispatches: jest.fn(),
  };
  const subscribers = {
    findByEmail: jest.fn(),
    findById: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    confirmByToken: jest.fn(),
    unsubscribeByToken: jest.fn(),
    findConfirmedActive: jest.fn(),
  };
  const mail = {
    sendAdminAlert: jest.fn(),
    sendCitizenAlert: jest.fn(),
    sendSubscribeConfirm: jest.fn(),
  };
  const pipeline = { enqueue: jest.fn(), run: jest.fn() };
  const rag = { getSafetyAdvice: jest.fn().mockResolvedValue(null) };
  const events = { disasterUpdated: jest.fn() };
  const service = new DisasterService(
    disasters as unknown as DisasterRepository,
    subscribers as unknown as SubscriberRepository,
    mail as unknown as MailService,
    pipeline as unknown as DisasterPipelineService,
    rag as unknown as RagService,
    events as unknown as DisasterEventsService,
  );

  return { service, disasters, subscribers, mail, pipeline, rag, events };
}

describe('DisasterService', () => {
  describe('listing', () => {
    it('lists public disasters with the default limit and no country filter', async () => {
      const { service, disasters } = buildService();
      const entity = buildEntity();
      disasters.findApproved.mockResolvedValue([entity]);

      const result = await service.listPublic({} as ListDisastersQueryDto);

      expect(disasters.findApproved).toHaveBeenCalledWith(undefined, 50);
      expect(result).toEqual([{ id: 'd1', view: 'public' }]);
    });

    it('passes through country and limit filters', async () => {
      const { service, disasters } = buildService();
      disasters.findApproved.mockResolvedValue([]);

      await service.listPublic({
        country: 'India',
        limit: 10,
      } as ListDisastersQueryDto);

      expect(disasters.findApproved).toHaveBeenCalledWith('India', 10);
    });

    it('treats the "all" country filter as no filter', async () => {
      const { service, disasters } = buildService();
      disasters.findApproved.mockResolvedValue([]);

      await service.listPublic({ country: 'all' } as ListDisastersQueryDto);

      expect(disasters.findApproved).toHaveBeenCalledWith(undefined, 50);
    });

    it('lists admin disasters with a fixed limit', async () => {
      const { service, disasters } = buildService();
      const entity = buildEntity();
      disasters.findMany.mockResolvedValue([entity]);

      const result = await service.listAdmin({
        status: 'APPROVED',
      } as AdminListDisastersQueryDto);

      expect(disasters.findMany).toHaveBeenCalledWith({
        status: 'APPROVED',
        country: undefined,
        limit: 100,
      });
      expect(result).toEqual([{ id: 'd1', view: 'admin' }]);
    });

    it('returns a single admin disaster', async () => {
      const { service, disasters } = buildService();
      disasters.findById.mockResolvedValue(buildEntity());

      await expect(service.getAdmin('d1')).resolves.toEqual({
        id: 'd1',
        view: 'admin',
      });
    });

    it('throws when an admin disaster is missing', async () => {
      const { service, disasters } = buildService();
      disasters.findById.mockResolvedValue(null);

      await expect(service.getAdmin('missing')).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('lists dispatches for an existing disaster', async () => {
      const { service, disasters } = buildService();
      disasters.findById.mockResolvedValue(buildEntity());
      disasters.findDispatches.mockResolvedValue([{ id: 'dispatch-1' }]);

      await expect(service.listDispatches('d1')).resolves.toEqual([
        { id: 'dispatch-1' },
      ]);
      expect(disasters.findDispatches).toHaveBeenCalledWith('d1');
    });

    it('does not list dispatches for a missing disaster', async () => {
      const { service, disasters } = buildService();
      disasters.findById.mockResolvedValue(null);

      await expect(service.listDispatches('missing')).rejects.toBeInstanceOf(
        NotFoundException,
      );
      expect(disasters.findDispatches).not.toHaveBeenCalled();
    });
  });

  describe('pipeline', () => {
    it('enqueues a pipeline run', async () => {
      const { service, pipeline } = buildService();
      pipeline.enqueue.mockResolvedValue('job-1');

      await expect(service.runPipeline()).resolves.toEqual({ jobId: 'job-1' });
    });

    it('normalizes a missing pipeline job id to null', async () => {
      const { service, pipeline } = buildService();
      pipeline.enqueue.mockResolvedValue(undefined);

      await expect(service.runPipeline()).resolves.toEqual({ jobId: null });
    });
  });

  describe('decisions', () => {
    it('approves a pending disaster and fans out citizen alerts', async () => {
      const { service, disasters, subscribers, mail, events } = buildService();
      const first = buildSubscriber('s1');
      const second = buildSubscriber('s2');
      disasters.findById.mockResolvedValue(buildEntity());
      disasters.transition.mockResolvedValue(true);
      subscribers.findConfirmedActive.mockResolvedValue([first, second]);
      mail.sendCitizenAlert.mockResolvedValue(undefined);

      const result = await service.decide(
        'd1',
        { decision: 'APPROVE' } as DecisionDto,
        'user-1',
      );

      expect(disasters.transition).toHaveBeenCalledWith(
        'd1',
        ['PENDING_REVIEW', 'HELD'],
        'APPROVED',
        expect.any(Date),
        'user-1',
      );
      expect(mail.sendCitizenAlert).toHaveBeenCalledTimes(2);
      expect(mail.sendCitizenAlert).toHaveBeenNthCalledWith(
        1,
        expect.objectContaining({ id: 'd1', urgencyLevel: 'high' }),
        first,
      );
      expect(events.disasterUpdated).toHaveBeenCalledWith({
        id: 'd1',
        view: 'admin',
      });
      expect(result).toEqual({ id: 'd1', view: 'admin' });
    });

    it('approves without subscribers', async () => {
      const { service, disasters, subscribers, mail } = buildService();
      disasters.findById.mockResolvedValue(buildEntity());
      disasters.transition.mockResolvedValue(true);
      subscribers.findConfirmedActive.mockResolvedValue([]);

      await service.decide(
        'd1',
        { decision: 'APPROVE' } as DecisionDto,
        'user-1',
      );

      expect(mail.sendCitizenAlert).not.toHaveBeenCalled();
    });

    it('generates safety advice once and passes it to every subscriber', async () => {
      const { service, disasters, subscribers, mail, rag } = buildService();
      const first = buildSubscriber('s1');
      const second = buildSubscriber('s2');
      const advice = {
        actions: ['Move to higher ground immediately.'],
        pages: [6],
        source: 'Nepal Disaster Safety & Response Guide',
        foundInContext: true,
      };
      disasters.findById.mockResolvedValue(buildEntity());
      disasters.transition.mockResolvedValue(true);
      subscribers.findConfirmedActive.mockResolvedValue([first, second]);
      mail.sendCitizenAlert.mockResolvedValue(undefined);
      rag.getSafetyAdvice.mockResolvedValue(advice);

      await service.decide(
        'd1',
        { decision: 'APPROVE' } as DecisionDto,
        'user-1',
      );

      expect(rag.getSafetyAdvice).toHaveBeenCalledTimes(1);
      expect(rag.getSafetyAdvice).toHaveBeenCalledWith({
        type: 'flood',
        title: 'Flood in Kathmandu',
        summary: 'Summary',
        location: 'Kathmandu',
        country: 'Nepal',
      });
      expect(mail.sendCitizenAlert).toHaveBeenCalledTimes(2);

      const firstMail = mail.sendCitizenAlert.mock.calls[0][0] as MailDisaster;
      const secondMail = mail.sendCitizenAlert.mock.calls[1][0] as MailDisaster;

      expect(firstMail).toBe(secondMail);
      expect(firstMail.safetyAdvice).toEqual({
        actions: advice.actions,
        pages: advice.pages,
        source: advice.source,
      });
    });

    it('keeps approving when safety advice generation fails', async () => {
      const { service, disasters, subscribers, mail, rag } = buildService();
      disasters.findById.mockResolvedValue(buildEntity());
      disasters.transition.mockResolvedValue(true);
      subscribers.findConfirmedActive.mockResolvedValue([
        buildSubscriber('s1'),
        buildSubscriber('s2'),
      ]);
      mail.sendCitizenAlert.mockResolvedValue(undefined);
      rag.getSafetyAdvice.mockRejectedValue(new Error('rag down'));

      await expect(
        service.decide('d1', { decision: 'APPROVE' } as DecisionDto, 'user-1'),
      ).resolves.toEqual({ id: 'd1', view: 'admin' });
      expect(mail.sendCitizenAlert).toHaveBeenCalledTimes(2);
      expect(mail.sendCitizenAlert.mock.calls[0][0]).toMatchObject({
        safetyAdvice: null,
      });
    });

    it('does not generate safety advice for non-approval decisions', async () => {
      const { service, disasters, rag } = buildService();
      disasters.findById.mockResolvedValue(buildEntity());
      disasters.transition.mockResolvedValue(true);

      await service.decide('d1', { decision: 'HOLD' } as DecisionDto, 'user-1');

      expect(rag.getSafetyAdvice).not.toHaveBeenCalled();
    });

    it('keeps approving when a citizen alert fails to enqueue', async () => {
      const { service, disasters, subscribers, mail } = buildService();
      disasters.findById.mockResolvedValue(buildEntity());
      disasters.transition.mockResolvedValue(true);
      subscribers.findConfirmedActive.mockResolvedValue([
        buildSubscriber('s1'),
        buildSubscriber('s2'),
      ]);
      mail.sendCitizenAlert
        .mockRejectedValueOnce(new Error('mail down'))
        .mockResolvedValueOnce(undefined);

      await expect(
        service.decide('d1', { decision: 'APPROVE' } as DecisionDto, 'user-1'),
      ).resolves.toEqual({ id: 'd1', view: 'admin' });
      expect(mail.sendCitizenAlert).toHaveBeenCalledTimes(2);
    });

    it('holds a pending disaster without fan-out', async () => {
      const { service, disasters, subscribers } = buildService();
      disasters.findById.mockResolvedValue(buildEntity());
      disasters.transition.mockResolvedValue(true);

      await service.decide('d1', { decision: 'HOLD' } as DecisionDto, 'user-1');

      expect(disasters.transition).toHaveBeenCalledWith(
        'd1',
        ['PENDING_REVIEW'],
        'HELD',
        expect.any(Date),
        'user-1',
      );
      expect(subscribers.findConfirmedActive).not.toHaveBeenCalled();
    });

    it('restores a held disaster without recording a decision', async () => {
      const { service, disasters } = buildService();
      disasters.findById.mockResolvedValue(buildEntity());
      disasters.transition.mockResolvedValue(true);

      await service.decide(
        'd1',
        { decision: 'RESTORE' } as DecisionDto,
        'user-1',
      );

      expect(disasters.transition).toHaveBeenCalledWith(
        'd1',
        ['HELD'],
        'PENDING_REVIEW',
        null,
        null,
      );
    });

    it('rejects decisions that do not match the current state', async () => {
      const { service, disasters, subscribers } = buildService();
      disasters.findById.mockResolvedValue(buildEntity());
      disasters.transition.mockResolvedValue(false);

      await expect(
        service.decide('d1', { decision: 'APPROVE' } as DecisionDto, 'user-1'),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(subscribers.findConfirmedActive).not.toHaveBeenCalled();
    });

    it('rejects decisions for missing disasters', async () => {
      const { service, disasters } = buildService();
      disasters.findById.mockResolvedValue(null);

      await expect(
        service.decide(
          'missing',
          { decision: 'HOLD' } as DecisionDto,
          'user-1',
        ),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(disasters.transition).not.toHaveBeenCalled();
    });
  });
});
