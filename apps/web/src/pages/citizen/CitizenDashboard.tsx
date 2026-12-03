import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  Clock3,
  FilePlus2,
  MapPin,
  MessageSquare,
  Sparkles,
  Star,
  TrendingUp,
  TriangleAlert,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { analyticsApi, complaintsApi } from '../../lib/api';
import { StatCard } from '../../components/StatCard';
import { StatusBadge } from '../../components/Badges';
import { ComplaintCard } from '../../components/ComplaintCard';
import { EmptyState, Progress, Skeleton } from '../../components/ui/feedback';
import { formatDate, timeAgo } from '../../lib/utils';

export default function CitizenDashboard() {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();

  const { data: analytics, isLoading } = useQuery({
    queryKey: ['analytics', 'overview', 'citizen'],
    queryFn: analyticsApi.overview,
  });
  const { data: recent, isLoading: loadingRecent } = useQuery({
    queryKey: ['complaints', 'citizen-recent'],
    queryFn: () => complaintsApi.list({ limit: 5, sort: 'createdAt', order: 'desc' }),
  });
  const { data: resolved } = useQuery({
    queryKey: ['complaints', 'citizen-resolved'],
    queryFn: () => complaintsApi.list({ status: 'RESOLVED', limit: 50 }),
  });

  const totals = analytics?.totals;
  const needsFeedback = (resolved?.data || []).filter((complaint) => !complaint.feedback).slice(0, 2);

  return (
    <div>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-civic-600">{t('nav.overview')}</p>
          <h1 className="mt-1 font-display text-2xl font-extrabold tracking-tight sm:text-3xl">
            {t('dashboard.welcome', { name: user?.name?.split(' ')[0] })}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">{t('dashboard.citizenSubtitle')}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            to="/track"
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-border bg-white px-4 text-sm font-semibold text-foreground/75 hover:border-civic-300"
          >
            <MapPin className="h-4 w-4" /> {t('dashboard.trackComplaint')}
          </Link>
          <Link
            to="/citizen/complaints/new"
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-civic-700 px-4 text-sm font-semibold text-white hover:bg-civic-800"
          >
            <FilePlus2 className="h-4 w-4" /> {t('dashboard.reportIssue')}
          </Link>
        </div>
      </div>

      <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label={t('dashboard.totalComplaints')} value={isLoading ? '—' : totals?.total ?? 0} icon={<ClipboardList className="h-5 w-5" />} />
        <StatCard
          label={t('dashboard.active')}
          value={isLoading ? '—' : totals?.active ?? 0}
          icon={<Clock3 className="h-5 w-5" />}
          tone="warning"
        />
        <StatCard
          label={t('dashboard.resolved')}
          value={isLoading ? '—' : totals?.resolved ?? 0}
          icon={<CheckCircle2 className="h-5 w-5" />}
          tone="success"
        />
        <StatCard
          label={t('dashboard.awaitingReview')}
          value={isLoading ? '—' : totals?.awaitingReview ?? 0}
          icon={<MessageSquare className="h-5 w-5" />}
          tone="saffron"
        />
      </div>

      {needsFeedback.length > 0 && (
        <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <Star className="mt-0.5 h-5 w-5 shrink-0 fill-amber-400 text-amber-500" />
              <div>
                <p className="text-sm font-bold text-amber-900">{t('complaints.feedbackTitle')}</p>
                <p className="text-xs text-amber-800/80">{t('complaints.feedbackBody')}</p>
              </div>
            </div>
            <Link
              to={`/citizen/complaints/${needsFeedback[0].id}`}
              className="inline-flex h-9 items-center gap-1 rounded-xl bg-amber-600 px-3.5 text-xs font-semibold text-white hover:bg-amber-700"
            >
              {t('complaints.feedbackSubmit')} <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      )}

      <div className="mt-4 grid gap-4 lg:grid-cols-[1.6fr_1fr]">
        <div>
          <div className="mb-3 flex items-end justify-between">
            <h2 className="text-base font-bold">{t('dashboard.recentComplaints')}</h2>
            <Link to="/citizen/complaints" className="text-xs font-semibold text-civic-700 hover:underline">
              {t('common.viewAll')}
            </Link>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {loadingRecent &&
              Array.from({ length: 4 }).map((_, index) => <Skeleton key={index} className="h-44 w-full rounded-2xl" />)}
            {recent?.data.map((complaint) => (
              <ComplaintCard key={complaint.id} complaint={complaint} to={`/citizen/complaints/${complaint.id}`} compact />
            ))}
          </div>
          {!loadingRecent && recent && recent.data.length === 0 && (
            <EmptyState
              icon={<FilePlus2 className="h-6 w-6" />}
              title={t('dashboard.noRecent')}
              description={t('complaints.emptyCitizen')}
              action={
                <Link
                  to="/citizen/complaints/new"
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-civic-700 px-4 text-sm font-semibold text-white hover:bg-civic-800"
                >
                  {t('landing.ctaButton')} <ArrowRight className="h-4 w-4" />
                </Link>
              }
            />
          )}
        </div>

        <div className="space-y-4">
          <div className="surface p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold">{t('dashboard.cityPulse')}</h2>
              <Sparkles className="h-4 w-4 text-saffron-500" />
            </div>
            <p className="mt-0.5 text-xs text-muted-foreground">{t('dashboard.cityPulseSubtitle')}</p>

            <div className="mt-4 rounded-2xl bg-civic-900 p-4 text-white">
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-white/60">{t('dashboard.resolutionRate')}</p>
              <p className="mt-1 font-display text-4xl font-extrabold">{totals?.resolutionRate ?? 0}%</p>
              <Progress value={totals?.resolutionRate || 0} className="mt-3 bg-white/15" barClassName="from-saffron-300 to-saffron-500" />
              <div className="mt-3 flex items-center justify-between text-[11px] text-white/60">
                <span>{t('dashboard.resolved')}: {totals?.resolved ?? 0}</span>
                <span>{t('dashboard.avgResolution')}: {totals?.avgResolutionHours ?? 0}h</span>
              </div>
            </div>

            <div className="mt-4 space-y-2">
              {analytics?.statusDistribution.slice(0, 5).map((item) => (
                <div key={item.status} className="flex items-center justify-between gap-2 text-xs">
                  <StatusBadge status={item.status} />
                  <span className="font-semibold text-muted-foreground">{item.count}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="surface p-5">
            <h2 className="text-base font-bold">{t('dashboard.quickActions')}</h2>
            <div className="mt-3 grid gap-2">
              <Link
                to="/citizen/complaints/new"
                className="flex items-center gap-3 rounded-xl border border-border/70 p-3 text-sm font-semibold text-foreground/80 transition hover:border-civic-300 hover:bg-civic-50"
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-civic-50 text-civic-700">
                  <FilePlus2 className="h-4 w-4" />
                </span>
                {t('dashboard.reportIssue')}
                <ArrowRight className="ml-auto h-4 w-4 text-muted-foreground/50" />
              </Link>
              <Link
                to="/track"
                className="flex items-center gap-3 rounded-xl border border-border/70 p-3 text-sm font-semibold text-foreground/80 transition hover:border-civic-300 hover:bg-civic-50"
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-50 text-sky-700">
                  <MapPin className="h-4 w-4" />
                </span>
                {t('dashboard.trackComplaint')}
                <ArrowRight className="ml-auto h-4 w-4 text-muted-foreground/50" />
              </Link>
              <Link
                to="/citizen/complaints"
                className="flex items-center gap-3 rounded-xl border border-border/70 p-3 text-sm font-semibold text-foreground/80 transition hover:border-civic-300 hover:bg-civic-50"
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-50 text-violet-700">
                  <ClipboardList className="h-4 w-4" />
                </span>
                {t('dashboard.viewComplaints')}
                <ArrowRight className="ml-auto h-4 w-4 text-muted-foreground/50" />
              </Link>
            </div>
          </div>

          {analytics?.recent && analytics.recent.length > 0 && (
            <div className="surface p-5">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold">{t('dashboard.recentActivity')}</h2>
                <TrendingUp className="h-4 w-4 text-civic-600" />
              </div>
              <div className="mt-3 space-y-2.5">
                {analytics.recent.slice(0, 4).map((item, index) => (
                  <div key={`${item.trackingId}-${index}`} className="flex items-start gap-2 text-xs">
                    <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-civic-500" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium text-foreground/80">{item.title}</p>
                      <p className="text-[10px] text-muted-foreground">
                        {item.trackingId} · {formatDate(item.createdAt)}
                      </p>
                    </div>
                    <span className="shrink-0 text-[10px] text-muted-foreground">{timeAgo(item.createdAt)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
