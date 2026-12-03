import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AssignmentStatus,
  ComplaintStatus,
  ImageKind,
  Prisma,
  Priority,
  Role,
  UserStatus,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AiService } from '../ai/ai.service';
import { NotificationsService } from '../notifications/notifications.service';
import { NotificationsGateway } from '../notifications/notifications.gateway';
import { AuditService } from '../audit/audit.service';
import { AuthUser } from '../common/decorators/current-user.decorator';
import { ACTIVE_STATUSES, assertTransition, PENDING_STATUSES } from '../common/complaint-state';
import { haversineKm, makeTrackingId } from '../common/utils';
import {
  AssignDepartmentDto,
  AssignWorkerDto,
  CompleteWorkDto,
  CreateComplaintDto,
  DuplicateReviewDto,
  EscalateComplaintDto,
  FeedbackDto,
  GenericStatusDto,
  ListComplaintsQuery,
  ProgressDto,
  ReopenComplaintDto,
  RejectComplaintDto,
  ReviewCompletionDto,
} from './dto/complaints.dto';

const complaintInclude = {
  category: {
    include: { department: { select: { id: true, name: true, nameTa: true, code: true } } },
  },
  department: { select: { id: true, name: true, nameTa: true, code: true, contactEmail: true, contactPhone: true } },
  reportedBy: {
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      role: true,
      profile: { select: { address: true, city: true, ward: true, avatarUrl: true } },
    },
  },
  assignedWorker: {
    select: { id: true, name: true, email: true, phone: true, employeeId: true, zone: true, skills: true },
  },
  verifiedBy: { select: { id: true, name: true } },
  images: { orderBy: { createdAt: 'asc' } },
  assignments: {
    include: {
      worker: { select: { id: true, name: true, phone: true, employeeId: true } },
      assignedBy: { select: { id: true, name: true, role: true } },
    },
    orderBy: { assignedAt: 'desc' },
  },
  statusHistory: {
    include: { changedBy: { select: { id: true, name: true, role: true } } },
    orderBy: { createdAt: 'asc' },
  },
  progress: {
    include: { worker: { select: { id: true, name: true } } },
    orderBy: { createdAt: 'asc' },
  },
  feedback: { include: { createdBy: { select: { id: true, name: true } } } },
  duplicates: {
    include: {
      duplicateOf: {
        select: { id: true, trackingId: true, title: true, status: true, createdAt: true },
      },
    },
  },
  predictions: { orderBy: { createdAt: 'desc' } },
  voice: true,
} satisfies Prisma.ComplaintInclude;

@Injectable()
export class ComplaintsService {
  constructor(
    private prisma: PrismaService,
    private ai: AiService,
    private notifications: NotificationsService,
    private gateway: NotificationsGateway,
    private audit: AuditService,
  ) {}

  private assertAccess(actor: AuthUser, complaint: Prisma.ComplaintGetPayload<{ include: typeof complaintInclude }>) {
    if (actor.role === Role.ADMIN) return;
    if (actor.role === Role.CITIZEN && complaint.reportedById === actor.id) return;
    if (actor.role === Role.OFFICER && complaint.departmentId === actor.departmentId) return;
    if (
      actor.role === Role.WORKER &&
      (complaint.assignedWorkerId === actor.id ||
        complaint.assignments.some((a) => a.workerId === actor.id))
    ) {
      return;
    }
    throw new ForbiddenException('You do not have access to this complaint');
  }

  private scopedWhere(actor: AuthUser): Prisma.ComplaintWhereInput {
    if (actor.role === Role.ADMIN) return {};
    if (actor.role === Role.CITIZEN) return { reportedById: actor.id };
    if (actor.role === Role.OFFICER) {
      return actor.departmentId ? { departmentId: actor.departmentId } : { id: '__none__' };
    }
    if (actor.role === Role.WORKER) {
      return {
        OR: [{ assignedWorkerId: actor.id }, { assignments: { some: { workerId: actor.id } } }],
      };
    }
    return { id: '__none__' };
  }

  private permissions(actor: AuthUser, complaint: { status: ComplaintStatus; departmentId: string | null; assignedWorkerId: string | null; reportedById: string }) {
    const isAdmin = actor.role === Role.ADMIN;
    const isOfficer = actor.role === Role.OFFICER && complaint.departmentId === actor.departmentId;
    const isWorker = actor.role === Role.WORKER && complaint.assignedWorkerId === actor.id;
    const isReporter = actor.role === Role.CITIZEN && complaint.reportedById === actor.id;
    return {
      canVerify: isAdmin && (['SUBMITTED', 'UNDER_VERIFICATION'] as ComplaintStatus[]).includes(complaint.status),
      canReject: isAdmin && (['SUBMITTED', 'UNDER_VERIFICATION', 'VERIFIED'] as ComplaintStatus[]).includes(complaint.status),
      canAssignDepartment:
        isAdmin && (['VERIFIED', 'REOPENED', 'ESCALATED', 'ON_HOLD'] as ComplaintStatus[]).includes(complaint.status),
      canAssignWorker:
        (isAdmin || isOfficer) &&
        (['ASSIGNED_TO_DEPARTMENT', 'ASSIGNED_TO_WORKER', 'REOPENED'] as ComplaintStatus[]).includes(complaint.status),
      canAccept: isWorker && complaint.status === 'ASSIGNED_TO_WORKER',
      canStart: isWorker && complaint.status === 'ACCEPTED',
      canUpdateProgress: isWorker && (['ACCEPTED', 'IN_PROGRESS'] as ComplaintStatus[]).includes(complaint.status),
      canComplete: isWorker && complaint.status === 'IN_PROGRESS',
      canReview: (isAdmin || isOfficer) && complaint.status === 'COMPLETED_PENDING_REVIEW',
      canEscalate:
        (isAdmin || isOfficer) &&
        (['ASSIGNED_TO_DEPARTMENT', 'ASSIGNED_TO_WORKER', 'ACCEPTED', 'IN_PROGRESS', 'ON_HOLD'] as ComplaintStatus[]).includes(complaint.status),
      canReopen:
        isReporter && (['RESOLVED', 'REJECTED', 'DUPLICATE'] as ComplaintStatus[]).includes(complaint.status),
      canGiveFeedback: isReporter && complaint.status === 'RESOLVED',
    };
  }

