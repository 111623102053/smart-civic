import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import { Filter, Search, SlidersHorizontal, X } from 'lucide-react';
import { catalogApi, complaintsApi, type ComplaintQuery } from '../lib/api';
import { ALL_STATUSES, ACTIVE_STATUSES } from '../lib/utils';
import { ComplaintCard } from './ComplaintCard';
import { PageHeader } from './PageHeader';
import { Button } from './ui/button';
import { Input, Select } from './ui/input';
import { EmptyState, Skeleton, Tabs } from './ui/feedback';

const PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];

export function ComplaintListPage({
  basePath,
  title,
  subtitle,
  showCitizen,
  showDepartmentFilter,
  action,
  defaultStatus = '',
  emptyDescription,
}: {
  basePath: string;
  title: string;
  subtitle?: string;
  showCitizen?: boolean;
  showDepartmentFilter?: boolean;
  action?: React.ReactNode;
  defaultStatus?: string;
  emptyDescription?: string;
}) {
  const { t, i18n } = useTranslation();
  const [searchParams] = useSearchParams();
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [status, setStatus] = useState(searchParams.get('status') || defaultStatus);
  const [priority, setPriority] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [overdue, setOverdue] = useState(false);
  const [page, setPage] = useState(1);
  const [showFilters, setShowFilters] = useState(false);
  const limit = 9;

  useEffect(() => {
    const timeout = setTimeout(() => {
      setDebounced(search);
      setPage(1);
    }, 350);
    return () => clearTimeout(timeout);
  }, [search]);

  useEffect(() => {
    setPage(1);
  }, [status, priority, categoryId, departmentId, overdue]);

  const { data: departments = [] } = useQuery({
    queryKey: ['departments'],
    queryFn: () => catalogApi.departments(),
  });
  const { data: categories = [] } = useQuery({
    queryKey: ['categories'],
    queryFn: () => catalogApi.categories(),
  });

  const query = useMemo<ComplaintQuery>(
    () => ({
      page,
      limit,
      sort: 'createdAt',
      order: 'desc',
      search: debounced || undefined,
      status: status || undefined,
      priority: priority || undefined,
      categoryId: categoryId || undefined,
      departmentId: departmentId || undefined,
      overdue: overdue ? 'true' : undefined,
    }),
    [page, debounced, status, priority, categoryId, departmentId, overdue],
  );

  const { data, isLoading, isFetching } = useQuery({
    queryKey: ['complaints', query],
    queryFn: () => complaintsApi.list(query),
    placeholderData: (previous) => previous,
  });

  const activeFilterCount = [status, priority, categoryId, departmentId, overdue ? '1' : ''].filter(Boolean).length;
  const clearFilters = () => {
    setStatus('');
    setPriority('');
    setCategoryId('');
    setDepartmentId('');
    setOverdue(false);
    setSearch('');
  };

  return (
    <div>
      <PageHeader
        title={title}
        subtitle={subtitle}
        actions={
          <>
            {action}
            <Button variant="outline" onClick={() => setShowFilters((value) => !value)} className="relative">
              <SlidersHorizontal className="h-4 w-4" /> {t('common.filters')}
              {activeFilterCount > 0 && (
                <span className="ml-1 rounded-full bg-civic-700 px-1.5 py-0.5 text-[10px] font-bold text-white">{activeFilterCount}</span>
              )}
            </Button>
          </>
        }
      />

      <div className="mt-4 flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground/60" />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t('complaints.searchPlaceholder')}
            className="pl-10 pr-9"
          />
          {search && (
            <button type="button" onClick={() => setSearch('')} className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-muted-foreground">
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
        <Select
          value={status}
          onChange={(event) => setStatus(event.target.value)}
          className="sm:w-52"
          aria-label={t('common.status')}
        >
          <option value="">{t('complaints.allStatuses')}</option>
          {ALL_STATUSES.map((value) => (
            <option key={value} value={value}>
              {t(`status.${value}`)}
            </option>
          ))}
        </Select>
      </div>

      {showFilters && (
        <div className="mt-2 grid gap-2 rounded-2xl border border-border/70 bg-white p-3 shadow-soft sm:grid-cols-2 lg:grid-cols-4 animate-fade-up">
          <Select value={priority} onChange={(event) => setPriority(event.target.value)} aria-label={t('common.priority')}>
            <option value="">{t('complaints.allPriorities')}</option>
            {PRIORITIES.map((value) => (
              <option key={value} value={value}>
                {t(`priority.${value}`)}
              </option>
            ))}
          </Select>
          <Select value={categoryId} onChange={(event) => setCategoryId(event.target.value)} aria-label={t('common.category')}>
            <option value="">{t('complaints.allCategories')}</option>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {i18n.language === 'ta' ? category.nameTa : category.name}
              </option>
            ))}
          </Select>
          {showDepartmentFilter ? (
            <Select value={departmentId} onChange={(event) => setDepartmentId(event.target.value)} aria-label={t('common.department')}>
              <option value="">{t('complaints.allDepartments')}</option>
              {departments.map((department) => (
                <option key={department.id} value={department.id}>
                  {i18n.language === 'ta' ? department.nameTa : department.name}
                </option>
              ))}
            </Select>
          ) : (
            <div className="hidden lg:block" />
          )}
          <div className="flex items-center gap-2">
            <label className="flex h-11 flex-1 cursor-pointer items-center gap-2 rounded-xl border border-input bg-white px-3 text-sm">
              <input
                type="checkbox"
                checked={overdue}
                onChange={(event) => setOverdue(event.target.checked)}
                className="h-4 w-4 rounded border-border text-civic-600 focus:ring-civic-500"
              />
              {t('dashboard.overdue')}
            </label>
            <Button type="button" variant="ghost" size="sm" onClick={clearFilters} disabled={activeFilterCount === 0 && !search}>
              {t('common.clear')}
            </Button>
          </div>
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Tabs
          value={status || 'ALL'}
          onChange={(value) => setStatus(value === 'ALL' ? '' : value)}
          tabs={[
            { value: 'ALL', label: t('common.all') },
            ...(['SUBMITTED', 'VERIFIED', 'IN_PROGRESS', 'COMPLETED_PENDING_REVIEW', 'RESOLVED', 'REOPENED'] as const).map((value) => ({
              value,
              label: t(`status.${value}`),
            })),
          ]}
        />
        <span className="ml-auto inline-flex items-center gap-1.5 text-xs text-muted-foreground">
          <Filter className="h-3.5 w-3.5" />
          {isFetching ? t('common.loading') : `${data?.meta.total ?? 0} ${t('common.results')}`}
        </span>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {isLoading &&
          Array.from({ length: 6 }).map((_, index) => <Skeleton key={index} className="h-48 w-full rounded-2xl" />)}
        {!isLoading &&
          data?.data.map((complaint) => (
            <ComplaintCard
              key={complaint.id}
              complaint={complaint}
              to={`${basePath}/${complaint.id}`}
              showCitizen={showCitizen}
            />
          ))}
      </div>

      {!isLoading && data && data.data.length === 0 && (
        <EmptyState
          icon={<Filter className="h-6 w-6" />}
          title={t('complaints.empty')}
          description={emptyDescription || (activeFilterCount > 0 ? t('complaints.emptyDesc') : t('complaints.emptyCitizen'))}
          className="mt-4"
          action={
            activeFilterCount > 0 || search ? (
              <Button variant="outline" onClick={clearFilters}>
                {t('common.clear')}
              </Button>
            ) : undefined
          }
        />
      )}

      {data && data.meta.pages > 1 && (
        <div className="mt-6 flex items-center justify-center gap-2">
          <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>
            {t('common.previous')}
          </Button>
          <span className="px-2 text-xs font-medium text-muted-foreground">
            {t('common.page', { defaultValue: 'Page' })} {data.meta.page} {t('common.of')} {data.meta.pages}
          </span>
          <Button variant="outline" size="sm" disabled={page >= data.meta.pages} onClick={() => setPage((value) => value + 1)}>
            {t('common.next')}
          </Button>
        </div>
      )}

      <span className="hidden">{ACTIVE_STATUSES.join(',')}</span>
    </div>
  );
}
