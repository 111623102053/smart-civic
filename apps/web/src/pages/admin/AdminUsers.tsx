import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Search,
  ShieldCheck,
  ShieldX,
  UserCheck,
  UserX,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import { apiErrorMessage, catalogApi, usersApi } from '../../lib/api';
import type { Role, User } from '../../lib/types';
import { PageHeader } from '../../components/PageHeader';
import { Avatar } from '../../components/Avatar';
import { StatusBadge } from '../../components/Badges';
import { Button } from '../../components/ui/button';
import { Input, Label, Select, Textarea } from '../../components/ui/input';
import { Modal } from '../../components/ui/modal';
import { EmptyState, Skeleton, Tabs } from '../../components/ui/feedback';
import { formatDate, timeAgo } from '../../lib/utils';

interface UserRow extends User {
  _count?: { reportedComplaints?: number; assignedComplaints?: number };
}

interface UserListResponse {
  data: UserRow[];
  meta: { page: number; limit: number; total: number; pages: number };
}

const ROLE_OPTIONS: Array<{ value: '' | Role; labelKey: string }> = [
  { value: '', labelKey: 'common.all' },
  { value: 'CITIZEN', labelKey: 'roles.CITIZEN' },
  { value: 'OFFICER', labelKey: 'roles.OFFICER' },
  { value: 'WORKER', labelKey: 'roles.WORKER' },
  { value: 'ADMIN', labelKey: 'roles.ADMIN' },
];

