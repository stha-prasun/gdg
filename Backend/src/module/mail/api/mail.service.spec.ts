jest.mock('@nestjs/bullmq', () => ({
  InjectQueue: () => () => undefined,
}));

import type { Queue } from 'bullmq';
import type { BloomFilterService } from '../../../common';
import type { PrismaService } from '../../prisma/prisma.service';
import { MailService } from './mail.service';
import type { MailProvider } from './providers/mail-provider.interface';
import type { MailDisaster, MailSubscriber } from './types/mail.types';

function buildDisaster(): MailDisaster {
  return {
    id: 'd1',
    title: 'Flood in Kathmandu',
    type: 'flood',
    country: 'Nepal',
    location: 'Kathmandu',
    eventDate: new Date('2026-12-01T00:00:00.000Z'),
    summary: 'Heavy rainfall caused flooding.',
    safetyAdvice: null,
    urgencyLevel: 'high',
    urgency: { level: 'high' },
    verification: { confidence: 0.9 },
    sources: [
      {
        url: 'https://example.com/report',
        domain: 'example.com',
        title: 'Report',
      },
    ],
  };
}

function buildSubscriber(): MailSubscriber {
  return {
    id: 's1',
    email: 'Citizen@Example.com',
    unsubscribeToken: 'unsubscribe-token',
  };
}

function buildService() {
  const provider = {
    name: 'test-provider',
    isConfigured: jest.fn().mockReturnValue(true),
    send: jest.fn(),
  };
  const queue = { add: jest.fn() };
  const prisma = {
    disasterAlertEmail: {
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
  };
  const bloom = {
    mightContain: jest.fn(),
    add: jest.fn(),
  };
  const service = new MailService(
    provider as unknown as MailProvider,
    queue as unknown as Queue,
    prisma as unknown as PrismaService,
    bloom as unknown as BloomFilterService,
  );

  return { service, provider, queue, prisma, bloom };
}

describe('MailService', () => {
  describe('sendCitizenAlert', () => {
    it('creates a log and enqueues when the bloom filter misses', async () => {
      const { service, queue, prisma, bloom } = buildService();
      bloom.mightContain.mockResolvedValue(false);
      prisma.disasterAlertEmail.create.mockResolvedValue({});
      queue.add.mockResolvedValue({});

      await service.sendCitizenAlert(buildDisaster(), buildSubscriber());

      expect(bloom.mightContain).toHaveBeenCalledWith(
        'mail:citizen-alert:d1',
        'citizen@example.com',
      );
      expect(bloom.add).toHaveBeenCalledWith(
        'mail:citizen-alert:d1',
        'citizen@example.com',
      );
      expect(prisma.disasterAlertEmail.findUnique).not.toHaveBeenCalled();
      expect(prisma.disasterAlertEmail.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          disasterId: 'd1',
          subscriberId: 's1',
          recipientEmail: 'Citizen@Example.com',
          kind: 'CITIZEN_ALERT',
          status: 'QUEUED',
        }),
      });
      expect(queue.add).toHaveBeenCalledWith(
        'send',
        expect.objectContaining({
          kind: 'CITIZEN_ALERT',
          to: 'Citizen@Example.com',
          disasterId: 'd1',
          subscriberId: 's1',
        }),
        expect.objectContaining({ jobId: 'citizen:d1:s1' }),
      );
    });

    it('does not enqueue when the alert was already sent', async () => {
      const { service, queue, prisma, bloom } = buildService();
      bloom.mightContain.mockResolvedValue(true);
      prisma.disasterAlertEmail.findUnique.mockResolvedValue({
        id: 'log-1',
        status: 'SENT',
      });

      await service.sendCitizenAlert(buildDisaster(), buildSubscriber());

      expect(prisma.disasterAlertEmail.create).not.toHaveBeenCalled();
      expect(prisma.disasterAlertEmail.update).not.toHaveBeenCalled();
      expect(queue.add).not.toHaveBeenCalled();
    });

    it('re-queues a failed alert', async () => {
      const { service, queue, prisma, bloom } = buildService();
      bloom.mightContain.mockResolvedValue(true);
      prisma.disasterAlertEmail.findUnique.mockResolvedValue({
        id: 'log-1',
        status: 'FAILED',
      });
      prisma.disasterAlertEmail.update.mockResolvedValue({});
      queue.add.mockResolvedValue({});

      await service.sendCitizenAlert(buildDisaster(), buildSubscriber());

      expect(prisma.disasterAlertEmail.update).toHaveBeenCalledWith({
        where: { id: 'log-1' },
        data: expect.objectContaining({
          status: 'QUEUED',
          lastError: null,
        }),
      });
      expect(queue.add).toHaveBeenCalledTimes(1);
    });

    it('falls back to the exact log when the bloom fast path hits a unique constraint', async () => {
      const { service, queue, prisma, bloom } = buildService();
      bloom.mightContain.mockResolvedValue(false);
      prisma.disasterAlertEmail.create.mockRejectedValue({ code: 'P2002' });
      prisma.disasterAlertEmail.findUnique.mockResolvedValue({
        id: 'log-1',
        status: 'SENT',
      });

      await service.sendCitizenAlert(buildDisaster(), buildSubscriber());

      expect(prisma.disasterAlertEmail.findUnique).toHaveBeenCalled();
      expect(queue.add).not.toHaveBeenCalled();
    });

    it('propagates non-unique log failures', async () => {
      const { service, queue, prisma, bloom } = buildService();
      bloom.mightContain.mockResolvedValue(false);
      prisma.disasterAlertEmail.create.mockRejectedValue(new Error('db down'));

      await expect(
        service.sendCitizenAlert(buildDisaster(), buildSubscriber()),
      ).rejects.toThrow('db down');
      expect(queue.add).not.toHaveBeenCalled();
    });
  });
});
