import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useTranslation } from 'react-i18next';
import type { Analytics } from '../lib/types';
import { CHART_COLORS, statusColor } from '../lib/utils';

const tooltipStyle = {
  borderRadius: 12,
  border: '1px solid #e2ebe7',
  boxShadow: '0 10px 30px -12px rgba(16,44,39,.25)',
  fontSize: 12,
};

export function TrendChart({ data }: { data: Analytics['monthlyTrend'] }) {
  const { t } = useTranslation();
  if (!data?.length) return <ChartEmpty />;
  return (
    <ResponsiveContainer width="100%" height={260}>
      <AreaChart data={data} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
        <defs>
          <linearGradient id="trendComplaints" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#2b9e82" stopOpacity={0.32} />
            <stop offset="100%" stopColor="#2b9e82" stopOpacity={0.02} />
          </linearGradient>
          <linearGradient id="trendResolved" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f98207" stopOpacity={0.28} />
            <stop offset="100%" stopColor="#f98207" stopOpacity={0.02} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke="#e8efec" vertical={false} />
        <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#6b7f79' }} axisLine={false} tickLine={false} />
        <YAxis tick={{ fontSize: 10, fill: '#6b7f79' }} axisLine={false} tickLine={false} allowDecimals={false} />
        <Tooltip contentStyle={tooltipStyle} />
        <Legend iconType="circle" wrapperStyle={{ fontSize: 11 }} />
        <Area
          type="monotone"
          dataKey="complaints"
          name={t('analytics.complaintVolume')}
          stroke="#1e7f69"
          strokeWidth={2.4}
          fill="url(#trendComplaints)"
        />
        <Area
          type="monotone"
          dataKey="resolved"
          name={t('analytics.resolvedVolume')}
          stroke="#f98207"
          strokeWidth={2.2}
          fill="url(#trendResolved)"
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function CategoryChart({ data, height = 280 }: { data: Analytics['categoryStats']; height?: number }) {
  const { i18n } = useTranslation();
  const isTa = i18n.language === 'ta';
  if (!data?.length) return <ChartEmpty />;
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data.slice(0, 8)} layout="vertical" margin={{ top: 4, right: 20, left: 0, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#eef3f1" horizontal={false} />
        <XAxis type="number" tick={{ fontSize: 10, fill: '#6b7f79' }} axisLine={false} tickLine={false} allowDecimals={false} />
        <YAxis
          type="category"
          dataKey={isTa ? 'nameTa' : 'name'}
          width={108}
          tick={{ fontSize: 10, fill: '#4b5f59' }}
          axisLine={false}
          tickLine={false}
        />
        <Tooltip contentStyle={tooltipStyle} cursor={{ fill: 'rgba(43,158,130,.06)' }} />
        <Bar dataKey="count" fill="#2b9e82" radius={[0, 6, 6, 0]} barSize={14} />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function StatusDonut({ data }: { data: Analytics['statusDistribution'] }) {
  const { t } = useTranslation();
  if (!data?.length) return <ChartEmpty />;
  const mapped = data.map((item) => ({
    ...item,
    label: t(`status.${item.status}`, { defaultValue: item.label }),
  }));
  return (
    <ResponsiveContainer width="100%" height={252}>
      <PieChart>
        <Pie
          data={mapped}
          dataKey="count"
          nameKey="label"
          cx="50%"
          cy="46%"
          innerRadius={52}
          outerRadius={82}
          paddingAngle={2}
          strokeWidth={2}
        >
          {mapped.map((entry, index) => (
            <Cell key={entry.status} fill={CHART_COLORS[index % CHART_COLORS.length]} />
          ))}
        </Pie>
        <Tooltip contentStyle={tooltipStyle} />
        <Legend iconType="circle" wrapperStyle={{ fontSize: 10 }} />
      </PieChart>
    </ResponsiveContainer>
  );
}

export function PriorityChart({ data }: { data: Analytics['priorityDistribution'] }) {
  const { t } = useTranslation();
  const colors: Record<string, string> = {
    LOW: '#94a3b8',
    MEDIUM: '#38bdf8',
    HIGH: '#fb923c',
    CRITICAL: '#ef4444',
  };
  if (!data?.length) return <ChartEmpty />;
  return (
    <ResponsiveContainer width="100%" height={220}>
      <BarChart data={data} margin={{ top: 8, right: 8, left: -22, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#eef3f1" vertical={false} />
        <XAxis
          dataKey="priority"
          tickFormatter={(value) => t(`priority.${value}`, { defaultValue: value })}
          tick={{ fontSize: 10, fill: '#6b7f79' }}
          axisLine={false}
          tickLine={false}
        />
        <YAxis tick={{ fontSize: 10, fill: '#6b7f79' }} axisLine={false} tickLine={false} allowDecimals={false} />
        <Tooltip
          contentStyle={tooltipStyle}
          formatter={(value: number) => [value, t('analytics.total')]}
          labelFormatter={(value) => t(`priority.${value}`, { defaultValue: value })}
        />
        <Bar dataKey="count" radius={[6, 6, 0, 0]} barSize={38}>
          {data.map((entry) => (
            <Cell key={entry.priority} fill={colors[entry.priority] || '#2b9e82'} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

export function ChartEmpty({ label }: { label?: string }) {
  const { t } = useTranslation();
  return (
    <div className="flex h-[200px] items-center justify-center rounded-xl border border-dashed border-border text-sm text-muted-foreground">
      {label || t('analytics.noData')}
    </div>
  );
}

export function MiniStatusBar({ status, count, total }: { status: string; count: number; total: number }) {
  const { t } = useTranslation();
  const percent = total ? Math.round((count / total) * 100) : 0;
  return (
    <div>
      <div className="mb-1 flex items-center justify-between gap-2 text-xs">
        <span className="truncate font-medium text-foreground/75">{t(`status.${status}`, { defaultValue: status })}</span>
        <span className="shrink-0 font-semibold text-muted-foreground">{count}</span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-muted">
        <div className={`h-full rounded-full ${statusColor(status).replace('text-', 'bg-').split(' ')[0]}`} style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}
