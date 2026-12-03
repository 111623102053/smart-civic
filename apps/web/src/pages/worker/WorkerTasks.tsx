import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  ClipboardList,
  MapPin,
  Phone,
  Search,
  X,
} from 'lucide-react';
import { complaintsApi } from '../../lib/api';
import { ShareLocationButton } from '../../components/ShareLocationButton';
import { PriorityBadge, StatusBadge } from '../../components/Badges';
import { CategoryIcon } from '../../components/CategoryIcon';
import { Input } from '../../components/ui/input';
import { EmptyState, Skeleton, Tabs } from '../../components/ui/feedback';
import type { Complaint } from '../../lib/types';
import { cn, formatDate, isOverdue, timeAgo } from '../../lib/utils';

type FilterKey = 'active' | 'assigned' | 'progress' | 'review' | 'done' | 'all';

export default function WorkerTasksPage() {
  const { t } = useTranslation();
  const [filter, setFilter] = useState<FilterKey>('active');
  const [search, setSearch] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['complaints', 'worker-tasks'],
    queryFn: () => complaintsApi.list({ limit: 100, sort: 'dueAt', order: 'asc' }),
  });

  const tasks = data?.data || [];

  const buckets = useMemo(() => {
    const active = tasks.filter((task) =>
      ['ASSIGNED_TO_WORKER', 'ACCEPTED', 'IN_PROGRESS', 'REOPENED', 'ESCALATED'].includes(task.status),
    );
    return {
      active,
      assigned: tasks.filter((task) => task.status === 'ASSIGNED_TO_WORKER'),
      progress: tasks.filter((task) => ['ACCEPTED', 'IN_PROGRESS'].includes(task.status)),
      review: tasks.filter((task) => task.status === 'COMPLETED_PENDING_REVIEW'),
      done: tasks.filter((task) => task.status === 'RESOLVED'),
      all: tasks,
    } satisfies Record<FilterKey, Complaint[]>;
  }, [tasks]);

  const filtered = useMemo(() => {
    const value = search.trim().toLowerCase();
    const list = buckets[filter];
    if (!value) return list;
    return list.filter((task) =>
      [task.trackingId, task.title, task.address, task.ward, task.category?.name]
        .filter(Boolean)
        .some((field) => String(field).toLowerCase().includes(value)),
    );
  }, [buckets, filter, search]);

  const overdue = tasks.filter((task) => isOverdue(task.dueAt, task.status)).length;

  return (
    <div className="mx-auto max-w-3xl">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-civic-600">{t('worker.mobileHint')}</p>
          <h1 className="mt-1 flex items-center gap-2 font-display text-2xl font-extrabold tracking-tight">
            <ClipboardList className="h-6 w-6 text-civic-700" /> {t('worker.title')}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {buckets.active.length} {t('worker.active').toLowerCase()} ·{' '}
            <span className={cn(overdue > 0 && 'font-semibold text-rose-600')}>
              {overdue} {t('worker.overdue').toLowerCase()}
            </span>
          </p>
        </div>
        <ShareLocationButton size="default" className="w-full sm:w-auto" />
      </div>

      <div className="relative mt-4">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground/60" />
        <Input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder={t('complaints.searchPlaceholder')}
          className="pl-10 pr-9"
        />
        {search && (
          <button
            type="button"
            onClick={() => setSearch('')}
            className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-muted-foreground"
            aria-label={t('common.clear')}
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      <div className="mt-3">
        <Tabs
          value={filter}
          onChange={(value) => setFilter(value as FilterKey)}
          tabs={[
            { value: 'active', label: t('worker.active'), count: buckets.active.length },
            { value: 'assigned', label: t('status.ASSIGNED_TO_WORKER'), count: buckets.assigned.length },
            { value: 'progress', label: t('status.IN_PROGRESS'), count: buckets.progress.length },
            { value: 'review', label: t('dashboard.awaitingReview'), count: buckets.review.length },
            { value: 'done', label: t('worker.done'), count: buckets.done.length },
            { value: 'all', label: t('common.all'), count: buckets.all.length },
          ]}
        />
      </div>

      <div className="mt-3 space-y-2.5">
        {isLoading && Array.from({ length: 5 }).map((_, index) => <Skeleton key={index} className="h-32 w-full rounded-2xl" />)}
        {!isLoading && filtered.map((task) => <TaskCard key={task.id} task={task} />)}
      </div>

      {!isLoading && filtered.length === 0 && (
        <EmptyState
          className="mt-4"
          icon={<ClipboardList className="h-6 w-6" />}
          title={t('worker.noTasks')}
          description={search ? t('complaints.emptyDesc') : t('worker.noTasksDesc')}
        />
      )}
    </div>
  );
}

function TaskCard({ task }: { task: Complaint }) {
  const { t } = useTranslation();
  const overdue = isOverdue(task.dueAt, task.status);
  const lastProgress = task.progress?.[task.progress.length - 1];

  return (
    <div
      className={cn(
        'block overflow-hidden rounded-2xl border bg-white transition hover:border-civic-300 hover:shadow-soft',
        overdue ? 'border-rose-200' : 'border-border/70',
      )}
    >
      <Link to={`/worker/tasks/${task.id}`} className="flex items-start gap-3 p-3.5">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-civic-50 text-civic-700">
          <CategoryIcon name={task.category?.icon} className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <StatusBadge status={task.status} className="py-0.5 text-[10px]" />
            <PriorityBadge priority={task.priority} className="py-0.5 text-[10px]" />
            {overdue && (
              <span className="chip bg-rose-50 py-0.5 text-[10px] text-rose-700">
                <AlertTriangle className="h-3 w-3" /> {t('complaints.overdueBy')}
              </span>
            )}
          </div>
          <p className="mt-1.5 text-[10px] font-bold uppercase tracking-wide text-muted-foreground">{task.trackingId}</p>
          <h3 className="line-clamp-2 text-sm font-semibold leading-snug">{task.title}</h3>
        </div>
        <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-muted-foreground/40" />
      </Link>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-border/50 px-3.5 py-2 text-[11px] text-muted-foreground">
        <span className="inline-flex min-w-0 items-center gap-1">
          <MapPin className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">{[task.ward, task.address].filter(Boolean).join(' · ') || '—'}</span>
        </span>
        <span className="inline-flex items-center gap-1">
          <CalendarClock className="h-3.5 w-3.5" />
          {task.dueAt ? formatDate(task.dueAt, true) : timeAgo(task.createdAt)}
        </span>
        {task.reportedBy?.phone && (
          <a href={`tel:${task.reportedBy.phone}`} className="inline-flex items-center gap-1 font-semibold text-civic-700">
            <Phone className="h-3.5 w-3.5" /> {t('worker.callCitizen')}
          </a>
        )}
      </div>

      {lastProgress && (
        <div className="border-t border-border/50 bg-muted/30 px-3.5 py-2 text-[11px]">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-muted-foreground">{lastProgress.note}</span>
            <span className="shrink-0 font-bold text-civic-700">{lastProgress.percent}%</span>
          </div>
          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-border">
            <div className="h-full rounded-full bg-civic-600" style={{ width: `${lastProgress.percent}%` }} />
          </div>
        </div>
      )}
    </div>
  );
}
