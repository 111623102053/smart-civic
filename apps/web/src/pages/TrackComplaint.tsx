import { FormEvent, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import { AlertCircle, ArrowRight, CalendarClock, MapPin, Search, ShieldCheck, Star } from 'lucide-react';
import { complaintsApi, apiErrorMessage } from '../lib/api';
import { PageHeader } from '../components/PageHeader';
import { StatusBadge, PriorityBadge } from '../components/Badges';
import { Timeline } from '../components/Timeline';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { formatDate, isOverdue, mediaUrl } from '../lib/utils';

export default function TrackComplaintPage() {
  const { t, i18n } = useTranslation();
  const [params, setParams] = useSearchParams();
  const [input, setInput] = useState(params.get('id') || '');
  const [trackingId, setTrackingId] = useState(params.get('id') || '');

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['track', trackingId],
    queryFn: () => complaintsApi.track(trackingId),
    enabled: !!trackingId,
    retry: false,
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const value = input.trim().toUpperCase();
    if (!value) return;
    setParams({ id: value });
    setTrackingId(value);
  };

  return (
    <div className="container max-w-3xl py-10 sm:py-14">
      <PageHeader
        title={t('complaints.trackTitle')}
        subtitle={t('complaints.trackSubtitle')}
        eyebrow={
          <span className="inline-flex items-center gap-1.5 rounded-full bg-civic-50 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-civic-700">
            <ShieldCheck className="h-3.5 w-3.5" /> {t('common.online')}
          </span>
        }
      />

      <form onSubmit={submit} className="surface mt-6 flex flex-col gap-2 p-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground/60" />
          <Input
            value={input}
            onChange={(event) => setInput(event.target.value.toUpperCase())}
            placeholder={t('complaints.trackPlaceholder')}
            className="pl-10 font-mono tracking-wide"
            aria-label={t('common.trackingId')}
          />
        </div>
        <Button type="submit" size="lg" className="sm:w-36" disabled={!input.trim()} loading={isLoading}>
          {t('complaints.trackButton')}
        </Button>
      </form>
      <p className="mt-2 text-xs text-muted-foreground">{t('complaints.trackHint')}</p>

      {isError && (
        <div className="mt-5 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <p>{apiErrorMessage(error, t('complaints.trackNotFound'))}</p>
            <button type="button" onClick={() => void refetch()} className="mt-1 text-xs font-semibold underline">
              {t('common.retry')}
            </button>
          </div>
        </div>
      )}

      {data && (
        <div className="mt-6 space-y-4 animate-fade-up">
          <div className="surface p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">{data.trackingId}</p>
                <h2 className="mt-1 font-display text-xl font-bold text-foreground">{data.title}</h2>
              </div>
              <div className="flex flex-wrap gap-2">
                <StatusBadge status={data.status} />
                <PriorityBadge priority={data.priority} />
              </div>
            </div>

            <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{data.description}</p>

            <div className="mt-4 grid gap-3 rounded-xl bg-muted/50 p-3.5 text-xs sm:grid-cols-2">
              <div className="flex items-start gap-2">
                <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-civic-600" />
                <div>
                  <p className="font-semibold text-foreground/80">{t('complaints.location')}</p>
                  <p className="text-muted-foreground">
                    {[data.ward, data.address].filter(Boolean).join(' · ') || t('complaints.noLocation')}
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-2">
                <CalendarClock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-civic-600" />
                <div>
                  <p className="font-semibold text-foreground/80">{t('common.createdAt')}</p>
                  <p className="text-muted-foreground">{formatDate(data.createdAt, true)}</p>
                </div>
              </div>
              {data.category && (
                <div>
                  <p className="font-semibold text-foreground/80">{t('common.category')}</p>
                  <p className="text-muted-foreground">{i18n.language === 'ta' ? data.category.nameTa : data.category.name}</p>
                </div>
              )}
              {data.department && (
                <div>
                  <p className="font-semibold text-foreground/80">{t('common.department')}</p>
                  <p className="text-muted-foreground">{i18n.language === 'ta' ? data.department.nameTa : data.department.name}</p>
                </div>
              )}
            </div>

            {data.dueAt && (
              <p className={`mt-3 text-xs font-semibold ${isOverdue(data.dueAt, data.status) ? 'text-rose-600' : 'text-muted-foreground'}`}>
                {t('common.dueDate')}: {formatDate(data.dueAt, true)}
              </p>
            )}

            {data.resolutionNote && (
              <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
                <p className="font-semibold">{t('complaints.approveCompletion')}</p>
                <p className="mt-0.5">{data.resolutionNote}</p>
              </div>
            )}
          </div>

          {data.images && data.images.length > 0 && (
            <div className="surface p-4">
              <h3 className="mb-2 text-sm font-bold">{t('complaints.photos')}</h3>
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                {data.images.map((image: { id: string; url: string; caption?: string | null }) => (
                  <a key={image.id} href={mediaUrl(image.url)} target="_blank" rel="noreferrer" className="aspect-square overflow-hidden rounded-xl border border-border bg-muted">
                    <img src={mediaUrl(image.url)} alt={image.caption || 'Complaint photo'} className="h-full w-full object-cover transition hover:scale-105" loading="lazy" />
                  </a>
                ))}
              </div>
            </div>
          )}

          <div className="surface p-5">
            <h3 className="mb-3 text-sm font-bold">{t('complaints.timeline')}</h3>
            <Timeline entries={data.statusHistory} />
          </div>

          {data.feedback && (
            <div className="surface flex items-center gap-3 p-4">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                <Star className="h-5 w-5 fill-current" />
              </span>
              <div>
                <p className="text-sm font-semibold">{t('common.rating')}: {data.feedback.rating}/5</p>
                {data.feedback.comment && <p className="text-xs text-muted-foreground">{data.feedback.comment}</p>}
              </div>
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            <Link
              to="/login/citizen"
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-border bg-white px-4 text-sm font-semibold text-foreground/75 hover:border-civic-300"
            >
              {t('nav.report')} <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              to="/public-dashboard"
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-civic-700 px-4 text-sm font-semibold text-white hover:bg-civic-800"
            >
              {t('nav.publicDashboard')}
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
