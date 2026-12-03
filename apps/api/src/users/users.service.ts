import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, Role, UserStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { AuditService } from '../audit/audit.service';
import { AuthUser } from '../common/decorators/current-user.decorator';
import { publicUserSelect } from '../common/utils';
import { ListUsersQuery, UpdateUserDto, UpdateUserStatusDto } from './dto/users.dto';

@Injectable()
export class UsersService {
  constructor(
    private prisma: PrismaService,
    private notifications: NotificationsService,
    private audit: AuditService,
  ) {}

  async list(actor: AuthUser, query: ListUsersQuery) {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));
    const where: Prisma.UserWhereInput = {};

    if (actor.role === Role.OFFICER) {
      if (!actor.departmentId) throw new ForbiddenException('No department assigned to this officer');
      where.departmentId = actor.departmentId;
      where.role = Role.WORKER;
    } else if (actor.role === Role.ADMIN) {
      if (query.role) where.role = query.role;
      if (query.departmentId) where.departmentId = query.departmentId;
    } else {
      throw new ForbiddenException('Not allowed');
    }
    if (query.status) where.status = query.status;
    if (query.search) {
      where.OR = [
        { name: { contains: query.search, mode: 'insensitive' } },
        { email: { contains: query.search, mode: 'insensitive' } },
        { phone: { contains: query.search } },
        { employeeId: { contains: query.search, mode: 'insensitive' } },
      ];
    }

    const [data, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        select: {
          ...publicUserSelect(),
          _count: {
            select: {
              reportedComplaints: true,
              assignedComplaints: true,
            },
          },
        },
        orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.user.count({ where }),
    ]);
    return { data, meta: { page, limit, total, pages: Math.ceil(total / limit) } };
  }

  async workers(actor: AuthUser, search?: string, departmentId?: string) {
    const where: Prisma.UserWhereInput = { role: Role.WORKER, status: UserStatus.ACTIVE };
    if (actor.role === Role.OFFICER) {
      where.departmentId = actor.departmentId;
    } else if (actor.role === Role.ADMIN) {
      // Administrators can narrow the list to the complaint's department so
      // they do not accidentally pick a worker the API will reject.
      if (departmentId) where.departmentId = departmentId;
    } else {
      throw new ForbiddenException('Not allowed');
    }
    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { employeeId: { contains: search, mode: 'insensitive' } },
      ];
    }
    return this.prisma.user.findMany({
      where,
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        role: true,
        status: true,
        employeeId: true,
        zone: true,
        skills: true,
        departmentId: true,
        department: { select: { id: true, name: true, nameTa: true } },
        _count: {
          select: {
            assignedComplaints: {
              where: {
                status: {
                  in: [
                    'ASSIGNED_TO_WORKER',
                    'ACCEPTED',
                    'IN_PROGRESS',
                    'COMPLETED_PENDING_REVIEW',
                  ],
                },
              },
            },
          },
        },
      },
      orderBy: { name: 'asc' },
    });
  }

  async get(actor: AuthUser, id: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: {
        ...publicUserSelect(),
        _count: {
          select: { reportedComplaints: true, assignedComplaints: true, progressUpdates: true },
        },
      },
    });
    if (!user) throw new NotFoundException('User not found');
    if (actor.role === Role.OFFICER && user.departmentId !== actor.departmentId) {
      throw new ForbiddenException('This user belongs to another department');
    }
    if (actor.role === Role.CITIZEN && actor.id !== id) {
      throw new ForbiddenException('Not allowed');
    }
    return user;
  }

  async setStatus(actorId: string, id: string, dto: UpdateUserStatusDto) {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) throw new NotFoundException('User not found');
    if (user.id === actorId && dto.status !== UserStatus.ACTIVE) {
      throw new BadRequestException('You cannot suspend your own administrator account');
    }
    if (dto.departmentId) {
      const dept = await this.prisma.department.findUnique({ where: { id: dto.departmentId } });
      if (!dept) throw new BadRequestException('Department not found');
    }
    if (dto.status === UserStatus.ACTIVE && user.role === Role.OFFICER && !dto.departmentId && !user.departmentId) {
      throw new BadRequestException('Assign a department before approving a department officer');
    }

    const updated = await this.prisma.user.update({
      where: { id },
      data: {
        status: dto.status,
        departmentId: dto.departmentId ?? user.departmentId,
        rejectionReason: dto.status === UserStatus.REJECTED ? dto.reason : null,
        approvedAt:
          dto.status === UserStatus.ACTIVE ? user.approvedAt || new Date() : user.approvedAt,
      },
      select: publicUserSelect(),
    });

    if (dto.status === UserStatus.ACTIVE) {
      await this.notifications.create(id, {
        title: 'Account approved',
        body: `Welcome to SMART CIVIC, ${user.name}. Your ${user.role.toLowerCase()} account is now active.`,
        type: 'SUCCESS',
        link: `/${user.role.toLowerCase()}/dashboard`,
      });
    } else if (dto.status === UserStatus.REJECTED) {
      await this.notifications.create(id, {
        title: 'Registration not approved',
        body: dto.reason || 'Your registration request was reviewed and could not be approved.',
        type: 'WARNING',
      });
    } else if (dto.status === UserStatus.SUSPENDED) {
      await this.notifications.create(id, {
        title: 'Account suspended',
        body: dto.reason || 'Your account has been suspended. Contact the administrator for assistance.',
        type: 'WARNING',
      });
    }

    await this.audit.log({
      actorId,
      action: 'UPDATE_USER_STATUS',
      entity: 'User',
      entityId: id,
      metadata: { status: dto.status, departmentId: dto.departmentId, reason: dto.reason },
    });
    return updated;
  }

  async update(actorId: string, id: string, dto: UpdateUserDto) {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) throw new NotFoundException('User not found');
    if (dto.departmentId !== undefined && dto.departmentId !== null) {
      const dept = await this.prisma.department.findUnique({ where: { id: dto.departmentId } });
      if (!dept) throw new BadRequestException('Department not found');
    }
    const { address, city, ward, ...userData } = dto;
    const updated = await this.prisma.user.update({
      where: { id },
      data: {
        ...userData,
        departmentId: dto.departmentId === '' ? null : dto.departmentId,
        ...(address !== undefined || city !== undefined || ward !== undefined
          ? {
              profile: {
                upsert: {
                  update: { address, city, ward },
                  create: { address, city, ward },
                },
              },
            }
          : {}),
      },
      select: publicUserSelect(),
    });
    await this.audit.log({
      actorId,
      action: 'UPDATE_USER',
      entity: 'User',
      entityId: id,
      metadata: dto as Prisma.InputJsonValue,
    });
    return updated;
  }

  async stats() {
    const [total, citizens, officers, workers, pending, active, suspended] = await Promise.all([
      this.prisma.user.count(),
      this.prisma.user.count({ where: { role: Role.CITIZEN } }),
      this.prisma.user.count({ where: { role: Role.OFFICER } }),
      this.prisma.user.count({ where: { role: Role.WORKER } }),
      this.prisma.user.count({ where: { status: UserStatus.PENDING } }),
      this.prisma.user.count({ where: { status: UserStatus.ACTIVE } }),
      this.prisma.user.count({ where: { status: UserStatus.SUSPENDED } }),
    ]);
    return { total, citizens, officers, workers, pending, active, suspended };
  }
}
