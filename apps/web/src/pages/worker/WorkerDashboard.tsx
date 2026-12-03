import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Clock3,
  MapPin,
  Navigation,
  Phone,
  PlayCircle,
  Star,
  Wrench,
} from 'lucide-react';
import { analyticsApi, complaintsApi } from '../../lib/api';
import { useAuth } from '../../contexts/AuthContext';
import { StatusBadge, PriorityBadge } from '../../components/Badges';
import { CategoryIcon } from '../../components/CategoryIcon';
import { ShareLocationButton } from '../../components/ShareLocationButton';
import { Progress, Skeleton } from '../../components/ui/feedback';
import { ACTIVE_STATUSES, cn, formatDate, isOverdue, timeAgo } from '../../lib/utils';
import type { Complaint } from '../../lib/types';

export default function WorkerDashboard() {
  const { t } = useTranslation();
  const { user } = useAuth();

  const { data: analytics, isLoading: loadingStats } = useQuery({
    queryKey: ['analytics', 'overview', 'worker'],
    queryFn: analyticsApi.overview,
  });

  const { data, isLoading } = useQuery({
    queryKey: ['complaints', 'worker-dashboard'],
    queryFn: () => complaintsApi.list({ limit: 60, sort: 'dueAt', order: 'asc' }),
  });

  const tasks = data?.data || [];
  const activeTasks = useMemo(
    () => tasks.filter((task) => (ACTIVE_STATUSES as string[]).includes(task.status)),
    [tasks],
  );
  const nextTask = activeTasks[0];
  const otherTasks = activeTasks.slice(1);
  const completed = tasks.filter((task) => task.status === 'RESOLVED');
  const awaitingReview = tasks.filter((task) => task.status === 'COMPLETED_PENDING_REVIEW');
  const overdueCount = activeTasks.filter((task) => isOverdue(task.dueAt, task.status)).length;
  const totals = analytics?.totals;

  const stat = (label: string, value: number | string, tone: string, icon: React.ReactNode) => (
    <div className="surface flex items-center gap-3 p-3.5">
      <span className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-xl', tone)}>{icon}</span>
      <div className="min-w-0">
        <p className="font-display text-xl font-extrabold leading-none">{value}</p>
        <p className="mt-1 truncate text-[10px] font-medium text-muted-foreground">{label}</p>
      </div>
    </div>
  );

  return (
    <div className="mx-auto max-w-3xl">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-civic-600">{t('worker.mobileHint')}</p>
          <h1 className="mt-1 font-display text-2xl font-extrabold tracking-tight">
            {t('dashboard.welcome', { name: user?.name?.split(' ')[0] || '' })}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">{t('dashboard.workerSubtitle')}</p>
        </div>
        <ShareLocationButton size="default" className="w-full sm:w-auto" />
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {stat(
          t('worker.active'),
          loadingStats ? '—' : totals?.active ?? activeTasks.length,
          'bg-civic-50 text-civic-700',
          <Wrench className="h-5 w-5" />,
        )}
        {stat(
          t('worker.done'),
          loadingStats ? '—' : totals?.resolved ?? completed.length,
          'bg-emerald-50 text-emerald-700',
          <CheckCircle2 className="h-5 w-5" />,
        )}
        {stat(
          t('dashboard.awaitingReview'),
          loadingStats ? '—' : totals?.awaitingReview ?? awaitingReview.length,
          'bg-orange-50 text-orange-700',
          <ClipboardList className="h-5 w-5" />,
        )}
        {stat(
          t('worker.overdue'),
          loadingStats ? '—' : totals?.overdue ?? overdueCount,
          'bg-rose-50 text-rose-700',
          <AlertTriangle className="h-5 w-5" />,
        )}
      </div>

      <div className="mt-5 flex items-end justify-between">
        <div>
          <h2 className="text-base font-bold">{t('worker.nextTask')}</h2>
          <p className="text-xs text-muted-foreground">{t('dashboard.todayTasks')}</p>
        </div>
        <Link to="/worker/tasks" className="text-xs font-semibold text-civic-700 hover:underline">
          {t('common.viewAll')}
        </Link>
      </div>

      <div className="mt-2.5">
        {isLoading && <Skeleton className="h-56 w-full rounded-2xl" />}
        {!isLoading && !nextTask && (
          <div className="surface flex flex-col items-center justify-center px-6 py-10 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
              <CheckCircle2 className="h-6 w-6" />
            </span>
            <p className="mt-3 font-semibold">{t('worker.noTasks')}</p>
            <p className="mt-1 text-sm text-muted-foreground">{t('worker.noTasksDesc')}</p>
          </div>
        )}
        {nextTask && (
          <Link
            to={`/worker/tasks/${nextTask.id}`}
            className="surface surface-hover block overflow-hidden border-civic-200"
          >
            <div className="border-b border-border/60 bg-gradient-to-br from-civic-50 to-white px-4 py-3">
              <div className="flex flex-wrap items-center gap-1.5">
                <StatusBadge status={nextTask.status} />
                <PriorityBadge priority={nextTask.priority} />
                {isOverdue(nextTask.dueAt, nextTask.status) && (
                  <span className="chip bg-rose-50 text-rose-700">
                    <AlertTriangle className="h-3 w-3" /> {t('complaints.overdueBy')}
                  </span>
                )}
              </div>
              <p className="mt-2 text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
                {nextTask.trackingId}
              </p>
              <h3 className="mt-0.5 line-clamp-2 font-display text-lg font-extrabold leading-snug">{nextTask.title}</h3>
            </div>
            <div className="space-y-2 px-4 py-3 text-sm">
              <p className="flex items-start gap-2 text-muted-foreground">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-civic-600" />
                <span className="line-clamp-2">
                  {[nextTask.ward, nextTask.address].filter(Boolean).join(' · ') || t('complaints.noLocation')}
                </span>
              </p>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1">
                  <CalendarClock className="h-3.5 w-3.5" /> {t('worker.due')}:{' '}
                  {nextTask.dueAt ? formatDate(nextTask.dueAt, true) : '—'}
                </span>
                {nextTask.reportedBy?.phone && (
                  <span className="inline-flex items-center gap-1">
                    <Phone className="h-3.5 w-3.5" /> {nextTask.reportedBy.phone}
                  </span>
                )}
              </div>
              {nextTask.progress && nextTask.progress.length > 0 && (
                <div>
                  <div className="mb-1 flex items-center justify-between text-[11px] text-muted-foreground">
                    <span>{t('complaints.progress')}</span>
                    <span className="font-bold text-civic-700">
                      {nextTask.progress[nextTask.progress.length - 1]?.percent}%
                    </span>
                  </div>
                  <Progress value={nextTask.progress[nextTask.progress.length - 1]?.percent || 0} />
                </div>
              )}
            </div>
            <div className="flex items-center justify-between border-t border-border/60 px-4 py-2.5">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-civic-700">
                {nextTask.status === 'ASSIGNED_TO_WORKER' ? (
                  <>
                    <PlayCircle className="h-4 w-4" /> {t('worker.accept')}
                  </>
                ) : (
                  <>
                    <Wrench className="h-4 w-4" /> {t('common.view')}
                  </>
                )}
              </span>
              <ArrowRight className="h-4 w-4 text-muted-foreground/50" />
            </div>
          </Link>
        )}
      </div>

      {otherTasks.length > 0 && (
        <>
          <div className="mt-6 flex items-end justify-between">
            <h2 className="text-base font-bold">{t('worker.priorityTasks')}</h2>
            <span className="chip bg-muted text-[10px] text-muted-foreground">
              {activeTasks.length} {t('worker.assignedTasks')}
            </span>
          </div>
          <div className="mt-2.5 space-y-2">
            {otherTasks.slice(0, 5).map((task) => (
              <WorkerTaskRow key={task.id} task={task} />
            ))}
          </div>
        </>
      )}

      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        <div className="surface p-4">
          <h2 className="flex items-center gap-1.5 text-sm font-bold">
            <Star className="h-4 w-4 text-amber-500" /> {t('worker.myStats')}
          </h2>
          <div className="mt-3 space-y-2.5">
            <div>
              <div className="mb-1 flex items-center justify-between text-xs">
                <span className="text-muted-foreground">{t('dashboard.completionRate')}</span>
                <span className="font-bold text-civic-700">{totals?.resolutionRate ?? 0}%</span>
              </div>
              <Progress value={totals?.resolutionRate || 0} />
            </div>
            <div className="flex items-center justify-between rounded-xl bg-muted/60 px-3 py-2 text-xs">
              <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                <Clock3 className="h-3.5 w-3.5" /> {t('dashboard.avgResolution')}
              </span>
              <span className="font-bold">{totals?.avgResolutionHours ?? 0}h</span>
            </div>
          </div>
        </div>

        <div className="surface p-4">
          <h2 className="text-sm font-bold">{t('dashboard.quickActions')}</h2>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <Link
              to="/worker/tasks"
              className="flex flex-col items-center gap-1.5 rounded-xl border border-border/70 p-3 text-center text-[11px] font-semibold text-foreground/75 transition hover:border-civic-300 hover:bg-civic-50"
            >
              <ClipboardList className="h-5 w-5 text-civic-600" />
              {t('worker.title')}
            </Link>
            {nextTask?.latitude && nextTask?.longitude ? (
              <a
                href={`https://www.google.com/maps/dir/?api=1&destination=${nextTask.latitude},${nextTask.longitude}`}
                target="_blank"
                rel="noreferrer"
                className="flex flex-col items-center gap-1.5 rounded-xl border border-border/70 p-3 text-center text-[11px] font-semibold text-foreground/75 transition hover:border-civic-300 hover:bg-civic-50"
              >
                <Navigation className="h-5 w-5 text-civic-600" />
                {t('worker.navigate')}
              </a>
            ) : (
              <Link
                to="/worker/tasks"
                className="flex flex-col items-center gap-1.5 rounded-xl border border-border/70 p-3 text-center text-[11px] font-semibold text-foreground/75 transition hover:border-civic-300 hover:bg-civic-50"
              >
                <MapPin className="h-5 w-5 text-civic-600" />
                {t('worker.priorityTasks')}
              </Link>
            )}
            {nextTask?.reportedBy?.phone ? (
              <a
                href={`tel:${nextTask.reportedBy.phone}`}
                className="flex flex-col items-center gap-1.5 rounded-xl border border-border/70 p-3 text-center text-[11px] font-semibold text-foreground/75 transition hover:border-civic-300 hover:bg-civic-50"
              >
                <Phone className="h-5 w-5 text-civic-600" />
                {t('worker.callCitizen')}
              </a>
            ) : (
              <span className="flex flex-col items-center gap-1.5 rounded-xl border border-dashed border-border/70 p-3 text-center text-[11px] font-semibold text-muted-foreground/60">
                <Phone className="h-5 w-5" />
                {t('worker.callCitizen')}
              </span>
            )}
            <Link
              to="/public-dashboard"
              className="flex flex-col items-center gap-1.5 rounded-xl border border-border/70 p-3 text-center text-[11px] font-semibold text-foreground/75 transition hover:border-civic-300 hover:bg-civic-50"
            >
              <CalendarClock className="h-5 w-5 text-civic-600" />
              {t('nav.publicDashboard')}
            </Link>
          </div>
        </div>
      </div>

      {completed.length > 0 && (
        <div className="mt-5 surface p-4">
          <div className="mb-2.5 flex items-center justify-between">
            <h2 className="text-sm font-bold">{t('worker.done')}</h2>
            <span className="chip bg-emerald-50 text-[10px] text-emerald-700">
              {completed.length} {t('common.results')}
            </span>
          </div>
          <div className="space-y-2">
            {completed.slice(0, 3).map((task) => (
              <Link
                key={task.id}
                to={`/worker/tasks/${task.id}`}
                className="flex items-center gap-2.5 rounded-xl border border-border/60 px-3 py-2 transition hover:border-civic-300"
              >
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold">{task.title}</p>
                  <p className="text-[10px] text-muted-foreground">
                    {task.trackingId} · {timeAgo(task.resolvedAt || task.updatedAt)}
                  </p>
                </div>
                <StatusBadge status={task.status} dot={false} className="py-0 text-[9px]" />
              </Link>
            ))}
          </div>
        </div>
      )}

      <div className="mt-4 flex justify-center">
        <Link
          to="/worker/tasks"
          className="inline-flex h-11 items-center gap-1.5 rounded-xl bg-civic-700 px-5 text-sm font-semibold text-white hover:bg-civic-800"
        >
          <ClipboardList className="h-4 w-4" /> {t('worker.title')}
        </Link>
      </div>
    </div>
  );
}

function WorkerTaskRow({ task }: { task: Complaint }) {
  const { t } = useTranslation();
  return (
    <Link
      to={`/worker/tasks/${task.id}`}
      className="flex items-center gap-3 rounded-2xl border border-border/70 bg-white px-3.5 py-3 transition hover:border-civic-300"
    >
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-civic-50 text-civic-700">
        <CategoryIcon name={task.category?.icon} className="h-4 w-4" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="line-clamp-1 text-sm font-semibold">{task.title}</p>
        <p className="truncate text-[10px] text-muted-foreground">
          {task.trackingId} · {[task.ward, task.address].filter(Boolean).join(' · ') || '—'}
        </p>
        <div className="mt-1 flex flex-wrap items-center gap-1.5">
          <StatusBadge status={task.status} className="py-0 text-[9px]" />
          <PriorityBadge priority={task.priority} className="py-0 text-[9px]" />
          {isOverdue(task.dueAt, task.status) && (
            <span className="chip bg-rose-50 py-0 text-[9px] text-rose-700">{t('complaints.overdueBy')}</span>
          )}
        </div>
      </div>
      <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground/40" />
    </Link>
  );
}
