import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import {
  AlertTriangle,
  ArrowLeft,
  Building2,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Clock3,
  Copy,
  Gauge,
  ImageIcon,
  MapPin,
  MessageSquare,
  PauseCircle,
  PlayCircle,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Star,
  User as UserIcon,
  Wrench,
} from 'lucide-react';
import { toast } from 'sonner';
import type { Complaint } from '../lib/types';
import { apiErrorMessage, catalogApi, complaintsApi, usersApi } from '../lib/api';
import { useAuth } from '../contexts/AuthContext';
import { useSocketEvent } from '../lib/socket';
import { cn, formatDate, hoursUntil, isOverdue, mediaUrl } from '../lib/utils';
import { PriorityBadge, StatusBadge } from './Badges';
import { CategoryIcon } from './CategoryIcon';
import { Timeline } from './Timeline';
import { ComplaintsMap } from './Map';
import { ImageUploader } from './ImageUploader';
import { Button } from './ui/button';
import { Input, Label, Select, Textarea } from './ui/input';
import { Modal } from './ui/modal';
import { Progress, Skeleton } from './ui/feedback';

type ActionKey =
  | 'verify'
  | 'reject'
  | 'assignDepartment'
  | 'assignWorker'
  | 'progress'
  | 'complete'
  | 'reviewApprove'
  | 'reviewReject'
  | 'reopen'
  | 'escalate'
  | 'hold'
  | 'feedback';

