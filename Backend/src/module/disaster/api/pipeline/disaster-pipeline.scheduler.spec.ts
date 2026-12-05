jest.mock('@nestjs/bullmq', () => ({
  InjectQueue: () => () => undefined,
}));

import type { Queue } from 'bullmq';
import { DISASTER_PIPELINE_JOB } from '../../../queue/queue.constants';
import { DisasterPipelineScheduler } from './disaster-pipeline.scheduler';

const SCHEDULER_ID = 'disaster-pipeline-cron';

function buildScheduler() {
  const queue = { upsertJobScheduler: jest.fn() };
  const scheduler = new DisasterPipelineScheduler(queue as unknown as Queue);

  return { scheduler, queue };
}

describe('DisasterPipelineScheduler', () => {
  const originalEnabled = process.env.DISASTER_PIPELINE_ENABLED;
  const originalCron = process.env.DISASTER_CRON;

  afterEach(() => {
    if (originalEnabled === undefined) {
      delete process.env.DISASTER_PIPELINE_ENABLED;
    } else {
      process.env.DISASTER_PIPELINE_ENABLED = originalEnabled;
    }

    if (originalCron === undefined) {
      delete process.env.DISASTER_CRON;
    } else {
      process.env.DISASTER_CRON = originalCron;
    }
  });

  it('does nothing when the pipeline is disabled', async () => {
    process.env.DISASTER_PIPELINE_ENABLED = 'false';
    const { scheduler, queue } = buildScheduler();

    await scheduler.onModuleInit();

    expect(queue.upsertJobScheduler).not.toHaveBeenCalled();
  });

  it('registers the default cron expression', async () => {
    delete process.env.DISASTER_PIPELINE_ENABLED;
    delete process.env.DISASTER_CRON;
    const { scheduler, queue } = buildScheduler();
    queue.upsertJobScheduler.mockResolvedValue(undefined);

    await scheduler.onModuleInit();

    expect(queue.upsertJobScheduler).toHaveBeenCalledWith(
      SCHEDULER_ID,
      { pattern: '0 */6 * * *' },
      { name: DISASTER_PIPELINE_JOB, data: {} },
    );
  });

  it('uses a trimmed custom cron expression', async () => {
    delete process.env.DISASTER_PIPELINE_ENABLED;
    process.env.DISASTER_CRON = '  0 0 * * *  ';
    const { scheduler, queue } = buildScheduler();
    queue.upsertJobScheduler.mockResolvedValue(undefined);

    await scheduler.onModuleInit();

    expect(queue.upsertJobScheduler).toHaveBeenCalledWith(
      SCHEDULER_ID,
      { pattern: '0 0 * * *' },
      { name: DISASTER_PIPELINE_JOB, data: {} },
    );
  });

  it('logs registration failures without rejecting', async () => {
    delete process.env.DISASTER_PIPELINE_ENABLED;
    delete process.env.DISASTER_CRON;
    const { scheduler, queue } = buildScheduler();
    queue.upsertJobScheduler.mockRejectedValue(new Error('redis down'));

    await expect(scheduler.onModuleInit()).resolves.toBeUndefined();
  });
});
