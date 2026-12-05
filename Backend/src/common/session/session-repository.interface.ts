import type { SessionEntity } from './session.entity';

export interface SessionRepository {
  create(
    token: string,
    session: SessionEntity,
    ttlSeconds: number,
  ): Promise<void>;

  find(token: string): Promise<SessionEntity | null>;

  touch(token: string, ttlSeconds: number): Promise<void>;

  destroy(token: string): Promise<void>;
}
