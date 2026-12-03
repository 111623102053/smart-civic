import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, ArrowRight, CalendarClock, MapPin, MessageSquare, ThumbsUp, User } from 'lucide-react';
import type { Complaint } from '../lib/types';
import { cn, formatDate, isOverdue, timeAgo } from '../lib/utils';
import { PriorityBadge, StatusBadge } from './Badges';
import { CategoryIcon } from './CategoryIcon';

export function ComplaintCard({
  complaint,
  to,
  compact,
  className,
  showCitizen,
}: {
  complaint: Complaint;
  to: string;
  compact?: boolean;
  className?: string;
  showCitizen?: boolean;
}) {
  const { t } = useTranslation();
  const overdue = isOverdue(complaint.dueAt, complaint.status);
  const categoryName = complaint.category
    ? (complaint.category.name
    ) : null;

  return (
    <Link
      to={to}
      className={cn(
        'surface surface-hover group block overflow-hidden',
        compact ? 'p-4' : 'p-4 sm:p-5',
        className,
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-civic-50 text-civic-700">
            <CategoryIcon name={complaint.category?.icon} className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground">{complaint.trackingId}</p>
            <h3 className="mt-0.5 line-clamp-2 font-semibold leading-snug text-foreground group-hover:text-civic-800">
              {complaint.title}
            </h3>
          </div>
        </div>
        <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-muted-foreground/40 transition group-hover:translate-x-0.5 group-hover:text-civic-600" />
      </div>

      {!compact && complaint.description && (
        <p className="mt-2.5 line-clamp-2 text-sm text-muted-foreground">{complaint.description}</p>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        <StatusBadge status={complaint.status} />
        <PriorityBadge priority={complaint.priority} />
        {overdue && (
          <span className="chip bg-rose-50 text-rose-700">
            <AlertTriangle className="h-3 w-3" /> {t('complaints.overdueBy')}
          </span>
        )}
        {complaint.feedback && (
          <span className="chip bg-emerald-50 text-emerald-700">
            <ThumbsUp className="h-3 w-3" /> {complaint.feedback.rating}/5
          </span>
        )}
        {complaint.duplicates && complaint.duplicates.some((d) => d.status === 'PENDING') && (
          <span className="chip bg-orange-50 text-orange-700">
            <AlertTriangle className="h-3 w-3" /> {t('complaints.duplicateWarning')}
          </span>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted-foreground">
        {categoryName && <span className="font-medium text-foreground/70">{categoryName}</span>}
        {complaint.address && (
          <span className="inline-flex min-w-0 items-center gap-1">
            <MapPin className="h-3 w-3 shrink-0" />
            <span className="truncate">{complaint.ward ? `${complaint.ward} · ` : ''}{complaint.address}</span>
          </span>
        )}
        <span className="inline-flex items-center gap-1">
          <CalendarClock className="h-3 w-3" /> {timeAgo(complaint.createdAt)}
        </span>
        {showCitizen && complaint.reportedBy && (
          <span className="inline-flex items-center gap-1">
            <User className="h-3 w-3" /> {complaint.reportedBy.name}
          </span>
        )}
        {complaint.assignedWorker && (
          <span className="inline-flex items-center gap-1">
            <User className="h-3 w-3" /> {complaint.assignedWorker.name}
          </span>
        )}
      </div>

      {complaint.status === 'COMPLETED_PENDING_REVIEW' && (
        <div className="mt-3 flex items-center gap-2 rounded-xl bg-orange-50 px-3 py-2 text-xs font-medium text-orange-800">
          <MessageSquare className="h-3.5 w-3.5" />
          {t('dashboard.awaitingReview')} · {formatDate(complaint.updatedAt)}
        </div>
      )}
    </Link>
  );
}