  async list(actor: AuthUser, query: ListComplaintsQuery) {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));
    const where: Prisma.ComplaintWhereInput = {
      ...this.scopedWhere(actor),
      ...(query.status ? { status: query.status } : {}),
      ...(query.priority ? { priority: query.priority } : {}),
      ...(query.categoryId ? { categoryId: query.categoryId } : {}),
      ...(query.departmentId && actor.role === Role.ADMIN ? { departmentId: query.departmentId } : {}),
      ...(query.search
        ? {
            AND: [
              {
                OR: [
                  { trackingId: { contains: query.search, mode: 'insensitive' } },
                  { title: { contains: query.search, mode: 'insensitive' } },
                  { description: { contains: query.search, mode: 'insensitive' } },
                  { address: { contains: query.search, mode: 'insensitive' } },
                ],
              },
            ],
          }
        : {}),
      ...(query.from || query.to
        ? {
            createdAt: {
              ...(query.from ? { gte: new Date(query.from) } : {}),
              ...(query.to ? { lte: new Date(query.to) } : {}),
            },
          }
        : {}),
      ...(query.overdue === 'true'
        ? { dueAt: { lt: new Date() }, status: { in: ACTIVE_STATUSES } }
        : {}),
      ...(query.unassigned === 'true'
        ? { assignedWorkerId: null, status: { in: PENDING_STATUSES } }
        : {}),
    };

    const orderField = query.sort || 'createdAt';
    const orderDir = query.order || 'desc';

    const [data, total] = await Promise.all([
      this.prisma.complaint.findMany({
        where,
        include: complaintInclude,
        orderBy:
          orderField === 'priority'
            ? [{ priority: orderDir }, { createdAt: 'desc' }]
            : { [orderField]: orderDir },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.complaint.count({ where }),
    ]);
    return {
      data: data.map((c) => ({ ...c, permissions: this.permissions(actor, c) })),
      meta: { page, limit, total, pages: Math.ceil(total / limit) },
    };
  }

  async findOne(actor: AuthUser, id: string) {
    const complaint = await this.prisma.complaint.findUnique({
      where: { id },
      include: complaintInclude,
    });
    if (!complaint) throw new NotFoundException('Complaint not found');
    this.assertAccess(actor, complaint);
    return { ...complaint, permissions: this.permissions(actor, complaint) };
  }

  private sanitizeImageUrls(urls?: string[]) {
    return (urls || []).filter((url) => /^https?:\/\//i.test(url) || url.startsWith('/uploads/'));
  }

  async create(actor: AuthUser, dto: CreateComplaintDto) {
    const analysis = await this.ai.analyzeText({
      title: dto.title,
      description: dto.description,
      language: dto.language || actor.preferredLanguage,
    });

    let category = dto.categoryId
      ? await this.prisma.complaintCategory.findUnique({ where: { id: dto.categoryId } })
      : null;
    if (!category) {
      category = await this.prisma.complaintCategory.findFirst({
        where: { code: analysis.category, active: true },
      });
    }
    if (!category) {
      category = await this.prisma.complaintCategory.findFirst({
        where: { code: 'other', active: true },
      });
    }
    if (!category) throw new BadRequestException('No complaint categories are configured');

    let trackingId = makeTrackingId();
    for (let i = 0; i < 5; i += 1) {
      const exists = await this.prisma.complaint.findUnique({ where: { trackingId } });
      if (!exists) break;
      trackingId = makeTrackingId();
    }

    const priority = dto.priority || (analysis.priority as Priority);
    const prioritySource = dto.priority ? 'CITIZEN' : 'AI';

    // Duplicate detection against recent complaints in the same category.
    const candidates = await this.prisma.complaint.findMany({
      where: {
        categoryId: category.id,
        createdAt: { gte: new Date(Date.now() - 60 * 24 * 60 * 60 * 1000) },
        status: { notIn: ['REJECTED', 'DUPLICATE'] },
      },
      select: { id: true, title: true, description: true, latitude: true, longitude: true, trackingId: true },
      take: 120,
      orderBy: { createdAt: 'desc' },
    });
    const nearbyCandidates = dto.latitude && dto.longitude
      ? candidates.filter(
          (c) =>
            !c.latitude ||
            !c.longitude ||
            haversineKm(dto.latitude, dto.longitude, c.latitude, c.longitude) <= 3,
        )
      : candidates;
    const duplicateResult = await this.ai.detectDuplicates(
      `${dto.title}. ${dto.description}`,
      nearbyCandidates.map((c) => ({ id: c.id, text: `${c.title}. ${c.description}` })),
    );
    const duplicatesToCreate = duplicateResult.duplicates
      .filter((d) => d.score >= 0.72)
      .slice(0, 3);

    const slaHours = category.slaHours || analysis.resolutionHours || 72;
    const imageUrls = this.sanitizeImageUrls(dto.imageUrls);

    const complaint = await this.prisma.$transaction(async (tx) => {
      const created = await tx.complaint.create({
        data: {
          trackingId,
          title: dto.title.trim(),
          description: dto.description.trim(),
          categoryId: category.id,
          departmentId: category.departmentId,
          reportedById: actor.id,
          priority,
          prioritySource,
          latitude: dto.latitude,
          longitude: dto.longitude,
          address: dto.address,
          ward: dto.ward,
          language: dto.language || actor.preferredLanguage || 'en',
          aiCategory: analysis.category,
          aiCategoryConfidence: analysis.categoryConfidence,
          aiPriority: analysis.priority as Priority,
          aiPriorityConfidence: analysis.priorityConfidence,
          aiResolutionHours: analysis.resolutionHours,
          dueAt: new Date(Date.now() + slaHours * 60 * 60 * 1000),
          isDuplicate: duplicatesToCreate.length > 0,
          images: imageUrls.length
            ? {
                create: imageUrls.map((url) => ({
                  url,
                  kind: ImageKind.CITIZEN,
                  uploadedById: actor.id,
                })),
              }
            : undefined,
          statusHistory: {
            create: {
              fromStatus: null,
              toStatus: ComplaintStatus.SUBMITTED,
              changedById: actor.id,
              note: 'Complaint submitted by citizen',
            },
          },
        },
        include: complaintInclude,
      });

      await tx.aiPrediction.createMany({
        data: [
          {
            complaintId: created.id,
            type: 'TEXT_CLASSIFICATION',
            label: analysis.category,
            confidence: analysis.categoryConfidence,
            metadata: { priority: analysis.priority, keywords: analysis.keywords || [] },
            model: analysis.model || 'smart-civic-ai',
          },
          {
            complaintId: created.id,
            type: 'PRIORITY_PREDICTION',
            label: analysis.priority,
            confidence: analysis.priorityConfidence,
            metadata: { source: prioritySource },
          },
          {
            complaintId: created.id,
            type: 'RESOLUTION_PREDICTION',
            label: `${analysis.resolutionHours} hours`,
            confidence: 0.64,
            metadata: { resolutionHours: analysis.resolutionHours, slaHours },
          },
          ...(duplicatesToCreate.length
            ? [
                {
                  complaintId: created.id,
                  type: 'DUPLICATE_DETECTION',
                  label: 'possible_duplicate',
                  confidence: duplicatesToCreate[0].score,
                  metadata: { matches: duplicatesToCreate } as Prisma.InputJsonValue,
                },
              ]
            : []),
        ],
      });

      if (duplicatesToCreate.length) {
        await tx.complaintDuplicate.createMany({
          data: duplicatesToCreate.map((d) => ({
            complaintId: created.id,
            duplicateOfId: d.id,
            score: d.score,
          })),
        });
      }

      if (dto.voiceTranscript) {
        await tx.voiceTranscription.create({
          data: {
            userId: actor.id,
            complaintId: created.id,
            text: dto.voiceTranscript,
            language: dto.voiceLanguage || dto.language || 'en',
            provider: 'browser',
          },
        });
      }

      return created;
    });

    await this.audit.log({
      actorId: actor.id,
      action: 'CREATE_COMPLAINT',
      entity: 'Complaint',
      entityId: complaint.id,
      metadata: { trackingId, category: category.code, priority },
    });

    await this.notifications.notifyRole(Role.ADMIN, {
      title: 'New complaint submitted',
      body: `${complaint.trackingId} — ${complaint.title} (${category.name}) needs verification.`,
      type: 'COMPLAINT',
      link: `/admin/complaints/${complaint.id}`,
    });
    await this.notifications.create(actor.id, {
      title: 'Complaint registered',
      body: `Your complaint ${complaint.trackingId} has been submitted. AI suggested ${category.name} with ${priority.toLowerCase()} priority.`,
      type: 'SUCCESS',
      link: `/citizen/complaints/${complaint.id}`,
    });

    this.gateway.emitToRole(Role.ADMIN, 'complaint:created', {
      id: complaint.id,
      trackingId: complaint.trackingId,
      status: complaint.status,
    });
    this.gateway.emitToUser(actor.id, 'complaint:created', {
      id: complaint.id,
      trackingId: complaint.trackingId,
      status: complaint.status,
    });
    this.gateway.emitGlobal('stats:updated', { at: new Date().toISOString() });

    return {
      ...complaint,
      permissions: this.permissions(actor, complaint),
      duplicateWarning:
        duplicatesToCreate.length > 0
          ? {
              isDuplicate: true,
              candidates: nearbyCandidates
                .filter((c) => duplicatesToCreate.some((d) => d.id === c.id))
                .map((c) => ({
                  trackingId: c.trackingId,
                  title: c.title,
                  score: duplicatesToCreate.find((d) => d.id === c.id)?.score,
                })),
            }
          : { isDuplicate: false, candidates: [] },
    };
  }

  async track(trackingId: string) {
    const complaint = await this.prisma.complaint.findFirst({
      where: { trackingId: { equals: trackingId.trim().toUpperCase(), mode: 'insensitive' } },
      select: {
        trackingId: true,
        title: true,
        description: true,
        status: true,
        priority: true,
        address: true,
        ward: true,
        latitude: true,
        longitude: true,
        createdAt: true,
        updatedAt: true,
        dueAt: true,
        resolvedAt: true,
        resolutionNote: true,
        rejectionReason: true,
        category: { select: { name: true, nameTa: true, icon: true } },
        department: { select: { name: true, nameTa: true } },
        images: { select: { url: true, kind: true }, where: { kind: 'CITIZEN' } },
        statusHistory: {
          select: {
            fromStatus: true,
            toStatus: true,
            note: true,
            createdAt: true,
          },
          orderBy: { createdAt: 'asc' },
        },
        feedback: { select: { rating: true, comment: true } },
      },
    });
    if (!complaint) throw new NotFoundException('No complaint found with that tracking ID');
    return complaint;
  }

  async nearby(lat: number, lng: number, radiusKm = 5, limit = 120) {
    const delta = radiusKm / 111;
    const complaints = await this.prisma.complaint.findMany({
      where: {
        latitude: { gte: lat - delta, lte: lat + delta },
        longitude: { gte: lng - delta * 1.2, lte: lng + delta * 1.2 },
        status: { notIn: ['REJECTED', 'DUPLICATE'] },
      },
      select: {
        id: true,
        trackingId: true,
        title: true,
        status: true,
        priority: true,
        latitude: true,
        longitude: true,
        address: true,
        ward: true,
        createdAt: true,
        category: { select: { name: true, nameTa: true, icon: true } },
      },
      take: 500,
      orderBy: { createdAt: 'desc' },
    });
    return complaints
      .map((c) => ({
        ...c,
        distanceKm: Number(haversineKm(lat, lng, c.latitude, c.longitude).toFixed(2)),
      }))
      .filter((c) => c.distanceKm <= radiusKm)
      .sort((a, b) => a.distanceKm - b.distanceKm)
      .slice(0, limit);
  }

  private async getForAction(id: string) {
    const complaint = await this.prisma.complaint.findUnique({
      where: { id },
      include: complaintInclude,
    });
    if (!complaint) throw new NotFoundException('Complaint not found');
    return complaint;
  }

  private async notifyStatusChange(
    complaint: { id: string; trackingId: string; title: string; status: ComplaintStatus; reportedById: string; departmentId: string | null; assignedWorkerId: string | null },
    title: string,
    body: string,
    type = 'COMPLAINT',
  ) {
    await this.notifications.create(complaint.reportedById, {
      title,
      body,
      type,
      link: `/citizen/complaints/${complaint.id}`,
    });
    if (complaint.assignedWorkerId) {
      await this.notifications.create(complaint.assignedWorkerId, {
        title,
        body,
        type,
        link: `/worker/tasks/${complaint.id}`,
      });
    }
    if (complaint.departmentId) {
      await this.notifications.notifyRole(
        Role.OFFICER,
        { title, body, type, link: `/officer/complaints/${complaint.id}` },
        complaint.departmentId,
      );
    }
    this.gateway.emitGlobal('complaint:updated', {
      id: complaint.id,
      trackingId: complaint.trackingId,
      status: complaint.status,
    });
    this.gateway.emitGlobal('stats:updated', { at: new Date().toISOString() });
  }

  async verify(actor: AuthUser, id: string, note?: string) {
    const complaint = await this.getForAction(id);
    if (actor.role !== Role.ADMIN) throw new ForbiddenException('Only administrators can verify complaints');
    assertTransition(complaint.status, ComplaintStatus.VERIFIED, [
      ComplaintStatus.SUBMITTED,
      ComplaintStatus.UNDER_VERIFICATION,
    ]);
    const updated = await this.prisma.$transaction(async (tx) => {
      const c = await tx.complaint.update({
        where: { id },
        data: {
          status: ComplaintStatus.VERIFIED,
          verifiedById: actor.id,
          verifiedAt: new Date(),
        },
        include: complaintInclude,
      });
      await tx.complaintStatusHistory.create({
        data: {
          complaintId: id,
          fromStatus: complaint.status,
          toStatus: ComplaintStatus.VERIFIED,
          changedById: actor.id,
          note: note || 'Complaint verified by administrator',
        },
      });
      return c;
    });
    await this.notifyStatusChange(
      updated,
      'Complaint verified',
      `${updated.trackingId} has been verified and will be assigned to a department.`,
      'SUCCESS',
    );
    await this.audit.log({ actorId: actor.id, action: 'VERIFY_COMPLAINT', entity: 'Complaint', entityId: id });
    return updated;
  }

  async reject(actor: AuthUser, id: string, dto: RejectComplaintDto) {
    const complaint = await this.getForAction(id);
    if (actor.role !== Role.ADMIN) throw new ForbiddenException('Only administrators can reject complaints');
    assertTransition(complaint.status, ComplaintStatus.REJECTED, [
      ComplaintStatus.SUBMITTED,
      ComplaintStatus.UNDER_VERIFICATION,
      ComplaintStatus.VERIFIED,
    ]);
    const updated = await this.prisma.$transaction(async (tx) => {
      const c = await tx.complaint.update({
        where: { id },
        data: { status: ComplaintStatus.REJECTED, rejectionReason: dto.reason },
        include: complaintInclude,
      });
      await tx.complaintStatusHistory.create({
        data: {
          complaintId: id,
          fromStatus: complaint.status,
          toStatus: ComplaintStatus.REJECTED,
          changedById: actor.id,
          note: dto.reason,
        },
      });
      return c;
    });
    await this.notifyStatusChange(
      updated,
      'Complaint could not be accepted',
      `${updated.trackingId}: ${dto.reason}`,
      'WARNING',
    );
    await this.audit.log({
      actorId: actor.id,
      action: 'REJECT_COMPLAINT',
      entity: 'Complaint',
      entityId: id,
      metadata: { reason: dto.reason },
    });
    return updated;
  }

  async assignDepartment(actor: AuthUser, id: string, dto: AssignDepartmentDto) {
    if (actor.role !== Role.ADMIN) throw new ForbiddenException('Only administrators can assign departments');
    const complaint = await this.getForAction(id);
    assertTransition(complaint.status, ComplaintStatus.ASSIGNED_TO_DEPARTMENT, [
      ComplaintStatus.VERIFIED,
      ComplaintStatus.REOPENED,
      ComplaintStatus.ESCALATED,
      ComplaintStatus.ON_HOLD,
    ]);
    const department = await this.prisma.department.findFirst({ where: { id: dto.departmentId, active: true } });
    if (!department) throw new BadRequestException('Department not found or inactive');
    if (dto.categoryId) {
      const category = await this.prisma.complaintCategory.findFirst({
        where: { id: dto.categoryId, departmentId: dto.departmentId },
      });
      if (!category) throw new BadRequestException('Category does not belong to the selected department');
    }
    const dueAt = dto.dueAt
      ? new Date(dto.dueAt)
      : new Date(Date.now() + (complaint.category?.slaHours || 72) * 60 * 60 * 1000);

    const updated = await this.prisma.$transaction(async (tx) => {
      const c = await tx.complaint.update({
        where: { id },
        data: {
          departmentId: dto.departmentId,
          categoryId: dto.categoryId || complaint.categoryId,
          priority: dto.priority || complaint.priority,
          dueAt,
          status: ComplaintStatus.ASSIGNED_TO_DEPARTMENT,
        },
        include: complaintInclude,
      });
      await tx.complaintStatusHistory.create({
        data: {
          complaintId: id,
          fromStatus: complaint.status,
          toStatus: ComplaintStatus.ASSIGNED_TO_DEPARTMENT,
          changedById: actor.id,
          note: dto.note || `Assigned to ${department.name}`,
        },
      });
      return c;
    });

    await this.notifications.notifyRole(
      Role.OFFICER,
      {
        title: 'Complaint assigned to your department',
        body: `${updated.trackingId} — ${updated.title} is awaiting a field worker.`,
        type: 'ASSIGNMENT',
        link: `/officer/complaints/${updated.id}`,
      },
      department.id,
    );
    await this.notifyStatusChange(
      updated,
      'Complaint assigned',
      `${updated.trackingId} has been assigned to ${department.name}.`,
    );
    await this.audit.log({
      actorId: actor.id,
      action: 'ASSIGN_DEPARTMENT',
      entity: 'Complaint',
      entityId: id,
      metadata: { departmentId: dto.departmentId },
    });
    return updated;
  }

  async assignWorker(actor: AuthUser, id: string, dto: AssignWorkerDto) {
    if (!([Role.ADMIN, Role.OFFICER] as Role[]).includes(actor.role as Role)) {
      throw new ForbiddenException('Only administrators and officers can assign workers');
    }
    const complaint = await this.getForAction(id);
    if (actor.role === Role.OFFICER && complaint.departmentId !== actor.departmentId) {
      throw new ForbiddenException('You can only assign workers within your department');
    }
    if (!complaint.departmentId) throw new BadRequestException('Assign a department before assigning a worker');

    const worker = await this.prisma.user.findFirst({
      where: { id: dto.workerId, role: Role.WORKER, status: UserStatus.ACTIVE },
    });
    if (!worker) throw new BadRequestException('Field worker not found or not active');
    if (worker.departmentId && worker.departmentId !== complaint.departmentId) {
      throw new BadRequestException('The worker belongs to a different department');
    }

    const allowed: ComplaintStatus[] = [
      ComplaintStatus.ASSIGNED_TO_DEPARTMENT,
      ComplaintStatus.ASSIGNED_TO_WORKER,
      ComplaintStatus.REOPENED,
    ];
    if (!allowed.includes(complaint.status)) {
      throw new BadRequestException(
        `Workers cannot be assigned while the complaint is ${complaint.status.replaceAll('_', ' ').toLowerCase()}`,
      );
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.complaintAssignment.updateMany({
        where: { complaintId: id, status: AssignmentStatus.ACTIVE },
        data: { status: AssignmentStatus.CANCELLED, unassignedAt: new Date() },
      });
      await tx.complaintAssignment.create({
        data: {
          complaintId: id,
          workerId: worker.id,
          assignedById: actor.id,
          departmentId: complaint.departmentId,
          note: dto.note,
        },
      });
      const status = ComplaintStatus.ASSIGNED_TO_WORKER;
      const c = await tx.complaint.update({
        where: { id },
        data: { assignedWorkerId: worker.id, status },
        include: complaintInclude,
      });
      if (complaint.status !== status) {
        await tx.complaintStatusHistory.create({
          data: {
            complaintId: id,
            fromStatus: complaint.status,
            toStatus: status,
            changedById: actor.id,
            note: dto.note || `Assigned to field worker ${worker.name}`,
          },
        });
      } else {
        await tx.complaintStatusHistory.create({
          data: {
            complaintId: id,
            fromStatus: complaint.status,
            toStatus: status,
            changedById: actor.id,
            note: dto.note || `Reassigned to field worker ${worker.name}`,
          },
        });
      }
      return c;
    });

    await this.notifications.create(worker.id, {
      title: 'New task assigned',
      body: `${updated.trackingId} — ${updated.title}. Open the task to accept it.`,
      type: 'ASSIGNMENT',
      link: `/worker/tasks/${updated.id}`,
    });
    await this.notifyStatusChange(
      updated,
      'Field worker assigned',
      `${updated.trackingId} has been assigned to ${worker.name}.`,
    );
    this.gateway.emitToDepartment(complaint.departmentId, 'task:assigned', {
      complaintId: id,
      workerId: worker.id,
    });
    await this.audit.log({
      actorId: actor.id,
      action: 'ASSIGN_WORKER',
      entity: 'Complaint',
      entityId: id,
      metadata: { workerId: worker.id },
    });
    return updated;
  }

  private async workerAction(actor: AuthUser, id: string, next: ComplaintStatus, allowedFrom: ComplaintStatus[], note: string) {
    const complaint = await this.getForAction(id);
    if (actor.role !== Role.WORKER) throw new ForbiddenException('This action is for field workers');
    if (complaint.assignedWorkerId !== actor.id) throw new ForbiddenException('This task is not assigned to you');
    assertTransition(complaint.status, next, allowedFrom);
    const updated = await this.prisma.$transaction(async (tx) => {
      const c = await tx.complaint.update({
        where: { id },
        data: { status: next },
        include: complaintInclude,
      });
      await tx.complaintStatusHistory.create({
        data: {
          complaintId: id,
          fromStatus: complaint.status,
          toStatus: next,
          changedById: actor.id,
          note,
        },
      });
      return c;
    });
    await this.notifyStatusChange(updated, 'Task updated', `${updated.trackingId} is now ${next.replaceAll('_', ' ').toLowerCase()}.`);
    await this.audit.log({
      actorId: actor.id,
      action: `WORKER_${next}`,
      entity: 'Complaint',
      entityId: id,
    });
    return updated;
  }

  accept(actor: AuthUser, id: string) {
    return this.workerAction(actor, id, ComplaintStatus.ACCEPTED, [ComplaintStatus.ASSIGNED_TO_WORKER], 'Task accepted by field worker');
  }

  start(actor: AuthUser, id: string) {
    return this.workerAction(actor, id, ComplaintStatus.IN_PROGRESS, [ComplaintStatus.ACCEPTED], 'Field work started');
  }

  async addProgress(actor: AuthUser, id: string, dto: ProgressDto) {
    const complaint = await this.getForAction(id);
    if (actor.role !== Role.WORKER) throw new ForbiddenException('This action is for field workers');
    if (complaint.assignedWorkerId !== actor.id) throw new ForbiddenException('This task is not assigned to you');
    if (!(['ACCEPTED', 'IN_PROGRESS'] as ComplaintStatus[]).includes(complaint.status)) {
      throw new BadRequestException('Start the task before adding progress updates');
    }
    const imageUrls = this.sanitizeImageUrls(dto.imageUrls);
    const updated = await this.prisma.$transaction(async (tx) => {
      if (complaint.status === ComplaintStatus.ACCEPTED) {
        await tx.complaintStatusHistory.create({
          data: {
            complaintId: id,
            fromStatus: ComplaintStatus.ACCEPTED,
            toStatus: ComplaintStatus.IN_PROGRESS,
            changedById: actor.id,
            note: 'Work started automatically with first progress update',
          },
        });
        await tx.complaint.update({ where: { id }, data: { status: ComplaintStatus.IN_PROGRESS } });
      }
      await tx.complaintProgress.create({
        data: {
          complaintId: id,
          workerId: actor.id,
          note: dto.note,
          percent: dto.percent,
        },
      });
      if (imageUrls.length) {
        await tx.complaintImage.createMany({
          data: imageUrls.map((url) => ({
            complaintId: id,
            url,
            kind: ImageKind.PROGRESS,
            uploadedById: actor.id,
          })),
        });
      }
      return tx.complaint.findUnique({ where: { id }, include: complaintInclude });
    });
    await this.notifications.create(complaint.reportedById, {
      title: 'Progress on your complaint',
      body: `${complaint.trackingId}: work is ${dto.percent}% complete — ${dto.note}`,
      type: 'PROGRESS',
      link: `/citizen/complaints/${id}`,
    });
    this.gateway.emitGlobal('complaint:progress', { complaintId: id, percent: dto.percent });
    await this.audit.log({
      actorId: actor.id,
      action: 'ADD_PROGRESS',
      entity: 'Complaint',
      entityId: id,
      metadata: { percent: dto.percent },
    });
    return updated;
  }

  async complete(actor: AuthUser, id: string, dto: CompleteWorkDto) {
    const complaint = await this.getForAction(id);
    if (actor.role !== Role.WORKER) throw new ForbiddenException('This action is for field workers');
    if (complaint.assignedWorkerId !== actor.id) throw new ForbiddenException('This task is not assigned to you');
    if (complaint.status !== ComplaintStatus.IN_PROGRESS) {
      throw new BadRequestException('Start the task before submitting completion evidence');
    }
    const imageUrls = this.sanitizeImageUrls(dto.imageUrls);
    if (!imageUrls.length) throw new BadRequestException('At least one completion photograph is required');

    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.complaintImage.createMany({
        data: imageUrls.map((url) => ({
          complaintId: id,
          url,
          kind: ImageKind.COMPLETION,
          uploadedById: actor.id,
        })),
      });
      await tx.complaintProgress.create({
        data: {
          complaintId: id,
          workerId: actor.id,
          note: `Completion submitted: ${dto.remarks}`,
          percent: 100,
        },
      });
      const c = await tx.complaint.update({
        where: { id },
        data: {
          status: ComplaintStatus.COMPLETED_PENDING_REVIEW,
          resolutionNote: dto.remarks,
        },
        include: complaintInclude,
      });
      await tx.complaintStatusHistory.create({
        data: {
          complaintId: id,
          fromStatus: ComplaintStatus.IN_PROGRESS,
          toStatus: ComplaintStatus.COMPLETED_PENDING_REVIEW,
          changedById: actor.id,
          note: `Completion evidence submitted: ${dto.remarks}`,
        },
      });
      return c;
    });

    await this.notifications.notifyRole(
      Role.OFFICER,
      {
        title: 'Completion awaiting review',
        body: `${updated.trackingId} — ${updated.title} has completion evidence for your review.`,
        type: 'REVIEW',
        link: `/officer/complaints/${updated.id}`,
      },
      updated.departmentId,
    );
    await this.notifyStatusChange(
      updated,
      'Work submitted for review',
      `${updated.trackingId}: the field worker submitted completion evidence. An officer will review it.`,
    );
    await this.audit.log({
      actorId: actor.id,
      action: 'SUBMIT_COMPLETION',
      entity: 'Complaint',
      entityId: id,
    });
    return updated;
  }

  async reviewCompletion(actor: AuthUser, id: string, dto: ReviewCompletionDto) {
    const complaint = await this.getForAction(id);
    if (!([Role.ADMIN, Role.OFFICER] as Role[]).includes(actor.role as Role)) {
      throw new ForbiddenException('Only officers and administrators can review completion');
    }
    if (actor.role === Role.OFFICER && complaint.departmentId !== actor.departmentId) {
      throw new ForbiddenException('This complaint belongs to another department');
    }
    assertTransition(complaint.status, dto.approve ? ComplaintStatus.RESOLVED : ComplaintStatus.IN_PROGRESS, [
      ComplaintStatus.COMPLETED_PENDING_REVIEW,
    ]);
    if (!dto.approve && !dto.reason) {
      throw new BadRequestException('Provide a reason when rejecting completion evidence');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      if (dto.approve) {
        await tx.complaintAssignment.updateMany({
          where: { complaintId: id, status: AssignmentStatus.ACTIVE },
          data: { status: AssignmentStatus.COMPLETED },
        });
        await tx.complaintEscalation.updateMany({
          where: { complaintId: id, resolvedAt: null },
          data: { resolvedAt: new Date() },
        });
      }
      const c = await tx.complaint.update({
        where: { id },
        data: dto.approve
          ? {
              status: ComplaintStatus.RESOLVED,
              resolvedAt: new Date(),
              resolutionNote: dto.resolutionNote || complaint.resolutionNote,
              verifiedById: actor.id,
              verifiedAt: new Date(),
            }
          : {
              status: ComplaintStatus.IN_PROGRESS,
              resolutionNote: dto.reason,
            },
        include: complaintInclude,
      });
      await tx.complaintStatusHistory.create({
        data: {
          complaintId: id,
          fromStatus: ComplaintStatus.COMPLETED_PENDING_REVIEW,
          toStatus: dto.approve ? ComplaintStatus.RESOLVED : ComplaintStatus.IN_PROGRESS,
          changedById: actor.id,
          note: dto.approve
            ? dto.resolutionNote || 'Completion evidence approved by officer'
            : `Completion rejected: ${dto.reason}`,
        },
      });
      return c;
    });

    if (dto.approve) {
      await this.notifications.create(complaint.reportedById, {
        title: 'Complaint resolved',
        body: `${updated.trackingId} has been resolved. Thank you for helping improve your community. Please share your feedback.`,
        type: 'SUCCESS',
        link: `/citizen/complaints/${id}`,
      });
      if (complaint.assignedWorkerId) {
        await this.notifications.create(complaint.assignedWorkerId, {
          title: 'Task approved',
          body: `Your completion for ${updated.trackingId} was approved.`,
          type: 'SUCCESS',
          link: `/worker/tasks/${id}`,
        });
      }
      this.gateway.emitToRole(Role.ADMIN, 'complaint:resolved', { id, trackingId: updated.trackingId });
    } else {
      if (complaint.assignedWorkerId) {
        await this.notifications.create(complaint.assignedWorkerId, {
          title: 'Completion needs more work',
          body: `${updated.trackingId}: ${dto.reason}`,
          type: 'WARNING',
          link: `/worker/tasks/${id}`,
        });
      }
      await this.notifications.create(complaint.reportedById, {
        title: 'More work required',
        body: `${updated.trackingId}: the officer requested additional work before resolution.`,
        type: 'INFO',
        link: `/citizen/complaints/${id}`,
      });
    }
    this.gateway.emitGlobal('complaint:updated', {
      id,
      trackingId: updated.trackingId,
      status: updated.status,
    });
    this.gateway.emitGlobal('stats:updated', { at: new Date().toISOString() });
    await this.audit.log({
      actorId: actor.id,
      action: dto.approve ? 'APPROVE_COMPLETION' : 'REJECT_COMPLETION',
      entity: 'Complaint',
      entityId: id,
      metadata: { reason: dto.reason },
    });
    return updated;
  }

  async reopen(actor: AuthUser, id: string, dto: ReopenComplaintDto) {
    const complaint = await this.getForAction(id);
    if (actor.role !== Role.CITIZEN || complaint.reportedById !== actor.id) {
      throw new ForbiddenException('Only the citizen who reported this issue can reopen it');
    }
    assertTransition(complaint.status, ComplaintStatus.REOPENED, [
      ComplaintStatus.RESOLVED,
      ComplaintStatus.REJECTED,
      ComplaintStatus.DUPLICATE,
    ]);
    const updated = await this.prisma.$transaction(async (tx) => {
      const c = await tx.complaint.update({
        where: { id },
        data: {
          status: ComplaintStatus.REOPENED,
          resolvedAt: null,
          isDuplicate: false,
        },
        include: complaintInclude,
      });
      await tx.complaintStatusHistory.create({
        data: {
          complaintId: id,
          fromStatus: complaint.status,
          toStatus: ComplaintStatus.REOPENED,
          changedById: actor.id,
          note: dto.reason,
        },
      });
      return c;
    });
    await this.notifications.notifyRole(Role.ADMIN, {
      title: 'Complaint reopened',
      body: `${updated.trackingId} — ${updated.title} was reopened by the citizen: ${dto.reason}`,
      type: 'WARNING',
      link: `/admin/complaints/${id}`,
    });
    await this.notifyStatusChange(updated, 'Complaint reopened', `${updated.trackingId} has been reopened for review.`);
    await this.audit.log({
      actorId: actor.id,
      action: 'REOPEN_COMPLAINT',
      entity: 'Complaint',
      entityId: id,
      metadata: { reason: dto.reason },
    });
    return updated;
  }

  async escalate(actor: AuthUser, id: string, dto: EscalateComplaintDto) {
    const complaint = await this.getForAction(id);
    if (!([Role.ADMIN, Role.OFFICER] as Role[]).includes(actor.role as Role)) {
      throw new ForbiddenException('Only officers and administrators can escalate');
    }
    if (actor.role === Role.OFFICER && complaint.departmentId !== actor.departmentId) {
      throw new ForbiddenException('This complaint belongs to another department');
    }
    assertTransition(complaint.status, ComplaintStatus.ESCALATED, [
      ComplaintStatus.ASSIGNED_TO_DEPARTMENT,
      ComplaintStatus.ASSIGNED_TO_WORKER,
      ComplaintStatus.ACCEPTED,
      ComplaintStatus.IN_PROGRESS,
      ComplaintStatus.ON_HOLD,
    ]);
    const updated = await this.prisma.$transaction(async (tx) => {
      const c = await tx.complaint.update({
        where: { id },
        data: { status: ComplaintStatus.ESCALATED },
        include: complaintInclude,
      });
      await tx.complaintStatusHistory.create({
        data: {
          complaintId: id,
          fromStatus: complaint.status,
          toStatus: ComplaintStatus.ESCALATED,
          changedById: actor.id,
          note: dto.reason,
        },
      });
      const previous = await tx.complaintEscalation.count({ where: { complaintId: id } });
      await tx.complaintEscalation.create({
        data: {
          complaintId: id,
          escalatedById: actor.id,
          level: previous + 1,
          reason: dto.reason,
        },
      });
      return c;
    });
    await this.notifications.notifyRole(Role.ADMIN, {
      title: 'Complaint escalated',
      body: `${updated.trackingId} — ${updated.title}: ${dto.reason}`,
      type: 'WARNING',
      link: `/admin/complaints/${id}`,
    });
    await this.notifyStatusChange(updated, 'Complaint escalated', `${updated.trackingId} has been escalated for attention.`);
    await this.audit.log({
      actorId: actor.id,
      action: 'ESCALATE_COMPLAINT',
      entity: 'Complaint',
      entityId: id,
      metadata: { reason: dto.reason },
    });
    return updated;
  }

  async hold(actor: AuthUser, id: string, dto: { reason: string }) {
    const complaint = await this.getForAction(id);
    if (!([Role.ADMIN, Role.OFFICER] as Role[]).includes(actor.role as Role)) {
      throw new ForbiddenException('Only officers and administrators can place a complaint on hold');
    }
    if (actor.role === Role.OFFICER && complaint.departmentId !== actor.departmentId) {
      throw new ForbiddenException('This complaint belongs to another department');
    }
    assertTransition(complaint.status, ComplaintStatus.ON_HOLD, [
      ComplaintStatus.ASSIGNED_TO_DEPARTMENT,
      ComplaintStatus.ASSIGNED_TO_WORKER,
      ComplaintStatus.ACCEPTED,
      ComplaintStatus.IN_PROGRESS,
    ]);
    const updated = await this.prisma.$transaction(async (tx) => {
      const c = await tx.complaint.update({
        where: { id },
        data: { status: ComplaintStatus.ON_HOLD },
        include: complaintInclude,
      });
      await tx.complaintStatusHistory.create({
        data: {
          complaintId: id,
          fromStatus: complaint.status,
          toStatus: ComplaintStatus.ON_HOLD,
          changedById: actor.id,
          note: dto.reason,
        },
      });
      return c;
    });
    await this.notifyStatusChange(updated, 'Complaint placed on hold', `${updated.trackingId}: ${dto.reason}`, 'INFO');
    await this.audit.log({
      actorId: actor.id,
      action: 'HOLD_COMPLAINT',
      entity: 'Complaint',
      entityId: id,
      metadata: { reason: dto.reason },
    });
    return updated;
  }

  async feedback(actor: AuthUser, id: string, dto: FeedbackDto) {
    const complaint = await this.getForAction(id);
    if (actor.role !== Role.CITIZEN || complaint.reportedById !== actor.id) {
      throw new ForbiddenException('Only the reporter can give feedback');
    }
    if (complaint.status !== ComplaintStatus.RESOLVED) {
      throw new BadRequestException('Feedback can be submitted after the complaint is resolved');
    }
    const feedback = await this.prisma.complaintFeedback.upsert({
      where: { complaintId: id },
      update: { rating: dto.rating, comment: dto.comment },
      create: {
        complaintId: id,
        rating: dto.rating,
        comment: dto.comment,
        createdById: actor.id,
      },
    });
    await this.audit.log({
      actorId: actor.id,
      action: 'SUBMIT_FEEDBACK',
      entity: 'ComplaintFeedback',
      entityId: feedback.id,
      metadata: { rating: dto.rating },
    });
    return feedback;
  }

  async reviewDuplicate(actor: AuthUser, id: string, duplicateId: string, dto: DuplicateReviewDto) {
    if (actor.role !== Role.ADMIN) throw new ForbiddenException('Only administrators can review duplicates');
    const complaint = await this.getForAction(id);
    const duplicate = await this.prisma.complaintDuplicate.findFirst({
      where: { id: duplicateId, complaintId: id },
    });
    if (!duplicate) throw new NotFoundException('Duplicate suggestion not found');

    if (dto.decision === 'CONFIRM') {
      if (!([ComplaintStatus.SUBMITTED, ComplaintStatus.UNDER_VERIFICATION, ComplaintStatus.VERIFIED] as ComplaintStatus[]).includes(complaint.status)) {
        throw new BadRequestException('Duplicates can only be confirmed before the complaint is assigned');
      }
      assertTransition(complaint.status, ComplaintStatus.DUPLICATE, [
        ComplaintStatus.SUBMITTED,
        ComplaintStatus.UNDER_VERIFICATION,
        ComplaintStatus.VERIFIED,
      ]);
      await this.prisma.$transaction([
        this.prisma.complaintDuplicate.update({
          where: { id: duplicate.id },
          data: { status: 'CONFIRMED', reviewedById: actor.id },
        }),
        this.prisma.complaint.update({
          where: { id },
          data: { status: ComplaintStatus.DUPLICATE, isDuplicate: true },
        }),
        this.prisma.complaintStatusHistory.create({
          data: {
            complaintId: id,
            fromStatus: complaint.status,
            toStatus: ComplaintStatus.DUPLICATE,
            changedById: actor.id,
            note: dto.note || `Confirmed duplicate of ${duplicate.duplicateOfId}`,
          },
        }),
      ]);
      await this.notifications.create(complaint.reportedById, {
        title: 'Complaint marked as duplicate',
        body: `${complaint.trackingId} matches an existing complaint. ${dto.note || 'Open the complaint to see the linked report.'}`,
        type: 'WARNING',
        link: `/citizen/complaints/${id}`,
      });
    } else {
      await this.prisma.complaintDuplicate.update({
        where: { id: duplicate.id },
        data: { status: 'DISMISSED', reviewedById: actor.id },
      });
      const remaining = await this.prisma.complaintDuplicate.count({
        where: { complaintId: id, status: 'CONFIRMED' },
      });
      if (!remaining) {
        await this.prisma.complaint.update({ where: { id }, data: { isDuplicate: false } });
      }
    }
    await this.audit.log({
      actorId: actor.id,
      action: dto.decision === 'CONFIRM' ? 'CONFIRM_DUPLICATE' : 'DISMISS_DUPLICATE',
      entity: 'ComplaintDuplicate',
      entityId: duplicateId,
      metadata: { complaintId: id, note: dto.note },
    });
    return this.findOne(actor, id);
  }

  async advanceStatus(actor: AuthUser, id: string, dto: GenericStatusDto) {
    if (actor.role !== Role.ADMIN) throw new ForbiddenException('Only administrators can override status');
    const complaint = await this.getForAction(id);
    assertTransition(complaint.status, dto.status);
    const updated = await this.prisma.$transaction(async (tx) => {
      const c = await tx.complaint.update({
        where: { id },
        data: {
          status: dto.status,
          ...(dto.status === ComplaintStatus.RESOLVED ? { resolvedAt: new Date() } : {}),
        },
        include: complaintInclude,
      });
      await tx.complaintStatusHistory.create({
        data: {
          complaintId: id,
          fromStatus: complaint.status,
          toStatus: dto.status,
          changedById: actor.id,
          note: dto.note || 'Status updated by administrator',
        },
      });
      if (dto.status === ComplaintStatus.RESOLVED) {
        await tx.complaintEscalation.updateMany({
          where: { complaintId: id, resolvedAt: null },
          data: { resolvedAt: new Date() },
        });
      }
      return c;
    });
    await this.notifyStatusChange(updated, 'Complaint status updated', `${updated.trackingId} is now ${dto.status.replaceAll('_', ' ').toLowerCase()}.`);
    await this.audit.log({
      actorId: actor.id,
      action: 'ADVANCE_STATUS',
      entity: 'Complaint',
      entityId: id,
      metadata: { from: complaint.status, to: dto.status },
    });
    return updated;
  }
}
