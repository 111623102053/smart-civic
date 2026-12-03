import { ForbiddenException, Injectable } from '@nestjs/common';
import { ComplaintStatus, Prisma, Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AiService } from '../ai/ai.service';
import { AuthUser } from '../common/decorators/current-user.decorator';
import { ACTIVE_STATUSES } from '../common/complaint-state';
import { csvEscape } from '../common/utils';

const STATUS_LABELS = {
  SUBMITTED: 'Submitted',
  UNDER_VERIFICATION: 'Under verification',
  VERIFIED: 'Verified',
  ASSIGNED_TO_DEPARTMENT: 'Assigned to department',
  ASSIGNED_TO_WORKER: 'Assigned to worker',
  ACCEPTED: 'Accepted',
  IN_PROGRESS: 'In progress',
  COMPLETED_PENDING_REVIEW: 'Awaiting review',
  RESOLVED: 'Resolved',
  REJECTED: 'Rejected',
  REOPENED: 'Reopened',
  ESCALATED: 'Escalated',
  ON_HOLD: 'On hold',
  DUPLICATE: 'Duplicate',
};

@Injectable()
export class AnalyticsService {
  constructor(
    private prisma: PrismaService,
    private ai: AiService,
  ) {}

  private scopeWhere(actor?: AuthUser): Prisma.ComplaintWhereInput {
    if (!actor || actor.role === Role.ADMIN) return {};
    if (actor.role === Role.CITIZEN) return { reportedById: actor.id };
    if (actor.role === Role.OFFICER) return actor.departmentId ? { departmentId: actor.departmentId } : { id: '__none__' };
    if (actor.role === Role.WORKER) {
      return { OR: [{ assignedWorkerId: actor.id }, { assignments: { some: { workerId: actor.id } } }] };
    }
    return { id: '__none__' };
  }

