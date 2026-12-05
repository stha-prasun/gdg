import type { SubscriberEntity } from '../entities/subscriber.entity';

export interface SubscriberRepository {
  findByEmail(email: string): Promise<SubscriberEntity | null>;
  findById(id: string): Promise<SubscriberEntity | null>;
  create(subscriber: SubscriberEntity): Promise<SubscriberEntity>;
  update(subscriber: SubscriberEntity): Promise<SubscriberEntity>;
  confirmByToken(token: string): Promise<SubscriberEntity | null>;
  unsubscribeByToken(token: string): Promise<SubscriberEntity | null>;
  findConfirmedActive(): Promise<SubscriberEntity[]>;
}
