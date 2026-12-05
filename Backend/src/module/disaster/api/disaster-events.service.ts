import { Injectable, type MessageEvent } from '@nestjs/common';
import { interval, merge, type Observable, Subject } from 'rxjs';
import { map } from 'rxjs/operators';
import type { DisasterEntity } from './entities/disaster.entity';

const HEARTBEAT_MS = 25_000;

export type AdminDisasterPayload = ReturnType<DisasterEntity['toAdmin']>;

export interface PipelineSummaryPayload {
  scanned: number;
  verified: number;
  inserted: number;
  skipped: number;
}

export type DisasterStreamEvent =
  | { type: 'disaster.created'; disaster: AdminDisasterPayload }
  | { type: 'disaster.updated'; disaster: AdminDisasterPayload }
  | { type: 'pipeline.completed'; summary: PipelineSummaryPayload }
  | { type: 'pipeline.failed'; message: string };

@Injectable()
export class DisasterEventsService {
  private readonly events = new Subject<DisasterStreamEvent>();

  stream(): Observable<MessageEvent> {
    return merge(
      this.events.pipe(
        map((event) => ({
          type: event.type,
          data: event,
          retry: 5000,
        })),
      ),
      interval(HEARTBEAT_MS).pipe(
        map(() => ({
          type: 'heartbeat',
          data: { at: new Date().toISOString() },
        })),
      ),
    );
  }

  disasterCreated(disaster: AdminDisasterPayload): void {
    this.events.next({ type: 'disaster.created', disaster });
  }

  disasterUpdated(disaster: AdminDisasterPayload): void {
    this.events.next({ type: 'disaster.updated', disaster });
  }

  pipelineCompleted(summary: PipelineSummaryPayload): void {
    this.events.next({ type: 'pipeline.completed', summary });
  }

  pipelineFailed(message: string): void {
    this.events.next({ type: 'pipeline.failed', message });
  }
}
