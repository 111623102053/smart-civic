import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import {
  AlertTriangle,
  CheckCircle2,
  Clock3,
  Download,
  FileSearch,
  RefreshCw,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { analyticsApi, downloadComplaintsCsv } from '../lib/api';
import { PageHeader } from './PageHeader';
import { StatCard } from './StatCard';
import { CategoryChart, PriorityChart, StatusDonut, TrendChart, ChartEmpty } from './Charts';
import { ComplaintsMap } from './Map';
import { Button } from './ui/button';
import { Skeleton } from './ui/feedback';
import { compactNumber, timeAgo } from '../lib/utils';
import type { MapComplaint } from './Map';

export function AnalyticsView({ title, subtitle }: { title?: string; subtitle?: string }) {
  const { t, i18n } = useTranslation();
  const isTa = i18n.language === 'ta';
  const [narrative, setNarrative] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ['analytics', 'overview'],
    queryFn: analyticsApi.overview,
    refetchInterval: 90_000,
  });

  const insights = useMutation({
    mutationFn: () => analyticsApi.insights(i18n.language === 'ta' ? 'ta' : 'en'),
    onSuccess: (result) => setNarrative(result.narrative),
  });

  const totals = data?.totals;

  const hotspots: MapComplaint[] = (data?.hotspots || []).map((spot, index) => ({
    id: `hotspot-${index}`,
    trackingId: spot.ward || `HOT-${index + 1}`,
    title: `${spot.count} complaints${spot.severity ? ` · ${spot.severity}` : ''}`,
    status: 'IN_PROGRESS',
    latitude: spot.lat,
    longitude: spot.lng,
    address: spot.ward,
  }));

  const exportCsv = async () => {
    setExporting(true);
    try {
      await downloadComplaintsCsv();
    } finally {
      setExporting(false);
    }
  };

  return (
    <div>
      <PageHeader
        title={title || t('analytics.title')}
        subtitle={subtitle || t('analytics.subtitle')}
        actions={
          <>
            <Button variant="outline" onClick={() => void exportCsv()} loading={exporting}>
              <Download className="h-4 w-4" /> {t('analytics.exportReport')}
            </Button>
            <span className="chip bg-civic-50 text-civic-700">{t('analytics.updated', { time: timeAgo(data?.updatedAt) })}</span>
          </>
        }
      />

      <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label={t('dashboard.totalComplaints')} value={isLoading ? '—' : compactNumber(totals?.total || 0)} icon={<FileSearch className="h-5 w-5" />} />
        <StatCard label={t('dashboard.resolved')} value={isLoading ? '—' : compactNumber(totals?.resolved || 0)} icon={<CheckCircle2 className="h-5 w-5" />} tone="success" hint={`${totals?.resolutionRate || 0}% ${t('analytics.rate')}`} />
        <StatCard label={t('dashboard.overdue')} value={isLoading ? '—' : totals?.overdue || 0} icon={<AlertTriangle className="h-5 w-5" />} tone="danger" />
        <StatCard label={t('dashboard.avgResolution')} value={isLoading ? '—' : `${totals?.avgResolutionHours || 0}h`} icon={<Clock3 className="h-5 w-5" />} tone="saffron" />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[1.5fr_1fr]">
        <div className="surface min-w-0 p-4 sm:p-5">
          <h2 className="mb-1 text-base font-bold">{t('analytics.trend')}</h2>
          <p className="mb-3 text-xs text-muted-foreground">{t('analytics.complaintVolume')} · {t('analytics.resolvedVolume')}</p>
          {isLoading ? <Skeleton className="h-[260px] w-full" /> : <TrendChart data={data?.monthlyTrend || []} />}
        </div>
        <div className="surface min-w-0 p-4 sm:p-5">
          <h2 className="mb-3 text-base font-bold">{t('analytics.byStatus')}</h2>
          {isLoading ? <Skeleton className="h-[252px] w-full" /> : <StatusDonut data={data?.statusDistribution || []} />}
        </div>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <div className="surface min-w-0 p-4 sm:p-5">
          <h2 className="mb-3 text-base font-bold">{t('analytics.byCategory')}</h2>
          {isLoading ? <Skeleton className="h-[280px] w-full" /> : <CategoryChart data={data?.categoryStats || []} />}
        </div>
        <div className="surface min-w-0 p-4 sm:p-5">
          <h2 className="mb-3 text-base font-bold">{t('analytics.byPriority')}</h2>
          {isLoading ? <Skeleton className="h-[220px] w-full" /> : <PriorityChart data={data?.priorityDistribution || []} />}
        </div>
        <div className="surface min-w-0 p-4 sm:p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="flex items-center gap-1.5 text-base font-bold">
              <Sparkles className="h-4 w-4 text-saffron-500" /> {t('dashboard.insightsTitle')}
            </h2>
            <Button size="sm" variant="outline" onClick={() => insights.mutate()} loading={insights.isPending} aria-label={t('dashboard.generateInsights')}>
              <RefreshCw className="h-3 w-3" />
            </Button>
          </div>
          {narrative ? (
            <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground/80">{narrative}</p>
          ) : (
            <div className="flex h-[200px] flex-col items-center justify-center rounded-xl border border-dashed border-border px-4 text-center">
              <TrendingUp className="h-7 w-7 text-civic-300" />
              <p className="mt-2 text-xs text-muted-foreground">{t('dashboard.insightsEmpty')}</p>
              <Button size="sm" className="mt-3" onClick={() => insights.mutate()} loading={insights.isPending}>
                {t('dashboard.generateInsights')}
              </Button>
            </div>
          )}
        </div>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-[1.2fr_1fr]">
        <div className="surface min-w-0 overflow-hidden p-2.5">
          <div className="flex items-center justify-between px-2 py-2">
            <div>
              <h2 className="text-base font-bold">{t('analytics.hotspots')}</h2>
              <p className="text-xs text-muted-foreground">{t('dashboard.hotspotsSubtitle')}</p>
            </div>
            <span className="chip bg-orange-50 text-orange-700">{hotspots.length} {t('common.results')}</span>
          </div>
          {hotspots.length > 0 ? (
            <ComplaintsMap complaints={hotspots} height={340} zoom={11} showHotspots />
          ) : (
            <ChartEmpty label={t('analytics.noData')} />
          )}
        </div>

        <div className="surface min-w-0 p-4 sm:p-5">
          <h2 className="mb-3 text-base font-bold">{t('analytics.byDepartment')}</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
                  <th className="pb-2 pr-2">{t('common.department')}</th>
                  <th className="pb-2 pr-2 text-right">{t('analytics.total')}</th>
                  <th className="pb-2 pr-2 text-right">{t('dashboard.resolved')}</th>
                  <th className="pb-2 pr-2 text-right">{t('dashboard.overdue')}</th>
                  <th className="pb-2 text-right">{t('analytics.rate')}</th>
                </tr>
              </thead>
              <tbody>
                {isLoading &&
                  Array.from({ length: 5 }).map((_, index) => (
                    <tr key={index}>
                      <td colSpan={5} className="py-1">
                        <Skeleton className="h-7 w-full" />
                      </td>
                    </tr>
                  ))}
                {data?.departmentStats.map((department) => (
                  <tr key={department.id} className="border-t border-border/50">
                    <td className="max-w-[10rem] truncate py-2 pr-2 font-medium">{isTa ? department.nameTa : department.name}</td>
                    <td className="py-2 pr-2 text-right text-muted-foreground">{department.total}</td>
                    <td className="py-2 pr-2 text-right text-emerald-700">{department.resolved}</td>
                    <td className="py-2 pr-2 text-right text-rose-600">{department.overdue}</td>
                    <td className="py-2 text-right font-bold text-civic-700">{department.resolutionRate}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div className="mt-4 surface p-4 sm:p-5">
        <h2 className="mb-3 text-base font-bold">{t('analytics.workers')}</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
                <th className="pb-2 pr-2">{t('common.name')}</th>
                <th className="pb-2 pr-2 text-right">{t('worker.assignedTasks')}</th>
                <th className="pb-2 pr-2 text-right">{t('dashboard.resolved')}</th>
                <th className="pb-2 pr-2 text-right">{t('dashboard.inProgress')}</th>
                <th className="pb-2 pr-2 text-right">{t('dashboard.overdue')}</th>
                <th className="pb-2 text-right">{t('common.rating')}</th>
              </tr>
            </thead>
            <tbody>
              {data?.topWorkers?.map((worker) => (
                <tr key={worker.id} className="border-t border-border/50">
                  <td className="py-2 pr-2">
                    <p className="font-semibold text-foreground/85">{worker.name}</p>
                    <p className="text-[10px] text-muted-foreground">{worker.employeeId || '—'}</p>
                  </td>
                  <td className="py-2 pr-2 text-right">{worker.tasks}</td>
                  <td className="py-2 pr-2 text-right text-emerald-700">{worker.resolved}</td>
                  <td className="py-2 pr-2 text-right text-sky-700">{worker.active}</td>
                  <td className="py-2 pr-2 text-right text-rose-600">{worker.overdue}</td>
                  <td className="py-2 text-right font-semibold">{worker.rating != null ? `${worker.rating.toFixed(1)} ★` : '—'}</td>
                </tr>
              ))}
              {!isLoading && !data?.topWorkers?.length && (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-muted-foreground">{t('common.noData')}</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
