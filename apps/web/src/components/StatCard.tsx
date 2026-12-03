import * as React from 'react';
import { cn } from '@/lib/utils';

export function StatCard({
  label,
  value,
  icon,
  hint,
  tone = 'default',
  className,
  compact,
}: {
  label: string;
  value: React.ReactNode;
  icon?: React.ReactNode;
  hint?: React.ReactNode;
  tone?: 'default' | 'success' | 'warning' | 'danger' | 'info' | 'saffron';
  className?: string;
  compact?: boolean;
}) {
  const tones = {
    default: 'bg-civic-50 text-civic-700',
    success: 'bg-emerald-50 text-emerald-700',
    warning: 'bg-amber-50 text-amber-700',
    danger: 'bg-rose-50 text-rose-700',
    info: 'bg-sky-50 text-sky-700',
    saffron: 'bg-saffron-50 text-saffron-700',
  };
  return (
    <div className={cn('surface surface-hover relative overflow-hidden p-4 sm:p-5', className)}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-xs font-semibold uppercase tracking-wide text-muted-foreground">{label}</p>
          <p className={cn('mt-1.5 font-display font-extrabold tracking-tight text-foreground', compact ? 'text-xl' : 'text-2xl sm:text-[28px]')}>
            {value}
          </p>
          {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
        </div>
        {icon && <span className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-xl', tones[tone])}>{icon}</span>}
      </div>
    </div>
  );
}