export default function AdminUsersPage() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [status, setStatus] = useState('PENDING');
  const [role, setRole] = useState<'' | Role>('');
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<UserRow | null>(null);
  const [nextStatus, setNextStatus] = useState<'ACTIVE' | 'REJECTED' | 'SUSPENDED'>('ACTIVE');
  const [reason, setReason] = useState('');
  const [departmentId, setDepartmentId] = useState('');

  useEffect(() => {
    const timeout = setTimeout(() => {
      setDebounced(search);
      setPage(1);
    }, 350);
    return () => clearTimeout(timeout);
  }, [search]);

  useEffect(() => {
    setPage(1);
  }, [status, role]);

  const { data: departments = [] } = useQuery({ queryKey: ['departments'], queryFn: () => catalogApi.departments() });
  const { data: stats } = useQuery({ queryKey: ['user-stats'], queryFn: usersApi.stats });

  const params = {
    page,
    limit: 12,
    ...(status ? { status } : {}),
    ...(role ? { role } : {}),
    ...(debounced ? { search: debounced } : {}),
  };

  const { data, isLoading } = useQuery({
    queryKey: ['users', params],
    queryFn: () => usersApi.list(params) as Promise<UserListResponse>,
    placeholderData: (previous) => previous,
  });

  const mutation = useMutation({
    mutationFn: () =>
      usersApi.setStatus(
        selected!.id,
        nextStatus,
        nextStatus === 'ACTIVE' ? undefined : reason || undefined,
      ),
    onSuccess: () => {
      toast.success(
        nextStatus === 'ACTIVE'
          ? t('admin.userApproved')
          : nextStatus === 'REJECTED'
            ? t('admin.userRejected')
            : t('admin.userSuspended'),
      );
      void queryClient.invalidateQueries({ queryKey: ['users'] });
      void queryClient.invalidateQueries({ queryKey: ['user-stats'] });
      setSelected(null);
      setReason('');
      setDepartmentId('');
    },
    onError: (error) => toast.error(apiErrorMessage(error, t('common.somethingWrong'))),
  });

  const openFor = (user: UserRow, target: 'ACTIVE' | 'REJECTED' | 'SUSPENDED') => {
    setSelected(user);
    setNextStatus(target);
    setReason('');
    setDepartmentId(user.departmentId || '');
  };

  const needsDepartment = selected?.role === 'OFFICER' || selected?.role === 'WORKER';

  const approveDirect = async (user: UserRow) => {
    try {
      await usersApi.setStatus(user.id, 'ACTIVE', undefined);
      toast.success(t('admin.userApproved'));
      void queryClient.invalidateQueries({ queryKey: ['users'] });
      void queryClient.invalidateQueries({ queryKey: ['user-stats'] });
    } catch (error) {
      toast.error(apiErrorMessage(error, t('common.somethingWrong')));
    }
  };

  return (
    <div>
      <PageHeader
        title={t('admin.usersTitle')}
        subtitle={t('admin.usersSubtitle')}
        actions={
          <span className="chip bg-civic-50 text-civic-700">
            <Users className="h-3.5 w-3.5" /> {stats?.total ?? 0} {t('common.results')}
          </span>
        }
      />

      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[
          { label: t('admin.totalUsers'), value: stats?.total, tone: 'bg-civic-50 text-civic-700' },
          { label: t('admin.pendingUsers'), value: stats?.pending, tone: 'bg-amber-50 text-amber-700' },
          { label: t('admin.officers'), value: stats?.officers, tone: 'bg-sky-50 text-sky-700' },
          { label: t('admin.workers'), value: stats?.workers, tone: 'bg-violet-50 text-violet-700' },
        ].map((item) => (
          <div key={item.label} className="surface flex items-center gap-3 p-3">
            <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${item.tone}`}>
              <ShieldCheck className="h-4 w-4" />
            </span>
            <div>
              <p className="font-display text-lg font-extrabold">{item.value ?? '—'}</p>
              <p className="text-[10px] font-medium text-muted-foreground">{item.label}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="mt-4 flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground/60" />
          <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={t('admin.searchUsers')} className="pl-10" />
        </div>
        <Select value={role} onChange={(event) => setRole(event.target.value as '' | Role)} className="sm:w-44">
          {ROLE_OPTIONS.map((option) => (
            <option key={option.value || 'all'} value={option.value}>
              {t(option.labelKey)}
            </option>
          ))}
        </Select>
      </div>

      <div className="mt-3">
        <Tabs
          value={status}
          onChange={setStatus}
          tabs={[
            { value: '', label: t('common.all') },
            { value: 'PENDING', label: t('admin.pending'), count: stats?.pending },
            { value: 'ACTIVE', label: t('admin.active') },
            { value: 'SUSPENDED', label: t('admin.suspended') },
            { value: 'REJECTED', label: t('admin.rejected') },
          ]}
        />
      </div>

      <div className="mt-4 overflow-hidden rounded-2xl border border-border/70 bg-white">
        <div className="hidden grid-cols-[2fr_1fr_1fr_1fr_auto] gap-3 border-b border-border/70 bg-muted/40 px-4 py-2.5 text-[10px] font-bold uppercase tracking-wide text-muted-foreground lg:grid">
          <span>{t('admin.usersTitle')}</span>
          <span>{t('admin.role')}</span>
          <span>{t('common.status')}</span>
          <span>{t('admin.joined')}</span>
          <span className="text-right">{t('common.actions')}</span>
        </div>

        {isLoading && (
          <div className="space-y-2 p-3">
            {Array.from({ length: 6 }).map((_, index) => (
              <Skeleton key={index} className="h-16 w-full" />
            ))}
          </div>
        )}

        {!isLoading &&
          data?.data.map((item) => (
            <div
              key={item.id}
              className="grid gap-3 border-b border-border/50 px-4 py-3 last:border-0 lg:grid-cols-[2fr_1fr_1fr_1fr_auto] lg:items-center"
            >
              <div className="flex min-w-0 items-center gap-3">
                <Avatar name={item.name} size="md" />
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">{item.name}</p>
                  <p className="truncate text-xs text-muted-foreground">{item.email}</p>
                  <p className="truncate text-[10px] text-muted-foreground/70">
                    {item.phone || item.employeeId || item.department?.name || '—'}
                    {item._count ? ` · ${item._count.reportedComplaints || 0} reports` : ''}
                  </p>
                </div>
              </div>
              <div className="text-xs">
                <span className="chip bg-muted text-foreground/70">{t(`roles.${item.role}`)}</span>
              </div>
              <div className="flex items-center gap-2 text-xs">
                <StatusBadge status={item.status} />
                {item.status === 'PENDING' && (
                  <span className="text-[10px] text-amber-700">{timeAgo(item.createdAt)}</span>
                )}
              </div>
              <div className="text-xs text-muted-foreground">
                <p>{formatDate(item.createdAt)}</p>
                {item.lastLoginAt && <p className="text-[10px]">{t('admin.lastLogin')}: {formatDate(item.lastLoginAt)}</p>}
              </div>
              <div className="flex flex-wrap justify-end gap-1.5">
                {item.status === 'PENDING' && (
                  <>
                    {item.role === 'OFFICER' || item.role === 'WORKER' ? (
                      <Button size="sm" onClick={() => openFor(item, 'ACTIVE')}>
                        <UserCheck className="h-3.5 w-3.5" /> {t('admin.approve')}
                      </Button>
                    ) : (
                      <Button size="sm" onClick={() => void approveDirect(item)}>
                        <CheckCircle2 className="h-3.5 w-3.5" /> {t('admin.approve')}
                      </Button>
                    )}
                    <Button size="sm" variant="outline" onClick={() => openFor(item, 'REJECTED')}>
                      <UserX className="h-3.5 w-3.5" /> {t('admin.reject')}
                    </Button>
                  </>
                )}
                {item.status === 'ACTIVE' && item.role !== 'ADMIN' && (
                  <Button size="sm" variant="outline" onClick={() => openFor(item, 'SUSPENDED')}>
                    <ShieldX className="h-3.5 w-3.5" /> {t('admin.suspend')}
                  </Button>
                )}
                {(item.status === 'SUSPENDED' || item.status === 'REJECTED') && (
                  <Button size="sm" onClick={() => openFor(item, 'ACTIVE')}>
                    {t('admin.activate')}
                  </Button>
                )}
              </div>
            </div>
          ))}
      </div>

      {!isLoading && data?.data.length === 0 && (
        <EmptyState className="mt-4" icon={<Users className="h-6 w-6" />} title={t('common.noData')} description={t('admin.usersSubtitle')} />
      )}

      {data && data.meta.pages > 1 && (
        <div className="mt-4 flex items-center justify-center gap-2">
          <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>
            <ChevronLeft className="h-3.5 w-3.5" /> {t('common.previous')}
          </Button>
          <span className="px-2 text-xs text-muted-foreground">
            {data.meta.page} / {data.meta.pages}
          </span>
          <Button variant="outline" size="sm" disabled={page >= data.meta.pages} onClick={() => setPage((value) => value + 1)}>
            {t('common.next')} <ChevronRight className="h-3.5 w-3.5" />
          </Button>
        </div>
      )}

      <Modal
        open={!!selected}
        onClose={() => setSelected(null)}
        title={
          nextStatus === 'ACTIVE'
            ? `${t('admin.approve')} · ${selected?.name || ''}`
            : nextStatus === 'REJECTED'
              ? `${t('admin.reject')} · ${selected?.name || ''}`
              : `${t('admin.suspend')} · ${selected?.name || ''}`
        }
        description={selected?.email}
        footer={
          <>
            <Button variant="outline" onClick={() => setSelected(null)} disabled={mutation.isPending}>
              {t('common.cancel')}
            </Button>
            <Button
              variant={nextStatus === 'REJECTED' || nextStatus === 'SUSPENDED' ? 'destructive' : 'default'}
              onClick={() => mutation.mutate()}
              loading={mutation.isPending}
              disabled={nextStatus !== 'ACTIVE' && reason.trim().length < 3}
            >
              {t('common.confirm')}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="flex items-center gap-2 rounded-xl bg-muted/50 p-3">
            <Avatar name={selected?.name} size="sm" />
            <div>
              <p className="text-sm font-semibold">{selected?.name}</p>
              <p className="text-xs text-muted-foreground">{selected ? t(`roles.${selected.role}`) : ''}</p>
            </div>
          </div>
          {nextStatus === 'ACTIVE' && needsDepartment && (
            <div>
              <Label>{t('auth.department')}</Label>
              <Select value={departmentId} onChange={(event) => setDepartmentId(event.target.value)}>
                <option value="">{t('auth.selectDepartment')}</option>
                {departments.map((department) => (
                  <option key={department.id} value={department.id}>
                    {department.name}
                  </option>
                ))}
              </Select>
              <p className="mt-1 text-[11px] text-muted-foreground">
                {selected?.role === 'OFFICER'
                  ? 'An officer must belong to a department before approval.'
                  : 'Optional for field workers.'}
              </p>
            </div>
          )}
          {nextStatus !== 'ACTIVE' && (
            <div>
              <Label>{t('complaints.reason')}</Label>
              <Textarea rows={3} value={reason} onChange={(event) => setReason(event.target.value)} placeholder={t('complaints.reasonPlaceholder')} />
              <p className="mt-1 text-[11px] text-muted-foreground">This reason is shared with the user and recorded in the audit log.</p>
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
}
