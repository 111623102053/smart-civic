import { type ClassValue, clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Resolve a stored media URL for the current deployment.
 * Seed data may contain absolute localhost URLs, and cloud deployments may keep
 * uploads on a separate API origin. Relative `/uploads/...` paths work through
 * the dev/preview proxy or resolve to the configured API origin.
 */
export function mediaUrl(value?: string | null) {
  if (!value) return '';
  if (/^(data|blob):/i.test(value)) return value;

  const configured = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');
  const apiOrigin = /^https?:\/\//i.test(configured) ? new URL(configured).origin : window.location.origin;

  if (value.startsWith('/')) {
    return value.startsWith('/uploads/') && apiOrigin !== window.location.origin ? `${apiOrigin}${value}` : value;
  }

  try {
    const parsed = new URL(value, window.location.href);
    if (parsed.pathname.startsWith('/uploads/')) {
      if (parsed.origin === window.location.origin || /^(localhost|127\.0\.0\.1)$/i.test(parsed.hostname)) {
        return `${parsed.pathname}${parsed.search}`;
      }
      // Split hosting: always serve uploads from the configured API origin.
      // This also repairs rows seeded with an older or guessed API hostname.
      if (/^https?:\/\//i.test(configured)) {
        return `${apiOrigin}${parsed.pathname}${parsed.search}`;
      }
    }
  } catch {
    return value;
  }

  return value;
}

export function formatDate(value?: string | null, withTime = false) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    ...(withTime ? { hour: '2-digit', minute: '2-digit' } : {}),
  });
}

export function timeAgo(value?: string | null, language = 'en') {
  if (!value) return '—';
  const then = new Date(value).getTime();
  if (Number.isNaN(then)) return '—';
  const seconds = Math.round((Date.now() - then) / 1000);
  const rtf = new Intl.RelativeTimeFormat(language === 'ta' ? 'ta' : 'en', { numeric: 'auto' });
  if (Math.abs(seconds) < 60) return rtf.format(-seconds, 'second');
  const minutes = Math.round(seconds / 60);
  if (Math.abs(minutes) < 60) return rtf.format(-minutes, 'minute');
  const hours = Math.round(minutes / 60);
  if (Math.abs(hours) < 24) return rtf.format(-hours, 'hour');
  const days = Math.round(hours / 24);
  if (Math.abs(days) < 30) return rtf.format(-days, 'day');
  const months = Math.round(days / 30);
  return rtf.format(-months, 'month');
}

export function hoursUntil(value?: string | null) {
  if (!value) return null;
  return Math.round((new Date(value).getTime() - Date.now()) / 3_600_000);
}

export function isOverdue(dueAt?: string | null, status?: string) {
  if (!dueAt || !status) return false;
  const active = !['RESOLVED', 'REJECTED', 'DUPLICATE'].includes(status);
  return active && new Date(dueAt).getTime() < Date.now();
}

export function initials(name?: string | null) {
  if (!name) return 'SC';
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');
}

export function compactNumber(value: number) {
  return new Intl.NumberFormat('en-IN', { notation: 'compact', maximumFractionDigits: 1 }).format(value || 0);
}

export function statusColor(status: string) {
  const map: Record<string, string> = {
    SUBMITTED: 'bg-sky-100 text-sky-700',
    UNDER_VERIFICATION: 'bg-indigo-100 text-indigo-700',
    VERIFIED: 'bg-teal-100 text-teal-700',
    ASSIGNED_TO_DEPARTMENT: 'bg-cyan-100 text-cyan-700',
    ASSIGNED_TO_WORKER: 'bg-blue-100 text-blue-700',
    ACCEPTED: 'bg-violet-100 text-violet-700',
    IN_PROGRESS: 'bg-amber-100 text-amber-800',
    COMPLETED_PENDING_REVIEW: 'bg-orange-100 text-orange-700',
    RESOLVED: 'bg-emerald-100 text-emerald-700',
    REJECTED: 'bg-rose-100 text-rose-700',
    REOPENED: 'bg-pink-100 text-pink-700',
    ESCALATED: 'bg-red-100 text-red-700',
    ON_HOLD: 'bg-slate-200 text-slate-700',
    DUPLICATE: 'bg-stone-200 text-stone-700',
  };
  return map[status] || 'bg-muted text-muted-foreground';
}

export function priorityColor(priority: string) {
  const map: Record<string, string> = {
    LOW: 'bg-slate-100 text-slate-600',
    MEDIUM: 'bg-sky-100 text-sky-700',
    HIGH: 'bg-orange-100 text-orange-700',
    CRITICAL: 'bg-red-100 text-red-700',
  };
  return map[priority] || 'bg-muted text-muted-foreground';
}

export function statusDot(status: string) {
  const map: Record<string, string> = {
    SUBMITTED: 'bg-sky-500',
    UNDER_VERIFICATION: 'bg-indigo-500',
    VERIFIED: 'bg-teal-500',
    ASSIGNED_TO_DEPARTMENT: 'bg-cyan-500',
    ASSIGNED_TO_WORKER: 'bg-blue-500',
    ACCEPTED: 'bg-violet-500',
    IN_PROGRESS: 'bg-amber-500',
    COMPLETED_PENDING_REVIEW: 'bg-orange-500',
    RESOLVED: 'bg-emerald-500',
    REJECTED: 'bg-rose-500',
    REOPENED: 'bg-pink-500',
    ESCALATED: 'bg-red-500',
    ON_HOLD: 'bg-slate-500',
    DUPLICATE: 'bg-stone-500',
  };
  return map[status] || 'bg-slate-400';
}

export const ACTIVE_STATUSES = [
  'SUBMITTED',
  'UNDER_VERIFICATION',
  'VERIFIED',
  'ASSIGNED_TO_DEPARTMENT',
  'ASSIGNED_TO_WORKER',
  'ACCEPTED',
  'IN_PROGRESS',
  'COMPLETED_PENDING_REVIEW',
  'REOPENED',
  'ESCALATED',
  'ON_HOLD',
];

export const ALL_STATUSES = [
  'SUBMITTED',
  'UNDER_VERIFICATION',
  'VERIFIED',
  'ASSIGNED_TO_DEPARTMENT',
  'ASSIGNED_TO_WORKER',
  'ACCEPTED',
  'IN_PROGRESS',
  'COMPLETED_PENDING_REVIEW',
  'RESOLVED',
  'REJECTED',
  'REOPENED',
  'ESCALATED',
  'ON_HOLD',
  'DUPLICATE',
];

export function statusKey(status: string) {
  return `status.${status}`;
}

export const CHART_COLORS = ['#2b9e82', '#f98207', '#3b82f6', '#8b5cf6', '#ef4444', '#14b8a6', '#eab308', '#64748b'];
