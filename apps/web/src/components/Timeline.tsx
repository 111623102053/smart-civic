import { useTranslation } from 'react-i18next';
import { CheckCircle2, CircleDot, Clock } from 'lucide-react';
import type { StatusHistoryEntry } from '../lib/types';
import { formatDate, statusDot } from '../lib/utils';
import { cn } from '../lib/utils';

export function Timeline({ entries, className }: { entries?: StatusHistoryEntry[]; className?: string }) {
  const { t } = useTranslation();
  if (!entries?.length) {
    return <p className="text-sm text-muted-foreground">{t('complaints.noHistory')}</p>;
  }

  return (
    <ol className={cn('relative space-y-4 border-l border-border/80 pl-5', className)}>
      {[...entries].reverse().map((entry, index) => {
        const isLatest = index === 0;
        return (
          <li key={entry.id} className="relative">
            <span
              className={cn(
                'absolute -left-[26px] flex h-3 w-3 items-center justify-center rounded-full ring-4 ring-white',
                statusDot(entry.toStatus),
                isLatest && 'animate-pulse-soft',
              )}
            />
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm font-semibold text-foreground">
                {t(`status.${entry.toStatus}`, { defaultValue: entry.toStatus })}
              </p>
              {isLatest && <span className="chip bg-civic-50 py-0 text-[10px] text-civic-700">{t('common.online')}</span>}
            </div>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {formatDate(entry.createdAt, true)}
              {entry.changedBy ? ` · ${entry.changedBy.name}` : ''}
            </p>
            {entry.note && <p className="mt-1 rounded-lg bg-muted/60 px-2.5 py-1.5 text-xs text-foreground/75">{entry.note}</p>}
          </li>
        );
      })}
    </ol>
  );
}

export function StatusStepper({ status }: { status: string }) {
  const { t } = useTranslation();
  const steps = ['SUBMITTED', 'VERIFIED', 'ASSIGNED_TO_WORKER', 'IN_PROGRESS', 'RESOLVED'];
  const terminal = ['REJECTED', 'DUPLICATE'];
  const order = [
    'SUBMITTED',
    'UNDER_VERIFICATION',
    'VERIFIED',
    'ASSIGNED_TO_DEPARTMENT',
    'ASSIGNED_TO_WORKER',
    'ACCEPTED',
    'IN_PROGRESS',
    'COMPLETED_PENDING_REVIEW',
    'RESOLVED',
  ];
  const currentIndex = order.indexOf(status);

  if (terminal.includes(status)) {
    return (
      <div className="flex items-center gap-2 rounded-xl bg-muted px-3 py-2 text-sm font-medium text-muted-foreground">
        <CircleDot className="h-4 w-4" /> {t(`status.${status}`)}
      </div>
    );
  }

  return (
    <div className="flex items-center gap-1 overflow-x-auto pb-1 no-scrollbar">
      {steps.map((step) => {
        const index = order.indexOf(step);
        const done = currentIndex >= index && currentIndex !== -1;
        const active = status === step || (step === 'VERIFIED' && status === 'UNDER_VERIFICATION');
        return (
          <div key={step} className="flex min-w-0 flex-1 items-center gap-1">
            <div className="flex min-w-0 flex-col items-center gap-1">
              <span
                className={cn(
                  'flex h-7 w-7 items-center justify-center rounded-full border text-[10px] font-bold',
                  done ? 'border-civic-600 bg-civic-600 text-white' : 'border-border bg-white text-muted-foreground',
                  active && 'ring-4 ring-civic-500/15',
                )}
              >
                {done ? <CheckCircle2 className="h-3.5 w-3.5" /> : <Clock className="h-3 w-3" />}
              </span>
              <span className={cn('w-16 text-center text-[9px] font-semibold leading-tight', done ? 'text-civic-800' : 'text-muted-foreground/70')}>
                {t(`status.${step}`)}
              </span>
            </div>
            {step !== 'RESOLVED' && <span className={cn('mb-4 h-px flex-1', done ? 'bg-civic-500' : 'bg-border')} />}
          </div>
        );
      })}
    </div>
  );
}