export function ComplaintDetailView({
  complaint,
  isLoading,
  isError,
  error,
  backTo,
  backLabel,
  onRefetch,
  showCitizen = true,
}: {
  complaint?: Complaint;
  isLoading?: boolean;
  isError?: boolean;
  error?: unknown;
  backTo: string;
  backLabel: string;
  onRefetch?: () => void;
  showCitizen?: boolean;
}) {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const isTa = i18n.language === 'ta';
  const [action, setAction] = useState<ActionKey | null>(null);
  const [note, setNote] = useState('');
  const [percent, setPercent] = useState(50);
  const [rating, setRating] = useState(5);
  const [departmentId, setDepartmentId] = useState('');
  const [workerId, setWorkerId] = useState('');
  const [dueAt, setDueAt] = useState('');
  const [images, setImages] = useState<string[]>([]);

  const { data: departments = [] } = useQuery({
    queryKey: ['departments'],
    queryFn: () => catalogApi.departments(),
    enabled: action === 'assignDepartment' || action === 'assignWorker',
  });
  const { data: workers = [] } = useQuery({
    queryKey: ['workers', complaint?.departmentId ?? 'none'],
    queryFn: () => usersApi.workers(undefined, complaint?.departmentId || undefined),
    enabled: action === 'assignWorker',
  });

  const totalImages =
    (complaint?.images?.length || 0) + (complaint?.progress?.length || 0);
  const dueIn = hoursUntil(complaint?.dueAt || undefined);
  const overdue = isOverdue(complaint?.dueAt, complaint?.status);

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['complaint', complaint?.id] });
    void queryClient.invalidateQueries({ queryKey: ['complaints'] });
    void queryClient.invalidateQueries({ queryKey: ['analytics'] });
    void queryClient.invalidateQueries({ queryKey: ['notifications'] });
    onRefetch?.();
  };

  const reset = () => {
    setAction(null);
    setNote('');
    setPercent(50);
    setImages([]);
    setDepartmentId('');
    setWorkerId('');
    setDueAt('');
    setRating(5);
  };

  const mutation = useMutation({
    mutationFn: async (payload?: { approve?: boolean }) => {
      if (!complaint || !action) return;
      switch (action) {
        case 'verify':
          return complaintsApi.verify(complaint.id, note || undefined);
        case 'reject':
          return complaintsApi.reject(complaint.id, note);
        case 'assignDepartment':
          return complaintsApi.assignDepartment(complaint.id, {
            departmentId,
            note: note || undefined,
            dueAt: dueAt ? new Date(dueAt).toISOString() : undefined,
          });
        case 'assignWorker':
          return complaintsApi.assignWorker(complaint.id, {
            workerId,
            note: note || undefined,
          });
        case 'progress':
          return complaintsApi.progress(complaint.id, { note, percent, imageUrls: images });
        case 'complete':
          return complaintsApi.complete(complaint.id, { remarks: note, imageUrls: images });
        case 'reviewApprove':
          return complaintsApi.review(complaint.id, { approve: true, resolutionNote: note || undefined });
        case 'reviewReject':
          return complaintsApi.review(complaint.id, { approve: false, reason: note });
        case 'reopen':
          return complaintsApi.reopen(complaint.id, note);
        case 'escalate':
          return complaintsApi.escalate(complaint.id, note);
        case 'hold':
          return complaintsApi.hold(complaint.id, note);
        case 'feedback':
          return complaintsApi.feedback(complaint.id, { rating, comment: note || undefined });
      }
    },
    onSuccess: () => {
      toast.success(t('complaints.actionSuccess'));
      invalidate();
      reset();
    },
    onError: (err) => toast.error(apiErrorMessage(err, t('common.somethingWrong'))),
  });

  const quickMutation = useMutation({
    mutationFn: async (type: 'accept' | 'start') => {
      if (!complaint) return;
      return type === 'accept' ? complaintsApi.accept(complaint.id) : complaintsApi.start(complaint.id);
    },
    onSuccess: () => {
      toast.success(t('complaints.actionSuccess'));
      invalidate();
    },
    onError: (err) => toast.error(apiErrorMessage(err, t('common.somethingWrong'))),
  });

  useSocketEvent('complaint:updated', () => {
    if (complaint) void queryClient.invalidateQueries({ queryKey: ['complaint', complaint.id] });
  });

  const actions = complaint?.permissions;
  const canHold =
    !!user &&
    (user.role === 'ADMIN' || user.role === 'OFFICER') &&
    !['RESOLVED', 'REJECTED', 'DUPLICATE', 'ON_HOLD'].includes(complaint?.status || '');
  const hasWorkflowActions =
    !!actions &&
    (actions.canVerify ||
      actions.canReject ||
      actions.canAssignDepartment ||
      actions.canAssignWorker ||
      actions.canAccept ||
      actions.canStart ||
      actions.canUpdateProgress ||
      actions.canComplete ||
      actions.canReview ||
      actions.canEscalate ||
      canHold);

  const imageGroups = useMemo(() => {
    const groups: Record<string, Complaint['images']> = {};
    for (const image of complaint?.images || []) {
      groups[image.kind] = [...(groups[image.kind] || []), image];
    }
    return groups;
  }, [complaint?.images]);

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-60" />
        <Skeleton className="h-52 w-full rounded-2xl" />
        <div className="grid gap-4 lg:grid-cols-[1.6fr_1fr]">
          <Skeleton className="h-80 w-full rounded-2xl" />
          <Skeleton className="h-80 w-full rounded-2xl" />
        </div>
      </div>
    );
  }

  if (isError || !complaint) {
    return (
      <div className="surface p-8 text-center">
        <AlertTriangle className="mx-auto h-8 w-8 text-amber-500" />
        <p className="mt-2 font-semibold">{t('errors.notFoundTitle')}</p>
        <p className="mt-1 text-sm text-muted-foreground">{apiErrorMessage(error, t('common.somethingWrong'))}</p>
        <div className="mt-4 flex justify-center gap-2">
          <Button variant="outline" onClick={() => onRefetch?.()}>
            {t('common.retry')}
          </Button>
          <Link
            to={backTo}
            className="inline-flex h-10 items-center rounded-xl bg-civic-700 px-4 text-sm font-semibold text-white"
          >
            {backLabel}
          </Link>
        </div>
      </div>
    );
  }

  const allStatusHistory = complaint.statusHistory || [];

  const copyId = async () => {
    await navigator.clipboard.writeText(complaint.trackingId);
    toast.success(t('common.copied'));
  };

  const dueTone = overdue ? 'text-rose-600' : dueIn !== null && dueIn <= 24 ? 'text-amber-600' : 'text-muted-foreground';

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Link to={backTo} className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted-foreground hover:text-civic-700">
          <ArrowLeft className="h-4 w-4" /> {backLabel}
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void copyId()}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-white px-3 text-xs font-semibold text-foreground/70 hover:border-civic-300"
          >
            <Copy className="h-3.5 w-3.5" /> {complaint.trackingId}
          </button>
          <Button variant="outline" size="sm" onClick={() => onRefetch?.()}>
            <RotateCcw className="h-3.5 w-3.5" /> {t('common.refresh')}
          </Button>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.6fr_1fr]">
        <div className="space-y-4">
          <section className="surface overflow-hidden">
            <div className="border-b border-border/60 bg-gradient-to-br from-civic-50/80 to-white px-5 py-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <StatusBadge status={complaint.status} />
                    <PriorityBadge priority={complaint.priority} />
                    {complaint.isDuplicate && (
                      <span className="chip bg-stone-200 text-stone-700">
                        <AlertTriangle className="h-3 w-3" /> {t('status.DUPLICATE')}
                      </span>
                    )}
                  </div>
                  <h1 className="mt-2.5 font-display text-xl font-extrabold tracking-tight text-foreground sm:text-2xl">
                    {complaint.title}
                  </h1>
                  <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{complaint.description}</p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-x-4 gap-y-3 p-5 text-sm sm:grid-cols-3">
              <Fact icon={<MapPin className="h-4 w-4" />} label={t('complaints.location')}>
                {[complaint.ward, complaint.address].filter(Boolean).join(' · ') || t('complaints.noLocation')}
              </Fact>
              <Fact icon={<CalendarClock className="h-4 w-4" />} label={t('common.createdAt')}>
                {formatDate(complaint.createdAt, true)}
              </Fact>
              <Fact icon={<Clock3 className="h-4 w-4" />} label={t('common.dueDate')}>
                <span className={dueTone}>
                  {complaint.dueAt ? formatDate(complaint.dueAt, true) : '—'}
                  {overdue && ` · ${t('complaints.overdueBy')}`}
                </span>
              </Fact>
              <Fact icon={<Building2 className="h-4 w-4" />} label={t('common.department')}>
                {complaint.department ? (isTa ? complaint.department.nameTa : complaint.department.name) : t('complaints.unassigned')}
              </Fact>
              <Fact icon={<Wrench className="h-4 w-4" />} label={t('complaints.assignedWorker')}>
                {complaint.assignedWorker?.name || t('complaints.unassigned')}
              </Fact>
              <Fact icon={<UserIcon className="h-4 w-4" />} label={t('complaints.citizen')}>
                {showCitizen ? complaint.reportedBy?.name || '—' : '—'}
              </Fact>
              {complaint.category && (
                <Fact icon={<CategoryIcon name={complaint.category.icon} className="h-4 w-4" />} label={t('common.category')}>
                  {isTa ? complaint.category.nameTa : complaint.category.name}
                </Fact>
              )}
              {complaint.resolvedAt && (
                <Fact icon={<CheckCircle2 className="h-4 w-4" />} label={t('common.resolvedAt')}>
                  {formatDate(complaint.resolvedAt, true)}
                </Fact>
              )}
            </div>

            {complaint.resolutionNote && (
              <div className="mx-5 mb-5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-sm text-emerald-900">
                <p className="font-semibold">{t('complaints.resolutionNote')}</p>
                <p className="mt-0.5">{complaint.resolutionNote}</p>
              </div>
            )}
            {complaint.rejectionReason && (
              <div className="mx-5 mb-5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm text-rose-900">
                <p className="font-semibold">{t('complaints.rejectionReason')}</p>
                <p className="mt-0.5">{complaint.rejectionReason}</p>
              </div>
            )}
          </section>

          {(complaint.aiCategory || complaint.predictions?.length) && (
            <section className="surface p-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-base font-bold">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-saffron-50 text-saffron-700">
                    <Sparkles className="h-4 w-4" />
                  </span>
                  {t('complaints.aiInsights')}
                </h2>
                <span className="chip bg-saffron-50 text-[10px] text-saffron-700">AI</span>
              </div>
              <div className="mt-3 grid gap-3 sm:grid-cols-3">
                <div className="rounded-xl bg-muted/50 p-3">
                  <p className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">{t('complaints.suggestedCategory')}</p>
                  <p className="mt-1 text-sm font-semibold capitalize">{complaint.aiCategory?.replace(/-/g, ' ') || '—'}</p>
                  {complaint.aiCategoryConfidence != null && (
                    <p className="text-[11px] text-muted-foreground">
                      {Math.round(complaint.aiCategoryConfidence * 100)}% {t('complaints.confidence')}
                    </p>
                  )}
                </div>
                <div className="rounded-xl bg-muted/50 p-3">
                  <p className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">{t('complaints.suggestedPriority')}</p>
                  <div className="mt-1">
                    {complaint.aiPriority ? <PriorityBadge priority={complaint.aiPriority} /> : <p className="text-sm font-semibold">—</p>}
                  </div>
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    {t('complaints.prioritySource')}: {complaint.prioritySource === 'AI' ? t('complaints.ai') : complaint.prioritySource === 'CITIZEN' ? t('complaints.citizenSet') : complaint.prioritySource || '—'}
                  </p>
                </div>
                <div className="rounded-xl bg-muted/50 p-3">
                  <p className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">{t('complaints.predictedResolution')}</p>
                  <p className="mt-1 text-sm font-semibold">
                    {complaint.aiResolutionHours ? `≈ ${complaint.aiResolutionHours} ${t('complaints.hours')}` : '—'}
                  </p>
                </div>
              </div>
              {complaint.predictions && complaint.predictions.length > 0 && (
                <div className="mt-3 space-y-1.5">
                  {complaint.predictions.slice(0, 3).map((prediction) => (
                    <div key={prediction.id} className="flex items-center justify-between gap-2 rounded-lg border border-border/60 px-2.5 py-1.5 text-xs">
                      <span className="font-medium text-foreground/75">{prediction.label}</span>
                      <span className="text-muted-foreground">
                        {prediction.confidence != null ? `${Math.round(prediction.confidence * 100)}%` : ''} {prediction.model || ''}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {allStatusHistory.length > 0 && (
            <section className="surface p-5">
              <div className="mb-3 flex items-center justify-between gap-2">
                <h2 className="text-base font-bold">{t('complaints.timeline')}</h2>
                <span className="text-[11px] text-muted-foreground">{allStatusHistory.length} {t('complaints.history')}</span>
              </div>
              <Timeline entries={allStatusHistory} />
            </section>
          )}

          {complaint.progress && complaint.progress.length > 0 && (
            <section className="surface p-5">
              <h2 className="mb-3 text-base font-bold">{t('complaints.progress')}</h2>
              <div className="space-y-3">
                {[...complaint.progress].reverse().map((entry) => (
                  <div key={entry.id} className="rounded-xl border border-border/60 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-foreground/80">
                        {entry.worker?.name || t('complaints.workerContact')}
                      </p>
                      <span className="chip bg-civic-50 py-0 text-[10px] text-civic-700">{entry.percent}%</span>
                    </div>
                    <p className="mt-1 text-sm text-muted-foreground">{entry.note}</p>
                    <p className="mt-1 text-[10px] text-muted-foreground/70">{formatDate(entry.createdAt, true)}</p>
                  </div>
                ))}
              </div>
              <Progress value={complaint.progress[complaint.progress.length - 1]?.percent || 0} className="mt-3" />
            </section>
          )}

          {totalImages > 0 && (
            <section className="surface p-5">
              <h2 className="mb-3 flex items-center gap-1.5 text-base font-bold">
                <ImageIcon className="h-4 w-4" /> {t('complaints.photos')}
              </h2>
              <div className="space-y-4">
                {Object.entries(imageGroups).map(([kind, list]) => (
                  <div key={kind}>
                    <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
                      {t(`complaints.${kind === 'CITIZEN' ? 'citizenPhoto' : kind === 'PROGRESS' ? 'progressPhoto' : kind === 'COMPLETION' ? 'completionPhoto' : 'citizenPhoto'}`)}
                    </p>
                    <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                      {(list || []).map((image) => (
                        <a
                          key={image.id}
                          href={mediaUrl(image.url)}
                          target="_blank"
                          rel="noreferrer"
                          className="group aspect-square overflow-hidden rounded-xl border border-border bg-muted"
                        >
                          <img
                            src={mediaUrl(image.url)}
                            alt={image.caption || t('complaints.photos')}
                            className="h-full w-full object-cover transition group-hover:scale-105"
                            loading="lazy"
                          />
                        </a>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {complaint.duplicates && complaint.duplicates.length > 0 && (
            <DuplicateSection complaint={complaint} onDone={invalidate} />
          )}

          {complaint.latitude && complaint.longitude ? (
            <section className="surface overflow-hidden p-2.5">
              <div className="flex items-center justify-between px-2 py-1.5">
                <h2 className="text-base font-bold">{t('complaints.location')}</h2>
                <a
                  href={`https://www.google.com/maps?q=${complaint.latitude},${complaint.longitude}`}
                  target="_blank"
                  rel="noreferrer"
                  className="text-xs font-semibold text-civic-700 hover:underline"
                >
                  {t('complaints.openInMaps')}
                </a>
              </div>
              <ComplaintsMap complaints={[complaint]} height={260} zoom={15} />
            </section>
          ) : null}

          {complaint.feedback && (
            <section className="surface flex items-start gap-3 p-5">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                <Star className="h-5 w-5 fill-current" />
              </span>
              <div>
                <p className="text-sm font-bold">{t('common.rating')}: {complaint.feedback.rating}/5</p>
                {complaint.feedback.comment && <p className="mt-0.5 text-sm text-muted-foreground">{complaint.feedback.comment}</p>}
              </div>
            </section>
          )}
        </div>

        <aside className="space-y-4 lg:sticky lg:top-20 lg:self-start">
          {hasWorkflowActions && (
            <section className="surface p-5">
              <h2 className="text-base font-bold">{t('common.actions')}</h2>
              <div className="mt-3 flex flex-col gap-2">
                {actions?.canAccept && (
                  <Button onClick={() => quickMutation.mutate('accept')} loading={quickMutation.isPending}>
                    <ClipboardCheck className="h-4 w-4" /> {t('complaints.accept')}
                  </Button>
                )}
                {actions?.canStart && (
                  <Button onClick={() => quickMutation.mutate('start')} loading={quickMutation.isPending}>
                    <PlayCircle className="h-4 w-4" /> {t('complaints.start')}
                  </Button>
                )}
                {actions?.canVerify && (
                  <Button onClick={() => setAction('verify')}>
                    <CheckCircle2 className="h-4 w-4" /> {t('complaints.verify')}
                  </Button>
                )}
                {actions?.canAssignDepartment && (
                  <Button onClick={() => setAction('assignDepartment')}>
                    <Building2 className="h-4 w-4" /> {t('complaints.assignDepartment')}
                  </Button>
                )}
                {actions?.canAssignWorker && (
                  <Button onClick={() => setAction('assignWorker')}>
                    <Wrench className="h-4 w-4" /> {t('complaints.assignWorker')}
                  </Button>
                )}
                {actions?.canUpdateProgress && (
                  <Button onClick={() => setAction('progress')}>
                    <Gauge className="h-4 w-4" /> {t('complaints.addProgress')}
                  </Button>
                )}
                {actions?.canComplete && (
                  <Button variant="saffron" onClick={() => setAction('complete')}>
                    <CheckCircle2 className="h-4 w-4" /> {t('complaints.complete')}
                  </Button>
                )}
                {actions?.canReview && (
                  <>
                    <Button variant="success" onClick={() => setAction('reviewApprove')}>
                      <CheckCircle2 className="h-4 w-4" /> {t('complaints.resolve')}
                    </Button>
                    <Button variant="outline" onClick={() => setAction('reviewReject')}>
                      {t('complaints.rejectCompletion')}
                    </Button>
                  </>
                )}
                {canHold && (
                  <Button variant="outline" onClick={() => setAction('hold')}>
                    <PauseCircle className="h-4 w-4" /> {t('complaints.hold')}
                  </Button>
                )}
                {actions?.canEscalate && (
                  <Button variant="outline" onClick={() => setAction('escalate')}>
                    <ShieldAlert className="h-4 w-4" /> {t('complaints.escalate')}
                  </Button>
                )}
                {actions?.canReopen && (
                  <Button variant="outline" onClick={() => setAction('reopen')}>
                    <RotateCcw className="h-4 w-4" /> {t('complaints.reopen')}
                  </Button>
                )}
                {actions?.canGiveFeedback && !complaint.feedback && (
                  <Button variant="saffron" onClick={() => setAction('feedback')}>
                    <Star className="h-4 w-4" /> {t('complaints.feedbackTitle')}
                  </Button>
                )}
                {actions?.canReject && (
                  <Button variant="destructive" onClick={() => setAction('reject')}>
                    {t('complaints.reject')}
                  </Button>
                )}
              </div>
            </section>
          )}

          {!hasWorkflowActions && !actions?.canGiveFeedback && (
            <section className="surface p-5">
              <h2 className="text-base font-bold">{t('common.actions')}</h2>
              <p className="mt-1.5 text-sm text-muted-foreground">{t('complaints.notAllowed')}</p>
            </section>
          )}

          <section className="surface p-5">
            <h2 className="text-base font-bold">{t('complaints.assignedTeam')}</h2>
            <div className="mt-3 space-y-3 text-sm">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-civic-50 text-civic-700">
                  <Wrench className="h-4 w-4" />
                </span>
                <div>
                  <p className="font-semibold text-foreground/85">{complaint.assignedWorker?.name || t('complaints.unassigned')}</p>
                  {complaint.assignedWorker?.phone && <p className="text-[11px] text-muted-foreground">{complaint.assignedWorker.phone}</p>}
                  {complaint.assignedWorker?.employeeId && <p className="text-[11px] text-muted-foreground">{complaint.assignedWorker.employeeId}</p>}
                </div>
              </div>
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-muted text-foreground/60">
                  <Building2 className="h-4 w-4" />
                </span>
                <div>
                  <p className="font-semibold text-foreground/85">
                    {complaint.department ? (isTa ? complaint.department.nameTa : complaint.department.name) : t('complaints.unassigned')}
                  </p>
                  {complaint.department?.contactPhone && <p className="text-[11px] text-muted-foreground">{complaint.department.contactPhone}</p>}
                </div>
              </div>
            </div>
          </section>

          {complaint.assignments && complaint.assignments.length > 0 && (
            <section className="surface p-5">
              <h2 className="text-base font-bold">{t('complaints.history')}</h2>
              <div className="mt-3 space-y-2.5">
                {complaint.assignments.slice(0, 5).map((assignment) => (
                  <div key={assignment.id} className="text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-semibold text-foreground/80">{assignment.worker?.name || '—'}</p>
                      <StatusBadge status={assignment.status} className="py-0 text-[9px]" />
                    </div>
                    <p className="text-[10px] text-muted-foreground">
                      {formatDate(assignment.assignedAt, true)} {assignment.assignedBy ? `· ${assignment.assignedBy.name}` : ''}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          )}
        </aside>
      </div>

      <ActionModal
        action={action}
        complaint={complaint}
        note={note}
        setNote={setNote}
        percent={percent}
        setPercent={setPercent}
        rating={rating}
        setRating={setRating}
        departmentId={departmentId}
        setDepartmentId={setDepartmentId}
        workerId={workerId}
        setWorkerId={setWorkerId}
        dueAt={dueAt}
        setDueAt={setDueAt}
        images={images}
        setImages={setImages}
        departments={departments}
        workers={workers}
        loading={mutation.isPending}
        onClose={reset}
        onSubmit={() => mutation.mutate(undefined)}
      />
    </div>
  );
}

function Fact({ icon, label, children }: { icon: React.ReactNode; label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
        <span className="text-civic-600">{icon}</span>
        {label}
      </div>
      <p className="mt-0.5 line-clamp-2 font-medium text-foreground/85">{children}</p>
    </div>
  );
}

function DuplicateSection({ complaint, onDone }: { complaint: Complaint; onDone: () => void }) {
  const { t } = useTranslation();
  const mutation = useMutation({
    mutationFn: ({ duplicateId, decision }: { duplicateId: string; decision: 'CONFIRM' | 'DISMISS' }) =>
      complaintsApi.reviewDuplicate(complaint.id, duplicateId, decision),
    onSuccess: () => {
      toast.success(t('complaints.actionSuccess'));
      onDone();
    },
    onError: (err) => toast.error(apiErrorMessage(err, t('common.somethingWrong'))),
  });

  const canReview = complaint.permissions?.canVerify || complaint.permissions?.canReject;

  return (
    <section className="surface p-5">
      <h2 className="flex items-center gap-1.5 text-base font-bold">
        <AlertTriangle className="h-4 w-4 text-amber-500" /> {t('complaints.duplicateWarning')}
      </h2>
      <div className="mt-3 space-y-2">
        {complaint.duplicates!.map((duplicate) => (
          <div key={duplicate.id} className="rounded-xl border border-amber-200 bg-amber-50/60 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-wide text-amber-700">
                  {duplicate.duplicateOf?.trackingId || duplicate.id}
                </p>
                <p className="truncate text-sm font-semibold text-amber-950">{duplicate.duplicateOf?.title || t('complaints.duplicateWarning')}</p>
                <p className="text-[11px] text-amber-800/80">
                  {Math.round((duplicate.score || 0) * 100)}% · {duplicate.status}
                </p>
              </div>
              {canReview && duplicate.status === 'PENDING' && (
                <div className="flex gap-1.5">
                  <Button
                    size="sm"
                    variant="destructive"
                    onClick={() => mutation.mutate({ duplicateId: duplicate.id, decision: 'CONFIRM' })}
                    loading={mutation.isPending}
                  >
                    {t('complaints.confirmDuplicate')}
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => mutation.mutate({ duplicateId: duplicate.id, decision: 'DISMISS' })}
                    loading={mutation.isPending}
                  >
                    {t('complaints.dismissDuplicate')}
                  </Button>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

function ActionModal({
  action,
  complaint,
  note,
  setNote,
  percent,
  setPercent,
  rating,
  setRating,
  departmentId,
  setDepartmentId,
  workerId,
  setWorkerId,
  dueAt,
  setDueAt,
  images,
  setImages,
  departments,
  workers,
  loading,
  onClose,
  onSubmit,
}: {
  action: ActionKey | null;
  complaint: Complaint;
  note: string;
  setNote: (value: string) => void;
  percent: number;
  setPercent: (value: number) => void;
  rating: number;
  setRating: (value: number) => void;
  departmentId: string;
  setDepartmentId: (value: string) => void;
  workerId: string;
  setWorkerId: (value: string) => void;
  dueAt: string;
  setDueAt: (value: string) => void;
  images: string[];
  setImages: (value: string[]) => void;
  departments: Awaited<ReturnType<typeof catalogApi.departments>>;
  workers: Awaited<ReturnType<typeof usersApi.workers>>;
  loading: boolean;
  onClose: () => void;
  onSubmit: () => void;
}) {
  const { t, i18n } = useTranslation();
  if (!action) return null;

  const titles: Record<ActionKey, string> = {
    verify: t('complaints.verify'),
    reject: t('complaints.reject'),
    assignDepartment: t('complaints.assignDepartment'),
    assignWorker: t('complaints.assignWorker'),
    progress: t('complaints.addProgress'),
    complete: t('complaints.complete'),
    reviewApprove: t('complaints.resolve'),
    reviewReject: t('complaints.rejectCompletion'),
    reopen: t('complaints.reopen'),
    escalate: t('complaints.escalate'),
    hold: t('complaints.hold'),
    feedback: t('complaints.feedbackTitle'),
  };
  const descriptions: Partial<Record<ActionKey, string>> = {
    reject: t('complaints.rejectionReason'),
    reopen: t('complaints.reopenReason'),
    complete: t('worker.completionHelp'),
    reviewReject: t('complaints.reason'),
  };

  const needsText = ['verify', 'reject', 'progress', 'complete', 'reviewApprove', 'reviewReject', 'reopen', 'escalate', 'hold', 'feedback'].includes(action);
  const needsImages = action === 'progress' || action === 'complete';
  const isFeedback = action === 'feedback';

  let valid = true;
  if (action === 'assignDepartment') valid = !!departmentId;
  else if (action === 'assignWorker') valid = !!workerId;
  else if (action === 'reject' || action === 'reopen' || action === 'escalate') valid = note.trim().length >= 5;
  else if (action === 'reviewReject') valid = note.trim().length >= 3;
  else if (action === 'hold') valid = note.trim().length >= 3;
  else if (action === 'verify' || action === 'reviewApprove') valid = true;
  else if (action === 'progress') valid = note.trim().length >= 3 && percent >= 1;
  else if (action === 'complete') valid = note.trim().length >= 5 && images.length > 0;

  return (
    <Modal
      open={!!action}
      onClose={onClose}
      title={titles[action]}
      description={descriptions[action] || complaint.trackingId}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={loading}>
            {t('common.cancel')}
          </Button>
          <Button
            onClick={onSubmit}
            loading={loading}
            disabled={!valid}
            variant={action === 'reject' || action === 'reviewReject' ? 'destructive' : action === 'complete' || action === 'feedback' ? 'saffron' : 'default'}
          >
            {t('common.submit')}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        {action === 'assignDepartment' && (
          <>
            <div>
              <Label>{t('complaints.selectDepartment')}</Label>
              <Select value={departmentId} onChange={(event) => setDepartmentId(event.target.value)}>
                <option value="">{t('complaints.selectDepartment')}</option>
                {departments.map((department) => (
                  <option key={department.id} value={department.id}>
                    {i18n.language === 'ta' ? department.nameTa : department.name}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label>{t('complaints.dueDate')}</Label>
              <Input type="datetime-local" value={dueAt} onChange={(event) => setDueAt(event.target.value)} />
            </div>
          </>
        )}

        {action === 'assignWorker' && (
          <div>
            <Label>{t('complaints.selectWorker')}</Label>
            <Select value={workerId} onChange={(event) => setWorkerId(event.target.value)}>
              <option value="">{t('complaints.selectWorker')}</option>
              {workers.map((worker) => (
                <option key={worker.id} value={worker.id}>
                  {worker.name}
                  {worker.zone ? ` · ${worker.zone}` : ''}
                </option>
              ))}
            </Select>
          </div>
        )}

        {action === 'progress' && (
          <div>
            <div className="mb-1 flex items-center justify-between">
              <Label className="mb-0">{t('worker.percent')}</Label>
              <span className="text-xs font-bold text-civic-700">{percent}%</span>
            </div>
            <input
              type="range"
              min={1}
              max={100}
              value={percent}
              onChange={(event) => setPercent(Number(event.target.value))}
              className="w-full accent-civic-600"
            />
          </div>
        )}

        {isFeedback && (
          <div>
            <Label>{t('common.rating')}</Label>
            <div className="flex gap-1.5">
              {[1, 2, 3, 4, 5].map((value) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setRating(value)}
                  className={cn(
                    'flex h-10 w-10 items-center justify-center rounded-xl border transition',
                    value <= rating ? 'border-amber-300 bg-amber-50 text-amber-500' : 'border-border bg-white text-muted-foreground/40',
                  )}
                  aria-label={`${value} star`}
                >
                  <Star className={cn('h-5 w-5', value <= rating && 'fill-current')} />
                </button>
              ))}
            </div>
          </div>
        )}

        {needsText && (
          <div>
            <Label>
              {action === 'complete'
                ? t('complaints.completionRemarks')
                : action === 'progress'
                  ? t('complaints.workNote')
                  : isFeedback
                    ? t('complaints.feedbackComment')
                    : t('complaints.note')}
            </Label>
            <Textarea
              rows={action === 'progress' || action === 'complete' ? 4 : 3}
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder={
                action === 'complete'
                  ? t('complaints.completionRemarksPlaceholder')
                  : action === 'progress'
                    ? t('complaints.workNotePlaceholder')
                    : t('complaints.reasonPlaceholder')
              }
            />
          </div>
        )}

        {needsImages && (
          <ImageUploader
            value={images}
            onChange={setImages}
            max={action === 'complete' ? 6 : 4}
            label={action === 'complete' ? t('worker.completionPhotos') : t('complaints.photos')}
            hint={action === 'complete' ? t('complaints.completionPhotoRequired') : t('complaints.imageHint')}
          />
        )}
      </div>
    </Modal>
  );
}
