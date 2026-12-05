import { Inject, Injectable } from '@nestjs/common';
import type { DisasterSubscriber } from '../../../prisma/generated/client';
import { PrismaService } from '../../../prisma/prisma.service';
import { SubscriberEntity } from '../entities/subscriber.entity';
import type { SubscriberRepository } from '../interface/subscriber-repository.interface';

@Injectable()
export class PrismaSubscriberRepository implements SubscriberRepository {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async findByEmail(email: string): Promise<SubscriberEntity | null> {
    const row = await this.prisma.disasterSubscriber.findUnique({
      where: { email },
    });

    return row ? this.toEntity(row) : null;
  }

  async findById(id: string): Promise<SubscriberEntity | null> {
    const row = await this.prisma.disasterSubscriber.findUnique({
      where: { id },
    });

    return row ? this.toEntity(row) : null;
  }

  async create(subscriber: SubscriberEntity): Promise<SubscriberEntity> {
    const row = await this.prisma.disasterSubscriber.create({
      data: {
        id: subscriber.id,
        email: subscriber.email,
        isActive: subscriber.isActive,
        confirmToken: subscriber.confirmToken,
        confirmedAt: subscriber.confirmedAt,
        unsubscribeToken: subscriber.unsubscribeToken,
      },
    });

    return this.toEntity(row);
  }

  async update(subscriber: SubscriberEntity): Promise<SubscriberEntity> {
    const row = await this.prisma.disasterSubscriber.update({
      where: { id: subscriber.id },
      data: {
        isActive: subscriber.isActive,
        confirmToken: subscriber.confirmToken,
        confirmedAt: subscriber.confirmedAt,
      },
    });

    return this.toEntity(row);
  }

  async confirmByToken(token: string): Promise<SubscriberEntity | null> {
    const existing = await this.prisma.disasterSubscriber.findUnique({
      where: { confirmToken: token },
    });

    if (!existing) {
      return null;
    }

    const row = await this.prisma.disasterSubscriber.update({
      where: { id: existing.id },
      data: {
        isActive: true,
        confirmedAt: new Date(),
        confirmToken: null,
      },
    });

    return this.toEntity(row);
  }

  async unsubscribeByToken(token: string): Promise<SubscriberEntity | null> {
    const existing = await this.prisma.disasterSubscriber.findUnique({
      where: { unsubscribeToken: token },
    });

    if (!existing) {
      return null;
    }

    if (!existing.isActive) {
      return this.toEntity(existing);
    }

    const row = await this.prisma.disasterSubscriber.update({
      where: { id: existing.id },
      data: { isActive: false },
    });

    return this.toEntity(row);
  }

  async findConfirmedActive(): Promise<SubscriberEntity[]> {
    const rows = await this.prisma.disasterSubscriber.findMany({
      where: {
        isActive: true,
        confirmedAt: { not: null },
      },
      orderBy: { createdAt: 'asc' },
    });

    return rows.map((row) => this.toEntity(row));
  }

  private toEntity(row: DisasterSubscriber): SubscriberEntity {
    return new SubscriberEntity(
      row.id,
      row.email,
      row.isActive,
      row.confirmToken,
      row.confirmedAt,
      row.unsubscribeToken,
      row.createdAt,
      row.updatedAt,
    );
  }
}
