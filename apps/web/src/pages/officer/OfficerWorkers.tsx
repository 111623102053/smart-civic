import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import {
  BadgeCheck,
  Building2,
  ClipboardList,
  Mail,
  MapPin,
  Phone,
  Search,
  Users,
  Wrench,
} from 'lucide-react';
import { usersApi } from '../../lib/api';
import { PageHeader } from '../../components/PageHeader';
import { Avatar } from '../../components/Avatar';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { EmptyState, Skeleton } from '../../components/ui/feedback';

export default function OfficerWorkersPage() {
  const { t, i18n } = useTranslation();
  const [search, setSearch] = useState('');

  const { data: workers = [], isLoading } = useQuery({
    queryKey: ['workers', 'officer-page'],
    queryFn: () => usersApi.workers(),
  });

  const filtered = useMemo(() => {
    const value = search.trim().toLowerCase();
    if (!value) return workers;
    return workers.filter((worker) =>
      [worker.name, worker.email, worker.employeeId, worker.zone, worker.phone]
        .filter(Boolean)
        .some((field) => String(field).toLowerCase().includes(value)),
    );
  }, [workers, search]);

  const zones = useMemo(() => new Set(workers.map((worker) => worker.zone).filter(Boolean)), [workers]);

  return (
    <div>
      <PageHeader
        title={t('nav.workers')}
        subtitle={t('dashboard.officerSubtitle')}
        actions={
          <span className="chip bg-civic-50 text-civic-700">
            <Users className="h-3.5 w-3.5" /> {workers.length} {t('admin.workers')}
          </span>
        }
      />

      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[
          { label: t('admin.workers'), value: workers.length, tone: 'bg-civic-50 text-civic-700' },
          { label: t('common.ward', { defaultValue: 'Zones' }), value: zones.size, tone: 'bg-sky-50 text-sky-700' },
          {
            label: t('common.department'),
            value: new Set(workers.map((worker) => worker.departmentId).filter(Boolean)).size,
            tone: 'bg-violet-50 text-violet-700',
          },
          {
            label: t('common.status'),
            value: workers.filter((worker) => worker.status === 'ACTIVE').length,
            tone: 'bg-emerald-50 text-emerald-700',
          },
        ].map((item) => (
          <div key={item.label} className="surface flex items-center gap-3 p-3">
            <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${item.tone}`}>
              <Wrench className="h-4 w-4" />
            </span>
            <div>
              <p className="font-display text-lg font-extrabold">{item.value}</p>
              <p className="text-[10px] font-medium text-muted-foreground">{item.label}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="relative mt-4">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground/60" />
        <Input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder={`${t('common.search')} ${t('nav.workers').toLowerCase()}…`}
          className="pl-10"
        />
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {isLoading && Array.from({ length: 6 }).map((_, index) => <Skeleton key={index} className="h-48 w-full rounded-2xl" />)}

        {!isLoading &&
          filtered.map((worker) => (
            <div key={worker.id} className="surface flex flex-col p-5">
              <div className="flex items-start gap-3">
                <Avatar name={worker.name} size="lg" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <h3 className="truncate font-bold leading-tight">{worker.name}</h3>
                    {worker.status === 'ACTIVE' && <BadgeCheck className="h-4 w-4 shrink-0 text-emerald-500" />}
                  </div>
                  <p className="truncate text-xs text-muted-foreground">{worker.employeeId || t('complaints.employeeId')}</p>
                  <p className="mt-1 inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                    <Building2 className="h-3 w-3" />
                    {worker.department ? (i18n.language === 'ta' ? worker.department.nameTa : worker.department.name) : t('complaints.unassigned')}
                  </p>
                </div>
              </div>

              <div className="mt-3 space-y-1.5 text-xs">
                {worker.email && (
                  <a href={`mailto:${worker.email}`} className="flex items-center gap-2 text-muted-foreground hover:text-civic-700">
                    <Mail className="h-3.5 w-3.5 text-civic-600" />
                    <span className="truncate">{worker.email}</span>
                  </a>
                )}
                {worker.phone && (
                  <a href={`tel:${worker.phone}`} className="flex items-center gap-2 text-muted-foreground hover:text-civic-700">
                    <Phone className="h-3.5 w-3.5 text-civic-600" />
                    <span>{worker.phone}</span>
                  </a>
                )}
                <p className="flex items-center gap-2 text-muted-foreground">
                  <MapPin className="h-3.5 w-3.5 text-civic-600" />
                  <span className="truncate">{worker.zone || t('complaints.zone')}</span>
                </p>
              </div>

              {worker.skills && worker.skills.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {worker.skills.slice(0, 4).map((skill) => (
                    <span key={skill} className="chip bg-muted py-0 text-[10px] text-foreground/70">
                      {skill}
                    </span>
                  ))}
                </div>
              )}

              <div className="mt-4 flex gap-2 border-t border-border/60 pt-3">
                <Link
                  to="/officer/complaints"
                  className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg bg-civic-700 px-3 text-xs font-semibold text-white hover:bg-civic-800"
                >
                  <ClipboardList className="h-3.5 w-3.5" /> {t('nav.complaints')}
                </Link>
                {worker.phone && (
                  <a
                    href={`tel:${worker.phone}`}
                    className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-border bg-white px-3 text-xs font-semibold text-foreground/75 hover:border-civic-300"
                  >
                    <Phone className="h-3.5 w-3.5" /> {t('worker.callCitizen', { defaultValue: 'Call' })}
                  </a>
                )}
              </div>
            </div>
          ))}
      </div>

      {!isLoading && filtered.length === 0 && (
        <EmptyState
          className="mt-4"
          icon={<Users className="h-6 w-6" />}
          title={t('common.noData')}
          description={t('admin.usersSubtitle')}
          action={
            search ? (
              <Button variant="outline" onClick={() => setSearch('')}>
                {t('common.clear')}
              </Button>
            ) : undefined
          }
        />
      )}
    </div>
  );
}