  private async loadData(where: Prisma.ComplaintWhereInput) {
    const [complaints, categories, departments, workers] = await Promise.all([
      this.prisma.complaint.findMany({
        where,
        select: {
          id: true,
          trackingId: true,
          title: true,
          status: true,
          priority: true,
          categoryId: true,
          departmentId: true,
          assignedWorkerId: true,
          latitude: true,
          longitude: true,
          address: true,
          ward: true,
          createdAt: true,
          resolvedAt: true,
          dueAt: true,
          feedback: { select: { rating: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.complaintCategory.findMany({
        select: { id: true, name: true, nameTa: true, code: true, icon: true },
      }),
      this.prisma.department.findMany({
        select: { id: true, name: true, nameTa: true, code: true },
      }),
      this.prisma.user.findMany({
        where: { role: Role.WORKER },
        select: { id: true, name: true, employeeId: true, departmentId: true },
      }),
    ]);
    return { complaints, categories, departments, workers };
  }

  private buildStats(data: Awaited<ReturnType<AnalyticsService['loadData']>>, months = 12) {
    const { complaints, categories, departments, workers } = data;
    const now = Date.now();
    const categoryMap = new Map(categories.map((c) => [c.id, c]));
    const departmentMap = new Map(departments.map((d) => [d.id, d]));
    const workerMap = new Map(workers.map((w) => [w.id, w]));

    const total = complaints.length;
    const resolvedList = complaints.filter((c) => c.status === ComplaintStatus.RESOLVED);
    const resolved = resolvedList.length;
    const pendingStatuses: ComplaintStatus[] = [
      ComplaintStatus.SUBMITTED,
      ComplaintStatus.UNDER_VERIFICATION,
      ComplaintStatus.VERIFIED,
      ComplaintStatus.ASSIGNED_TO_DEPARTMENT,
      ComplaintStatus.ASSIGNED_TO_WORKER,
      ComplaintStatus.ACCEPTED,
      ComplaintStatus.REOPENED,
      ComplaintStatus.ESCALATED,
      ComplaintStatus.ON_HOLD,
    ];
    const pending = complaints.filter((c) => pendingStatuses.includes(c.status)).length;
    const inProgress = complaints.filter((c) =>
      ([ComplaintStatus.IN_PROGRESS, ComplaintStatus.ACCEPTED, ComplaintStatus.ASSIGNED_TO_WORKER] as ComplaintStatus[]).includes(c.status),
    ).length;
    const awaitingReview = complaints.filter((c) => c.status === ComplaintStatus.COMPLETED_PENDING_REVIEW).length;
    const rejected = complaints.filter((c) => c.status === ComplaintStatus.REJECTED).length;
    const duplicates = complaints.filter((c) => c.status === ComplaintStatus.DUPLICATE).length;
    const escalated = complaints.filter((c) => c.status === ComplaintStatus.ESCALATED).length;
    const overdue = complaints.filter(
      (c) => c.dueAt && new Date(c.dueAt).getTime() < now && ACTIVE_STATUSES.includes(c.status),
    ).length;
    const avgResolutionHours = resolvedList.length
      ? Number(
          (
            resolvedList.reduce(
              (sum, c) => sum + (new Date(c.resolvedAt || c.createdAt).getTime() - new Date(c.createdAt).getTime()),
              0,
            ) /
            resolvedList.length /
            3_600_000
          ).toFixed(1),
        )
      : 0;

    const statusCounts: Record<string, number> = {};
    for (const status of Object.values(ComplaintStatus)) statusCounts[status] = 0;
    for (const c of complaints) statusCounts[c.status] += 1;
    const statusDistribution = Object.entries(statusCounts)
      .filter(([, count]) => count > 0)
      .map(([status, count]) => ({ status, label: STATUS_LABELS[status as ComplaintStatus], count }));

    const priorityCounts: Record<string, number> = { LOW: 0, MEDIUM: 0, HIGH: 0, CRITICAL: 0 };
    for (const c of complaints) priorityCounts[c.priority] += 1;
    const priorityDistribution = Object.entries(priorityCounts).map(([priority, count]) => ({ priority, count }));

    const categoryStats = [...new Set(complaints.map((c) => c.categoryId))]
      .map((id) => {
        const cat = categoryMap.get(id);
        const items = complaints.filter((c) => c.categoryId === id);
        return {
          id,
          code: cat?.code,
          name: cat?.name || 'Uncategorised',
          nameTa: cat?.nameTa || cat?.name || 'வகைப்படுத்தப்படவில்லை',
          icon: cat?.icon,
          count: items.length,
          resolved: items.filter((c) => c.status === ComplaintStatus.RESOLVED).length,
        };
      })
      .sort((a, b) => b.count - a.count);

    const departmentStats = departments
      .map((dept) => {
        const items = complaints.filter((c) => c.departmentId === dept.id);
        const deptResolved = items.filter((c) => c.status === ComplaintStatus.RESOLVED);
        const deptAvg = deptResolved.length
          ? Number(
              (
                deptResolved.reduce(
                  (sum, c) =>
                    sum + (new Date(c.resolvedAt || c.createdAt).getTime() - new Date(c.createdAt).getTime()),
                  0,
                ) /
                deptResolved.length /
                3_600_000
              ).toFixed(1),
            )
          : 0;
        return {
          id: dept.id,
          name: dept.name,
          nameTa: dept.nameTa,
          code: dept.code,
          total: items.length,
          resolved: deptResolved.length,
          pending: items.filter((c) => pendingStatuses.includes(c.status)).length,
          inProgress: items.filter((c) =>
            ([ComplaintStatus.IN_PROGRESS, ComplaintStatus.ASSIGNED_TO_WORKER, ComplaintStatus.ACCEPTED] as ComplaintStatus[]).includes(c.status),
          ).length,
          overdue: items.filter(
            (c) => c.dueAt && new Date(c.dueAt).getTime() < now && ACTIVE_STATUSES.includes(c.status),
          ).length,
          avgResolutionHours: deptAvg,
          resolutionRate: items.length ? Number(((deptResolved.length / items.length) * 100).toFixed(1)) : 0,
        };
      })
      .filter((d) => d.total > 0)
      .sort((a, b) => b.total - a.total);

    const monthKeys: string[] = [];
    const cursor = new Date();
    cursor.setDate(1);
    for (let i = months - 1; i >= 0; i -= 1) {
      const d = new Date(cursor.getFullYear(), cursor.getMonth() - i, 1);
      monthKeys.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
    }
    const monthlyTrend = monthKeys.map((key) => {
      const created = complaints.filter((c) => c.createdAt.toISOString().slice(0, 7) === key);
      const done = complaints.filter((c) => c.resolvedAt && c.resolvedAt.toISOString().slice(0, 7) === key);
      const [year, month] = key.split('-').map(Number);
      const label = new Date(year, month - 1, 1).toLocaleDateString('en', { month: 'short', year: '2-digit' });
      return { month: key, label, complaints: created.length, resolved: done.length };
    });

    const hotspotBuckets = new Map<string, { lat: number; lng: number; count: number; ward?: string }>();
    for (const c of complaints) {
      if (!c.latitude || !c.longitude) continue;
      const lat = Number(c.latitude.toFixed(2));
      const lng = Number(c.longitude.toFixed(2));
      const key = `${lat},${lng}`;
      const existing = hotspotBuckets.get(key);
      if (existing) existing.count += 1;
      else hotspotBuckets.set(key, { lat, lng, count: 1, ward: c.ward || undefined });
    }
    const hotspots = [...hotspotBuckets.values()].sort((a, b) => b.count - a.count).slice(0, 20);

    const workerStats = workers
      .map((w) => {
        const items = complaints.filter((c) => c.assignedWorkerId === w.id);
        const ratings = items.map((c) => c.feedback?.rating).filter((r): r is number => typeof r === 'number');
        return {
          id: w.id,
          name: w.name,
          employeeId: w.employeeId,
          departmentId: w.departmentId,
          tasks: items.length,
          resolved: items.filter((c) => c.status === ComplaintStatus.RESOLVED).length,
          active: items.filter((c) =>
            ([
              ComplaintStatus.ASSIGNED_TO_WORKER,
              ComplaintStatus.ACCEPTED,
              ComplaintStatus.IN_PROGRESS,
              ComplaintStatus.COMPLETED_PENDING_REVIEW,
            ] as ComplaintStatus[]).includes(c.status),
          ).length,
          overdue: items.filter(
            (c) => c.dueAt && new Date(c.dueAt).getTime() < now && ACTIVE_STATUSES.includes(c.status),
          ).length,
          rating: ratings.length ? Number((ratings.reduce((a, b) => a + b, 0) / ratings.length).toFixed(1)) : null,
        };
      })
      .filter((w) => w.tasks > 0)
      .sort((a, b) => b.resolved - a.resolved || b.tasks - a.tasks)
      .slice(0, 10);

    const recent = complaints.slice(0, 8).map((c) => ({
      id: c.id,
      trackingId: c.trackingId,
      title: c.title,
      status: c.status,
      priority: c.priority,
      category: categoryMap.get(c.categoryId)
        ? {
            name: categoryMap.get(c.categoryId)!.name,
            nameTa: categoryMap.get(c.categoryId)!.nameTa,
            icon: categoryMap.get(c.categoryId)!.icon,
          }
        : null,
      department: c.departmentId ? departmentMap.get(c.departmentId)?.name : null,
      ward: c.ward,
      createdAt: c.createdAt,
      resolvedAt: c.resolvedAt,
    }));

    return {
      totals: {
        total,
        resolved,
        pending,
        inProgress,
        awaitingReview,
        rejected,
        duplicates,
        escalated,
        overdue,
        resolutionRate: total ? Number(((resolved / total) * 100).toFixed(1)) : 0,
        avgResolutionHours,
        active: total - resolved - rejected - duplicates,
      },
      statusCounts,
      statusDistribution,
      priorityDistribution,
      categoryStats,
      departmentStats,
      monthlyTrend,
      hotspots,
      topWorkers: workerStats,
      recent,
      updatedAt: new Date().toISOString(),
    };
  }

  async publicDashboard() {
    const data = await this.loadData({});
    const stats = this.buildStats(data);
    return {
      ...stats,
      recent: stats.recent.map(({ id, ...rest }) => rest),
      topWorkers: undefined,
    };
  }

  async overview(actor: AuthUser) {
    const data = await this.loadData(this.scopeWhere(actor));
    const stats = this.buildStats(data);
    return {
      ...stats,
      role: actor.role,
      topWorkers: actor.role === Role.CITIZEN || actor.role === Role.WORKER ? [] : stats.topWorkers,
    };
  }

  async departments(actor: AuthUser) {
    const data = await this.loadData(this.scopeWhere(actor));
    return this.buildStats(data).departmentStats;
  }

  async hotspots() {
    const data = await this.loadData({});
    return this.buildStats(data).hotspots;
  }

  async insights(actor: AuthUser, language = 'en') {
    if (!([Role.ADMIN, Role.OFFICER] as Role[]).includes(actor.role as Role)) {
      throw new ForbiddenException('AI insights are available to administrators and officers');
    }
    const stats = await this.overview(actor);
    const narrative = await this.ai.narrative(
      {
        total: stats.totals.total,
        resolved: stats.totals.resolved,
        pending: stats.totals.pending,
        overdue: stats.totals.overdue,
        avgResolutionHours: stats.totals.avgResolutionHours,
      },
      language,
    );
    return { narrative, generatedAt: new Date().toISOString() };
  }

  async exportCsv(actor: AuthUser) {
    if (!([Role.ADMIN, Role.OFFICER] as Role[]).includes(actor.role as Role)) {
      throw new ForbiddenException('Export is available to administrators and officers');
    }
    const where = this.scopeWhere(actor);
    const complaints = await this.prisma.complaint.findMany({
      where,
      include: {
        category: { select: { name: true } },
        department: { select: { name: true } },
        reportedBy: { select: { name: true, email: true, phone: true } },
        assignedWorker: { select: { name: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
    const header = [
      'Tracking ID',
      'Title',
      'Category',
      'Department',
      'Status',
      'Priority',
      'Citizen',
      'Citizen phone',
      'Field worker',
      'Ward',
      'Address',
      'Latitude',
      'Longitude',
      'Created at',
      'Due at',
      'Resolved at',
      'Overdue',
      'Resolution hours',
    ];
    const rows = complaints.map((c) => {
      const resolvedHours = c.resolvedAt
        ? ((new Date(c.resolvedAt).getTime() - new Date(c.createdAt).getTime()) / 3_600_000).toFixed(1)
        : '';
      const overdue =
        c.dueAt && new Date(c.dueAt).getTime() < Date.now() && ACTIVE_STATUSES.includes(c.status) ? 'YES' : 'NO';
      return [
        c.trackingId,
        c.title,
        c.category?.name,
        c.department?.name,
        c.status,
        c.priority,
        c.reportedBy?.name,
        c.reportedBy?.phone,
        c.assignedWorker?.name,
        c.ward,
        c.address,
        c.latitude,
        c.longitude,
        c.createdAt.toISOString(),
        c.dueAt?.toISOString(),
        c.resolvedAt?.toISOString(),
        overdue,
        resolvedHours,
      ].map(csvEscape);
    });
    return {
      filename: `smart-civic-complaints-${new Date().toISOString().slice(0, 10)}.csv`,
      csv: [header.join(','), ...rows.map((r) => r.join(','))].join('\r\n'),
    };
  }
}
