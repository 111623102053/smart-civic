import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  Clock3,
  Users,
  Wrench,
} from 'lucide-react';
import { analyticsApi, complaintsApi, usersApi } from '../../lib/api';
import { StatCard } from '../../components/StatCard';
import { StatusDonut, TrendChart } from '../../components/Charts';
import { ComplaintCard } from '../../components/ComplaintCard';
import { StatusBadge } from '../../components/Badges';
import { Avatar } from '../../components/Avatar';
import { Button } from '../../components/ui/button';
import { Progress, Skeleton } from '../../components/ui/feedback';
import { compactNumber, timeAgo } from '../../lib/utils';

export default function OfficerDashboard() {
  const { t, i18n } = useTranslation();
  const isTa = i18n.language === 'ta';

  const { data: analytics, isLoading } = useQuery({
    queryKey: ['analytics', 'overview', 'officer'],
    queryFn: analyticsApi.overview,
  });
  const { data: reviewQueue, isLoading: loadingReview } = useQuery({
    queryKey: ['complaints', 'officer-review'],
    queryFn: () => complaintsApi.list({ status: 'COMPLETED_PENDING_REVIEW', limit: 4 }),
  });
  const { data: active, isLoading: loadingActive } = useQuery({
    queryKey: ['complaints', 'officer-active'],
    queryFn: () => complaintsApi.list({ limit: 6, sort: 'priority', order: 'desc' }),
  });
  const { data: workers = [], isLoading: loadingWorkers } = useQuery({
    queryKey: ['workers', 'officer-dashboard'],
    queryFn: () => usersApi.workers(),
  });

  const totals = analytics?.totals;

  return (
    <div>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-civic-600">{t('nav.overview')}</p>
          <h1 className="mt-1 font-display text-2xl font-extrabold tracking-tight sm:text-3xl">{t('dashboard.officerSubtitle')}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{t('analytics.updated', { time: timeAgo(analytics?.updatedAt) })}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            to="/officer/complaints"
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-border bg-white px-4 text-sm font-semibold text-foreground/75 hover:border-civic-300"
          >
            <ClipboardList className="h-4 w-4" /> {t('nav.complaints')}
          </Link>
          <Link
            to="/officer/complaints?status=COMPLETED_PENDING_REVIEW"
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-civic-700 px-4 text-sm font-semibold text-white hover:bg-civic-800"
          >
            <ClipboardCheck className="h-4 w-4" /> {t('dashboard.reviewQueue')}
          </Link>
        </div>
      </div>

      <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label={t('dashboard.totalComplaints')} value={isLoading ? '—' : compactNumber(totals?.total || 0)} icon={<ClipboardList className="h-5 w-5" />} />
        <StatCard label={t('dashboard.inProgress')} value={isLoading ? '—' : totals?.inProgress || 0} icon={<Clock3 className="h-5 w-5" />} tone="info" />
        <StatCard label={t('dashboard.awaitingReview')} value={isLoading ? '—' : totals?.awaitingReview || 0} icon={<ClipboardCheck className="h-5 w-5" />} tone="warning" />
        <StatCard label={t('dashboard.overdue')} value={isLoading ? '—' : totals?.overdue || 0} icon={<AlertTriangle className="h-5 w-5" />} tone="danger" />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[1.5fr_1fr]">
        <div className="surface p-4 sm:p-5">
          <h2 className="mb-3 text-base font-bold">{t('dashboard.monthlyTrend')}</h2>
          {isLoading ? <Skeleton className="h-[260px] w-full" /> : <TrendChart data={analytics?.monthlyTrend || []} />}
        </div>
        <div className="surface p-4 sm:p-5">
          <h2 className="mb-3 text-base font-bold">{t('analytics.byStatus')}</h2>
          {isLoading ? <Skeleton className="h-[252px] w-full" /> : <StatusDonut data={analytics?.statusDistribution || []} />}
        </div>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <div className="surface p-4 sm:p-5 xl:col-span-2">
          <div className="mb-3 flex items-end justify-between gap-2">
            <h2 className="text-base font-bold">{t('dashboard.active')}</h2>
            <Link to="/officer/complaints" className="text-xs font-semibold text-civic-700 hover:underline">
              {t('common.viewAll')}
            </Link>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {loadingActive && Array.from({ length: 4 }).map((_, index) => <Skeleton key={index} className="h-44 w-full rounded-2xl" />)}
            {active?.data.slice(0, 4).map((complaint) => (
              <ComplaintCard key={complaint.id} complaint={complaint} to={`/officer/complaints/${complaint.id}`} compact showCitizen />
            ))}
          </div>
        </div>

        <div className="space-y-4">
          <div className="surface p-4 sm:p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-base font-bold">{t('dashboard.reviewQueue')}</h2>
              <span className="chip bg-orange-50 text-orange-700">{reviewQueue?.meta.total ?? 0}</span>
            </div>
            <div className="space-y-2">
              {loadingReview && Array.from({ length: 3 }).map((_, index) => <Skeleton key={index} className="h-14 w-full" />)}
              {reviewQueue?.data.map((complaint) => (
                <Link key={complaint.id} to={`/officer/complaints/${complaint.id}`} className="block rounded-xl border border-orange-100 bg-orange-50/40 p-2.5">
                  <p className="text-[10px] font-bold uppercase tracking-wide text-orange-700">{complaint.trackingId}</p>
                  <p className="line-clamp-1 text-xs font-semibold">{complaint.title}</p>
                  <p className="text-[10px] text-muted-foreground">{timeAgo(complaint.updatedAt)}</p>
                </Link>
              ))}
              {!loadingReview && reviewQueue?.data.length === 0 && (
                <p className="rounded-xl border border-dashed border-border px-3 py-5 text-center text-xs text-muted-foreground">{t('common.noData')}</p>
              )}
            </div>
          </div>

          <div className="surface p-4 sm:p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-base font-bold">{t('nav.workers')}</h2>
              <Link to="/officer/workers" className="text-xs font-semibold text-civic-700 hover:underline">
                {t('common.viewAll')}
              </Link>
            </div>
            <div className="space-y-2.5">
              {loadingWorkers && Array.from({ length: 3 }).map((_, index) => <Skeleton key={index} className="h-10 w-full" />)}
              {workers.slice(0, 4).map((worker) => (
                <div key={worker.id} className="flex items-center gap-2.5">
                  <Avatar name={worker.name} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold">{worker.name}</p>
                    <p className="truncate text-[10px] text-muted-foreground">{worker.zone || worker.employeeId || '—'}</p>
                  </div>
                  <span className="chip bg-muted py-0 text-[9px] text-muted-foreground">{t(`roles.${worker.role}`)}</span>
                </div>
              ))}
              {!loadingWorkers && workers.length === 0 && (
                <p className="rounded-xl border border-dashed border-border px-3 py-5 text-center text-xs text-muted-foreground">{t('common.noData')}</p>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <div className="surface p-4 sm:p-5">
          <h2 className="mb-3 text-base font-bold">{t('dashboard.departmentPerformance')}</h2>
          <div className="space-y-3">
            {analytics?.departmentStats.slice(0, 5).map((department) => (
              <div key={department.id}>
                <div className="mb-1 flex items-center justify-between gap-2 text-xs">
                  <p className="truncate font-semibold text-foreground/80">{isTa ? department.nameTa : department.name}</p>
                  <span className="shrink-0 font-bold text-civic-700">{department.resolutionRate}%</span>
                </div>
                <Progress value={department.resolutionRate} />
              </div>
            ))}
          </div>
        </div>
        <div className="surface p-4 sm:p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-base font-bold">{t('dashboard.slas')}</h2>
            <Wrench className="h-4 w-4 text-civic-600" />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-xl bg-emerald-50 p-3 text-emerald-800">
              <CheckCircle2 className="h-4 w-4" />
              <p className="mt-1 font-display text-xl font-extrabold">{totals?.resolutionRate ?? 0}%</p>
              <p className="text-[10px] font-medium">{t('dashboard.completionRate')}</p>
            </div>
            <div className="rounded-xl bg-amber-50 p-3 text-amber-800">
              <Clock3 className="h-4 w-4" />
              <p className="mt-1 font-display text-xl font-extrabold">{totals?.avgResolutionHours ?? 0}h</p>
              <p className="text-[10px] font-medium">{t('dashboard.avgResolution')}</p>
            </div>
            <div className="rounded-xl bg-sky-50 p-3 text-sky-800">
              <Users className="h-4 w-4" />
              <p className="mt-1 font-display text-xl font-extrabold">{workers.length}</p>
              <p className="text-[10px] font-medium">{t('nav.workers')}</p>
            </div>
            <div className="rounded-xl bg-rose-50 p-3 text-rose-800">
              <AlertTriangle className="h-4 w-4" />
              <p className="mt-1 font-display text-xl font-extrabold">{totals?.overdue ?? 0}</p>
              <p className="text-[10px] font-medium">{t('dashboard.overdue')}</p>
            </div>
          </div>
          <Link to="/officer/analytics" className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-civic-700 hover:underline">
            {t('nav.analytics')} <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>
    </div>
  );
}
