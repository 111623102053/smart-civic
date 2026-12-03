import { Injectable } from '@nestjs/common';
import { Notification, Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsGateway } from './notifications.gateway';

interface NotificationInput {
  title: string;
  body: string;
  type?: string;
  link?: string;
}

@Injectable()
export class NotificationsService {
  constructor(
    private prisma: PrismaService,
    private gateway: NotificationsGateway,
  ) {}

  async create(userId: string, input: NotificationInput): Promise<Notification> {
    const notification = await this.prisma.notification.create({
      data: {
        userId,
        title: input.title,
        body: input.body,
        type: input.type || 'INFO',
        link: input.link,
      },
    });
    this.gateway.emitToUser(userId, 'notification', notification);
    return notification;
  }

  async createMany(userIds: string[], input: NotificationInput) {
    const unique = [...new Set(userIds)];
    return Promise.all(unique.map((id) => this.create(id, input)));
  }

  async notifyRole(role: Role, input: NotificationInput, departmentId?: string | null) {
    const users = await this.prisma.user.findMany({
      where: {
        role,
        status: 'ACTIVE',
        ...(departmentId ? { departmentId } : {}),
      },
      select: { id: true },
    });
    return this.createMany(
      users.map((u) => u.id),
      input,
    );
  }

  async list(userId: string, limit = 30) {
    const [data, unread] = await Promise.all([
      this.prisma.notification.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        take: Math.min(100, Number(limit) || 30),
      }),
      this.prisma.notification.count({ where: { userId, readAt: null } }),
    ]);
    return { data, unread };
  }

  async unreadCount(userId: string) {
    const count = await this.prisma.notification.count({ where: { userId, readAt: null } });
    return { count };
  }

  async markRead(userId: string, id: string) {
    await this.prisma.notification.updateMany({
      where: { id, userId, readAt: null },
      data: { readAt: new Date() },
    });
    return { success: true };
  }

  async markAllRead(userId: string) {
    await this.prisma.notification.updateMany({
      where: { userId, readAt: null },
      data: { readAt: new Date() },
    });
    return { success: true };
  }
}
