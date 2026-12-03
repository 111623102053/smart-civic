import { useTranslation } from 'react-i18next';
import { cn, priorityColor, statusColor, statusDot } from '@/lib/utils';
import type { Priority } from '@/lib/types';

export function StatusBadge({ status, className, dot = true }: { status: string; className?: string; dot?: boolean }) {
  const { t } = useTranslation();
  return (
    <span className={cn('chip', statusColor(status), className)}>
      {dot && <span className={cn('h-1.5 w-1.5 rounded-full', statusDot(status))} />}
      {t(`status.${status}`, { defaultValue: status.replaceAll('_', ' ').toLowerCase() })}
    </span>
  );
}

export function PriorityBadge({ priority, className }: { priority: Priority | string; className?: string }) {
  const { t } = useTranslation();
  return (
    <span className={cn('chip uppercase tracking-wide', priorityColor(priority), className)}>
      {t(`priority.${priority}`, { defaultValue: priority })}
    </span>
  );
}
