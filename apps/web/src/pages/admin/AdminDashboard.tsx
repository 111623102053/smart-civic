import { Link } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import {
  AlertTriangle,
  ArrowRight,
  BrainCircuit,
  CheckCircle2,
  ClipboardList,
  Clock3,
  FileSearch,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  TrendingUp,
  Users,
} from 'lucide-react';
import { analyticsApi, complaintsApi, usersApi } from '../../lib/api';
import { StatCard } from '../../components/StatCard';
import { CategoryChart, StatusDonut, TrendChart } from '../../components/Charts';
import { StatusBadge } from '../../components/Badges';
import { ComplaintCard } from '../../components/ComplaintCard';
import { Progress, Skeleton } from '../../components/ui/feedback';
import { Button } from '../../components/ui/button';
import { compactNumber, formatDate, timeAgo } from '../../lib/utils';
import { useState } from 'react';

export default function AdminDashboard() {
  const { t, i18n } = useTranslation();
  const isTa = i18n.language === 'ta';
  const [narrative, setNarrative] = useState<string | null>(null);

  const { data: analytics, isLoading } = useQuery({
    queryKey: ['analytics', 'overview', 'admin'],
    queryFn: analyticsApi.overview,
  });
  const { data: userStats } = useQuery({ queryKey: ['user-stats'], queryFn: usersApi.stats });
  const { data: pending } = useQuery({
    queryKey: ['users', 'pending-dashboard'],
    queryFn: () => usersApi.list({ status: 'PENDING', limit: 5 }),
  });
  const { data: reviewQueue, isLoading: loadingReview } = useQuery({
    queryKey: ['complaints', 'review-dashboard'],
    queryFn: () => complaintsApi.list({ status: 'COMPLETED_PENDING_REVIEW', limit: 4, sort: 'createdAt', order: 'asc' }),
  });
  const { data: escalated } = useQuery({
    queryKey: ['complaints', 'escalated-dashboard'],
    queryFn: () => complaintsApi.list({ status: 'ESCALATED', limit: 4 }),
  });
  const { data: recent, isLoading: loadingRecent } = useQuery({
    queryKey: ['complaints', 'admin-recent'],
    queryFn: () => complaintsApi.list({ limit: 5, sort: 'createdAt', order: 'desc' }),
  });

  const insights = useMutation({
    mutationFn: () => analyticsApi.insights(i18n.language === 'ta' ? 'ta' : 'en'),
    onSuccess: (data) => setNarrative(data.narrative),
  });

  const totals = analytics?.totals;

  return (
    <div>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-civic-600">{t('nav.overview')}</p>
          <h1 className="mt-1 font-display text-2xl font-extrabold tracking-tight sm:text-3xl">{t('dashboard.adminSubtitle')}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {t('analytics.updated', { time: timeAgo(analytics?.updatedAt) })}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            to="/admin/complaints"
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-border bg-white px-4 text-sm font-semibold text-foreground/75 hover:border-civic-300"
          >
            <ClipboardList className="h-4 w-4" /> {t('nav.complaints')}
          </Link>
          <Link
            to="/admin/analytics"
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-civic-700 px-4 text-sm font-semibold text-white hover:bg-civic-800"
          >
            <TrendingUp className="h-4 w-4" /> {t('nav.analytics')}
          </Link>
        </div>
      </div>

      <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label={t('dashboard.totalComplaints')} value={isLoading ? '—' : compactNumber(totals?.total || 0)} icon={<FileSearch className="h-5 w-5" />} />
        <StatCard label={t('dashboard.resolved')} value={isLoading ? '—' : compactNumber(totals?.resolved || 0)} icon={<CheckCircle2 className="h-5 w-5" />} tone="success" />
        <StatCard label={t('dashboard.overdue')} value={isLoading ? '—' : totals?.overdue || 0} icon={<AlertTriangle className="h-5 w-5" />} tone="danger" hint={t('dashboard.pending')} />
        <StatCard label={t('dashboard.avgResolution')} value={isLoading ? '—' : `${totals?.avgResolutionHours || 0}h`} icon={<Clock3 className="h-5 w-5" />} tone="saffron" />
      </div>

      {userStats && userStats.pending > 0 && (
        <Link to="/admin/users" className="mt-4 flex items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 transition hover:border-amber-300">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
            <Users className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-amber-900">
              {userStats.pending} {t('admin.pendingApprovals')}
            </p>
            <p className="text-xs text-amber-800/80">{t('admin.usersSubtitle')}</p>
          </div>
          <ArrowRight className="h-4 w-4 text-amber-700" />
        </Link>
      )}

      <div className="mt-4 grid gap-4 lg:grid-cols-[1.5fr_1fr]">
        <div className="surface p-4 sm:p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-base font-bold">{t('analytics.trend')}</h2>
            <span className="text-[11px] text-muted-foreground">{t('dashboard.monthlyTrend')}</span>
          </div>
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
            <h2 className="text-base font-bold">{t('dashboard.departmentPerformance')}</h2>
            <Link to="/admin/analytics" className="text-xs font-semibold text-civic-700 hover:underline">
              {t('common.viewAll')}
            </Link>
          </div>
          <div className="space-y-3">
            {isLoading && Array.from({ length: 4 }).map((_, index) => <Skeleton key={index} className="h-14 w-full" />)}
            {analytics?.departmentStats.slice(0, 6).map((department) => (
              <div key={department.id}>
                <div className="mb-1 flex items-center justify-between gap-2">
                  <p className="truncate text-sm font-semibold text-foreground/80">{isTa ? department.nameTa : department.name}</p>
                  <div className="flex shrink-0 items-center gap-2 text-xs text-muted-foreground">
                    <span>{department.resolved}/{department.total}</span>
                    <span className="font-bold text-civic-700">{department.resolutionRate}%</span>
                  </div>
                </div>
                <Progress value={department.resolutionRate} />
              </div>
            ))}
          </div>
        </div>

        <div className="surface p-4 sm:p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="flex items-center gap-1.5 text-base font-bold">
              <Sparkles className="h-4 w-4 text-saffron-500" /> {t('dashboard.insightsTitle')}
            </h2>
            <Button size="sm" variant="outline" onClick={() => insights.mutate()} loading={insights.isPending}>
              <RefreshCw className="h-3 w-3" />
            </Button>
          </div>
          {narrative ? (
            <p className="whitespace-pre-wrap rounded-xl bg-civic-50/70 p-3 text-sm leading-relaxed text-civic-900">{narrative}</p>
          ) : (
            <div className="rounded-xl border border-dashed border-border p-4 text-center">
              <BrainCircuit className="mx-auto h-7 w-7 text-civic-400" />
              <p className="mt-2 text-xs text-muted-foreground">{t('dashboard.insightsEmpty')}</p>
              <Button size="sm" className="mt-3" onClick={() => insights.mutate()} loading={insights.isPending}>
                <Sparkles className="h-3.5 w-3.5" /> {t('dashboard.generateInsights')}
              </Button>
            </div>
          )}
          <div className="mt-4 grid grid-cols-2 gap-2">
            <div className="rounded-xl bg-muted/60 p-3">
              <p className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">{t('dashboard.reviewQueue')}</p>
              <p className="mt-1 font-display text-xl font-extrabold">{totals?.awaitingReview ?? 0}</p>
            </div>
            <div className="rounded-xl bg-muted/60 p-3">
              <p className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">{t('dashboard.escalated')}</p>
              <p className="mt-1 font-display text-xl font-extrabold">{totals?.escalated ?? 0}</p>
            </div>
            <div className="rounded-xl bg-muted/60 p-3">
              <p className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">{t('nav.users')}</p>
              <p className="mt-1 font-display text-xl font-extrabold">{userStats?.total ?? 0}</p>
            </div>
            <div className="rounded-xl bg-muted/60 p-3">
              <p className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">{t('dashboard.resolutionRate')}</p>
              <p className="mt-1 font-display text-xl font-extrabold">{totals?.resolutionRate ?? 0}%</p>
            </div>
          </div>
        </div>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <div className="surface p-4 sm:p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-base font-bold">{t('dashboard.reviewQueue')}</h2>
            <span className="chip bg-orange-50 text-[10px] text-orange-700">{reviewQueue?.meta.total ?? 0}</span>
          </div>
          <div className="space-y-2">
            {loadingReview && Array.from({ length: 3 }).map((_, index) => <Skeleton key={index} className="h-16 w-full" />)}
            {reviewQueue?.data.map((complaint) => (
              <Link key={complaint.id} to={`/admin/complaints/${complaint.id}`} className="block rounded-xl border border-border/60 p-2.5 transition hover:border-civic-300">
                <p className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">{complaint.trackingId}</p>
                <p className="line-clamp-1 text-xs font-semibold">{complaint.title}</p>
                <p className="text-[10px] text-muted-foreground">{timeAgo(complaint.updatedAt)}</p>
              </Link>
            ))}
            {!loadingReview && reviewQueue?.data.length === 0 && (
              <p className="rounded-xl border border-dashed border-border px-3 py-6 text-center text-xs text-muted-foreground">{t('common.noData')}</p>
            )}
          </div>
        </div>

        <div className="surface p-4 sm:p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-base font-bold">{t('dashboard.escalated')}</h2>
            <ShieldAlert className="h-4 w-4 text-rose-500" />
          </div>
          <div className="space-y-2">
            {escalated?.data.map((complaint) => (
              <Link key={complaint.id} to={`/admin/complaints/${complaint.id}`} className="block rounded-xl border border-rose-100 bg-rose-50/50 p-2.5">
                <p className="text-[10px] font-bold uppercase tracking-wide text-rose-700">{complaint.trackingId}</p>
                <p className="line-clamp-1 text-xs font-semibold text-rose-950">{complaint.title}</p>
                <p className="text-[10px] text-rose-700/70">{complaint.ward || complaint.address || '—'}</p>
              </Link>
            ))}
            {escalated?.data.length === 0 && (
              <p className="rounded-xl border border-dashed border-border px-3 py-6 text-center text-xs text-muted-foreground">{t('common.noData')}</p>
            )}
          </div>
        </div>

        <div className="surface p-4 sm:p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-base font-bold">{t('admin.pendingApprovals')}</h2>
            <Link to="/admin/users" className="text-xs font-semibold text-civic-700 hover:underline">
              {t('admin.manage')}
            </Link>
          </div>
          <div className="space-y-2">
            {pending?.data.map((user: any) => (
              <div key={user.id} className="rounded-xl border border-border/60 p-2.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="truncate text-xs font-semibold">{user.name}</p>
                  <StatusBadge status={user.status} className="py-0 text-[9px]" />
                </div>
                <p className="truncate text-[10px] text-muted-foreground">{user.email}</p>
                <p className="text-[10px] text-muted-foreground">{t(`roles.${user.role}`)} · {formatDate(user.createdAt)}</p>
              </div>
            ))}
            {pending?.data.length === 0 && (
              <p className="rounded-xl border border-dashed border-border px-3 py-6 text-center text-xs text-muted-foreground">{t('common.noData')}</p>
            )}
          </div>
        </div>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_1.2fr]">
        <div className="surface p-4 sm:p-5">
          <h2 className="mb-3 text-base font-bold">{t('analytics.byCategory')}</h2>
          {isLoading ? <Skeleton className="h-[280px] w-full" /> : <CategoryChart data={analytics?.categoryStats || []} />}
        </div>
        <div>
          <div className="mb-3 flex items-end justify-between">
            <h2 className="text-base font-bold">{t('dashboard.recentComplaints')}</h2>
            <Link to="/admin/complaints" className="text-xs font-semibold text-civic-700 hover:underline">
              {t('common.viewAll')}
            </Link>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {loadingRecent && Array.from({ length: 4 }).map((_, index) => <Skeleton key={index} className="h-44 w-full rounded-2xl" />)}
            {recent?.data.map((complaint) => (
              <ComplaintCard key={complaint.id} complaint={complaint} to={`/admin/complaints/${complaint.id}`} compact showCitizen />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
