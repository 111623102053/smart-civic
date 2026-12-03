import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowRight, Building2, CheckCircle2, Clock3, MapPin, TrendingUp } from 'lucide-react';
import { analyticsApi, complaintsApi } from '../lib/api';
import { ComplaintsMap } from '../components/Map';
import { CategoryChart, StatusDonut, TrendChart } from '../components/Charts';
import { StatCard } from '../components/StatCard';
import { PageHeader } from '../components/PageHeader';
import { StatusBadge, PriorityBadge } from '../components/Badges';
import { CategoryIcon } from '../components/CategoryIcon';
import { Progress, Skeleton } from '../components/ui/feedback';
import { compactNumber, formatDate, timeAgo } from '../lib/utils';

export default function PublicDashboardPage() {
  const { t, i18n } = useTranslation();
  const isTa = i18n.language === 'ta';

  const { data, isLoading } = useQuery({
    queryKey: ['analytics', 'public'],
    queryFn: analyticsApi.public,
    refetchInterval: 120_000,
  });

  const { data: nearby = [] } = useQuery({
    queryKey: ['public-map'],
    queryFn: () => complaintsApi.nearby(13.0827, 80.2707, 30, 200),
    refetchInterval: 120_000,
  });

  const totals = data?.totals;

  return (
    <div className="container py-8 sm:py-10">
      <PageHeader
        title={t('analytics.publicTitle')}
        subtitle={t('analytics.publicSubtitle')}
        eyebrow={
          <span className="inline-flex items-center gap-1.5 rounded-full bg-civic-50 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-civic-700">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
            {t('common.online')} · {data ? t('analytics.updated', { time: timeAgo(data.updatedAt) }) : t('common.loading')}
          </span>
        }
        actions={
          <>
            <Link
              to="/track"
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-border bg-white px-4 text-sm font-semibold text-foreground/75 hover:border-civic-300 hover:text-civic-800"
            >
              <MapPin className="h-4 w-4" /> {t('nav.track')}
            </Link>
            <Link
              to="/login/citizen"
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-civic-700 px-4 text-sm font-semibold text-white hover:bg-civic-800"
            >
              {t('nav.report')} <ArrowRight className="h-4 w-4" />
            </Link>
          </>
        }
      />

      <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label={t('dashboard.totalComplaints')}
          value={isLoading ? '—' : compactNumber(totals?.total || 0)}
          icon={<Building2 className="h-5 w-5" />}
        />
        <StatCard
          label={t('dashboard.resolved')}
          value={isLoading ? '—' : compactNumber(totals?.resolved || 0)}
          icon={<CheckCircle2 className="h-5 w-5" />}
          tone="success"
        />
        <StatCard
          label={t('dashboard.resolutionRate')}
          value={isLoading ? '—' : `${totals?.resolutionRate || 0}%`}
          icon={<TrendingUp className="h-5 w-5" />}
          tone="info"
          hint={t('dashboard.thisMonth')}
        />
        <StatCard
          label={t('dashboard.avgResolution')}
          value={isLoading ? '—' : `${totals?.avgResolutionHours || 0}h`}
          icon={<Clock3 className="h-5 w-5" />}
          tone="saffron"
        />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[1.5fr_1fr]">
        <div className="surface min-w-0 p-4 sm:p-5">
          <h2 className="mb-3 text-base font-bold">{t('analytics.trend')}</h2>
          {isLoading ? <Skeleton className="h-[260px] w-full" /> : <TrendChart data={data?.monthlyTrend || []} />}
        </div>
        <div className="surface min-w-0 p-4 sm:p-5">
          <h2 className="mb-3 text-base font-bold">{t('analytics.byStatus')}</h2>
          {isLoading ? <Skeleton className="h-[252px] w-full" /> : <StatusDonut data={data?.statusDistribution || []} />}
        </div>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_1.2fr]">
        <div className="surface min-w-0 p-4 sm:p-5">
          <h2 className="mb-3 text-base font-bold">{t('analytics.byCategory')}</h2>
          {isLoading ? <Skeleton className="h-[280px] w-full" /> : <CategoryChart data={data?.categoryStats || []} />}
        </div>

        <div className="surface min-w-0 overflow-hidden p-2.5">
          <div className="flex items-center justify-between px-2 py-2">
            <div>
              <h2 className="text-base font-bold">{t('dashboard.hotspots')}</h2>
              <p className="text-xs text-muted-foreground">{t('dashboard.hotspotsSubtitle')}</p>
            </div>
            <span className="chip bg-civic-50 text-civic-700">{nearby.length} {t('common.results')}</span>
          </div>
          {isLoading ? <Skeleton className="h-[320px] w-full rounded-xl" /> : <ComplaintsMap complaints={nearby} height={320} zoom={11} showHotspots />}
        </div>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <div className="surface min-w-0 p-4 sm:p-5">
          <div className="mb-3 flex items-end justify-between">
            <h2 className="text-base font-bold">{t('dashboard.departmentPerformance')}</h2>
            <span className="text-[11px] text-muted-foreground">{t('analytics.rate')}</span>
          </div>
          <div className="space-y-3">
            {isLoading &&
              Array.from({ length: 4 }).map((_, index) => <Skeleton key={index} className="h-16 w-full" />)}
            {data?.departmentStats.slice(0, 6).map((dept) => (
              <div key={dept.id}>
                <div className="mb-1 flex items-center justify-between gap-2">
                  <p className="truncate text-sm font-semibold text-foreground/80">{isTa ? dept.nameTa : dept.name}</p>
                  <div className="flex shrink-0 items-center gap-2 text-xs text-muted-foreground">
                    <span>{dept.resolved}/{dept.total}</span>
                    <span className="font-bold text-civic-700">{dept.resolutionRate}%</span>
                  </div>
                </div>
                <Progress value={dept.resolutionRate} />
              </div>
            ))}
          </div>
        </div>

        <div className="surface min-w-0 p-4 sm:p-5">
          <div className="mb-3 flex items-end justify-between">
            <h2 className="text-base font-bold">{t('dashboard.recentComplaints')}</h2>
            <Link to="/track" className="text-xs font-semibold text-civic-700 hover:underline">
              {t('nav.track')}
            </Link>
          </div>
          <div className="divide-y divide-border/60">
            {isLoading &&
              Array.from({ length: 5 }).map((_, index) => <Skeleton key={index} className="my-2 h-12 w-full" />)}
            {data?.recent.slice(0, 6).map((item, index) => (
              <div key={`${item.trackingId}-${index}`} className="flex items-center gap-3 py-2.5">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-civic-50 text-civic-700">
                  <CategoryIcon name={item.category?.icon} className="h-4 w-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-foreground">{item.title}</p>
                  <p className="text-[11px] text-muted-foreground">
                    {item.trackingId} · {formatDate(item.createdAt)}
                  </p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <StatusBadge status={item.status} />
                  <PriorityBadge priority={item.priority} className="py-0 text-[9px]" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="mt-8 rounded-2xl border border-dashed border-civic-200 bg-civic-50/60 p-5 text-center">
        <p className="text-sm font-semibold text-civic-900">{t('landing.ctaTitle')}</p>
        <p className="mt-1 text-xs text-civic-800/70">{t('landing.ctaSubtitle')}</p>
        <Link
          to="/register/citizen"
          className="mt-3 inline-flex h-10 items-center gap-1.5 rounded-xl bg-civic-700 px-4 text-sm font-semibold text-white hover:bg-civic-800"
        >
          {t('landing.ctaButton')} <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    </div>
  );
}
