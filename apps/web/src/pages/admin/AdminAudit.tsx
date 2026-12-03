import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { ChevronLeft, ChevronRight, ScrollText, Search, ShieldCheck } from 'lucide-react';
import { auditApi } from '../../lib/api';
import { PageHeader } from '../../components/PageHeader';
import { Button } from '../../components/ui/button';
import { Input, Select } from '../../components/ui/input';
import { Avatar } from '../../components/Avatar';
import { EmptyState, Skeleton } from '../../components/ui/feedback';
import { formatDate, timeAgo } from '../../lib/utils';

interface AuditEntry {
  id: string;
  action: string;
  entity: string;
  entityId?: string | null;
  metadata?: Record<string, unknown> | null;
  ip?: string | null;
  userAgent?: string | null;
  createdAt: string;
  actor?: { id: string; name: string; email: string; role: string } | null;
}

interface AuditResponse {
  data: AuditEntry[];
  meta: { page: number; limit: number; total: number; pages: number };
}

const ENTITIES = ['', 'Complaint', 'User', 'Department', 'Category', 'Auth'];
const ACTIONS = [
  '',
  'CREATE_COMPLAINT',
  'UPDATE_COMPLAINT_STATUS',
  'ASSIGN_DEPARTMENT',
  'ASSIGN_WORKER',
  'VERIFY_COMPLAINT',
  'REJECT_COMPLAINT',
  'RESOLVE_COMPLAINT',
  'REOPEN_COMPLAINT',
  'ESCALATE_COMPLAINT',
  'UPDATE_USER_STATUS',
  'UPDATE_USER',
  'LOGIN',
];

export default function AdminAuditPage() {
  const { t } = useTranslation();
  const [entity, setEntity] = useState('');
  const [action, setAction] = useState('');
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [page, setPage] = useState(1);

  useEffect(() => {
    const timeout = setTimeout(() => {
      setDebounced(search);
      setPage(1);
    }, 350);
    return () => clearTimeout(timeout);
  }, [search]);

  useEffect(() => {
    setPage(1);
  }, [entity, action]);

  const { data, isLoading } = useQuery({
    queryKey: ['audit', { entity, action, page }],
    queryFn: () =>
      auditApi.list({
        page,
        limit: 20,
        ...(entity ? { entity } : {}),
        ...(action ? { action } : {}),
      }) as Promise<AuditResponse>,
    placeholderData: (previous) => previous,
  });

  const filtered = (data?.data || []).filter((entry) => {
    if (!debounced) return true;
    const value = debounced.toLowerCase();
    return (
      entry.action.toLowerCase().includes(value) ||
      entry.entity.toLowerCase().includes(value) ||
      entry.actor?.name?.toLowerCase().includes(value) ||
      entry.actor?.email?.toLowerCase().includes(value)
    );
  });

  return (
    <div>
      <PageHeader
        title={t('admin.auditTitle')}
        subtitle={t('admin.auditSubtitle')}
        actions={
          <span className="chip bg-civic-50 text-civic-700">
            <ShieldCheck className="h-3.5 w-3.5" /> {data?.meta.total ?? 0} {t('common.results')}
          </span>
        }
      />

      <div className="mt-4 grid gap-2 sm:grid-cols-[1fr_10rem_12rem]">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground/60" />
          <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={t('common.search')} className="pl-10" />
        </div>
        <Select value={entity} onChange={(event) => setEntity(event.target.value)} aria-label={t('admin.entity')}>
          {ENTITIES.map((value) => (
            <option key={value || 'all'} value={value}>
              {value || t('admin.entity')} {value ? '' : `· ${t('common.all')}`}
            </option>
          ))}
        </Select>
        <Select value={action} onChange={(event) => setAction(event.target.value)} aria-label={t('admin.action')}>
          {ACTIONS.map((value) => (
            <option key={value || 'all'} value={value}>
              {value || t('admin.action')} {value ? '' : `· ${t('common.all')}`}
            </option>
          ))}
        </Select>
      </div>

      <div className="mt-4 overflow-hidden rounded-2xl border border-border/70 bg-white">
        <div className="hidden grid-cols-[1.2fr_1.2fr_1fr_1fr_0.7fr] gap-3 border-b border-border/70 bg-muted/40 px-4 py-2.5 text-[10px] font-bold uppercase tracking-wide text-muted-foreground lg:grid">
          <span>{t('admin.actor')}</span>
          <span>{t('admin.action')}</span>
          <span>{t('admin.entity')}</span>
          <span>{t('admin.timestamp')}</span>
          <span>{t('admin.ip')}</span>
        </div>

        {isLoading && (
          <div className="space-y-2 p-3">
            {Array.from({ length: 8 }).map((_, index) => <Skeleton key={index} className="h-12 w-full" />)}
          </div>
        )}

        {filtered.map((entry) => (
          <div key={entry.id} className="grid gap-2 border-b border-border/50 px-4 py-3 last:border-0 lg:grid-cols-[1.2fr_1.2fr_1fr_1fr_0.7fr] lg:items-center">
            <div className="flex min-w-0 items-center gap-2.5">
              <Avatar name={entry.actor?.name} size="sm" />
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold">{entry.actor?.name || 'System'}</p>
                <p className="truncate text-[10px] text-muted-foreground">{entry.actor?.email || entry.actor?.role || '—'}</p>
              </div>
            </div>
            <div className="min-w-0">
              <p className="truncate font-mono text-[11px] font-semibold text-civic-800">{entry.action}</p>
              {entry.metadata && (
                <p className="truncate text-[10px] text-muted-foreground">{JSON.stringify(entry.metadata).slice(0, 90)}</p>
              )}
            </div>
            <p className="truncate text-xs text-muted-foreground">
              {entry.entity}
              {entry.entityId ? <span className="block truncate text-[10px] text-muted-foreground/70">{entry.entityId}</span> : null}
            </p>
            <p className="text-xs text-muted-foreground">
              {formatDate(entry.createdAt, true)}
              <span className="block text-[10px] text-muted-foreground/70">{timeAgo(entry.createdAt)}</span>
            </p>
            <p className="truncate font-mono text-[10px] text-muted-foreground">{entry.ip || '—'}</p>
          </div>
        ))}
      </div>

      {!isLoading && filtered.length === 0 && (
        <EmptyState className="mt-4" icon={<ScrollText className="h-6 w-6" />} title={t('admin.noAudit')} description={t('admin.auditSubtitle')} />
      )}

      {data && data.meta.pages > 1 && (
        <div className="mt-4 flex items-center justify-center gap-2">
          <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>
            <ChevronLeft className="h-3.5 w-3.5" /> {t('common.previous')}
          </Button>
          <span className="px-2 text-xs text-muted-foreground">{data.meta.page} / {data.meta.pages}</span>
          <Button variant="outline" size="sm" disabled={page >= data.meta.pages} onClick={() => setPage((value) => value + 1)}>
            {t('common.next')} <ChevronRight className="h-3.5 w-3.5" />
          </Button>
        </div>
      )}
    </div>
  );
}
