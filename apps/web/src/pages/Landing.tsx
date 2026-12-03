import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import {
  ArrowRight,
  BrainCircuit,
  CheckCircle2,
  ClipboardCheck,
  Clock3,
  FileSearch,
  Languages,
  MapPinned,
  Search,
  ShieldCheck,
  Smartphone,
  Sparkles,
  TrendingUp,
  Users,
  Wrench,
} from 'lucide-react';
import { analyticsApi, complaintsApi } from '../lib/api';
import { ComplaintsMap } from '../components/Map';
import { StatusBadge, PriorityBadge } from '../components/Badges';
import { compactNumber, formatDate, timeAgo } from '../lib/utils';
import { Skeleton } from '../components/ui/feedback';

const CHENNAI: [number, number] = [13.0827, 80.2707];

export default function LandingPage() {
  const { t } = useTranslation();
  const { data: analytics, isLoading } = useQuery({
    queryKey: ['analytics', 'public'],
    queryFn: analyticsApi.public,
  });
  const { data: nearby = [] } = useQuery({
    queryKey: ['public-map'],
    queryFn: () => complaintsApi.nearby(CHENNAI[0], CHENNAI[1], 25, 120),
  });

  const totals = analytics?.totals;
  const recent = analytics?.recent?.slice(0, 4) || [];

  const stats = [
    { label: t('landing.statTotal'), value: totals ? compactNumber(totals.total) : '—', icon: FileSearch },
    { label: t('landing.statResolved'), value: totals ? compactNumber(totals.resolved) : '—', icon: CheckCircle2 },
    { label: t('landing.statRate'), value: totals ? `${totals.resolutionRate}%` : '—', icon: TrendingUp },
    {
      label: t('landing.statAvg'),
      value: totals ? `${totals.avgResolutionHours}h` : '—',
      icon: Clock3,
    },
  ];

  const features = [
    { icon: BrainCircuit, title: t('landing.feature1Title'), body: t('landing.feature1Desc'), tone: 'bg-civic-50 text-civic-700' },
    { icon: MapPinned, title: t('landing.feature2Title'), body: t('landing.feature2Desc'), tone: 'bg-sky-50 text-sky-700' },
    { icon: Users, title: t('landing.feature3Title'), body: t('landing.feature3Desc'), tone: 'bg-violet-50 text-violet-700' },
    { icon: Smartphone, title: t('landing.feature4Title'), body: t('landing.feature4Desc'), tone: 'bg-saffron-50 text-saffron-700' },
    { icon: TrendingUp, title: t('landing.feature5Title'), body: t('landing.feature5Desc'), tone: 'bg-emerald-50 text-emerald-700' },
    { icon: Languages, title: t('landing.feature6Title'), body: t('landing.feature6Desc'), tone: 'bg-rose-50 text-rose-700' },
  ];

  const steps = [
    { icon: Smartphone, title: t('landing.step1Title'), body: t('landing.step1Desc') },
    { icon: ShieldCheck, title: t('landing.step2Title'), body: t('landing.step2Desc') },
    { icon: Wrench, title: t('landing.step3Title'), body: t('landing.step3Desc') },
    { icon: ClipboardCheck, title: t('landing.step4Title'), body: t('landing.step4Desc') },
  ];

  return (
    <div>
      {/* Hero */}
      <section className="relative overflow-hidden">
        <div className="absolute inset-0 -z-10 bg-[radial-gradient(900px_500px_at_85%_-10%,rgba(43,158,130,.16),transparent_60%),radial-gradient(700px_420px_at_0%_20%,rgba(249,130,7,.1),transparent_55%)]" />
        <div className="container grid items-center gap-10 py-14 lg:grid-cols-[1.05fr_1fr] lg:py-20">
          <div className="animate-fade-up">
            <span className="inline-flex items-center gap-2 rounded-full border border-civic-200 bg-civic-50 px-3 py-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-civic-700">
              <Sparkles className="h-3.5 w-3.5" /> {t('landing.badge')}
            </span>
            <h1 className="mt-5 font-display text-[2.1rem] font-extrabold leading-[1.06] tracking-tight text-civic-950 text-balance sm:text-5xl lg:text-[3.4rem]">
              {t('landing.heroTitle')}
            </h1>
            <p className="mt-4 max-w-xl text-[15px] leading-relaxed text-muted-foreground sm:text-base">
              {t('landing.heroSubtitle')}
            </p>
            <div className="mt-7 flex flex-col gap-3 sm:flex-row">
              <Link
                to="/login/citizen"
                className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-civic-700 px-6 text-sm font-bold text-white shadow-card transition hover:bg-civic-800"
              >
                {t('landing.reportCta')} <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/track"
                className="inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-border bg-white px-6 text-sm font-bold text-foreground/80 transition hover:border-civic-400 hover:text-civic-800"
              >
                <Search className="h-4 w-4" /> {t('landing.trackCta')}
              </Link>
            </div>
            <p className="mt-6 text-xs font-medium text-muted-foreground">{t('landing.trusted')}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {['SUBMITTED', 'IN_PROGRESS', 'RESOLVED'].map((status) => (
                <StatusBadge key={status} status={status} />
              ))}
              <span className="chip bg-civic-900 text-white">
                <Sparkles className="h-3 w-3" /> AI
              </span>
            </div>
          </div>

          <div className="relative animate-fade-up">
            <div className="surface overflow-hidden p-2.5 shadow-float">
              <div className="flex items-center justify-between px-2.5 py-2">
                <div className="flex items-center gap-2">
                  <span className="relative flex h-2 w-2">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                    <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
                  </span>
                  <p className="text-xs font-bold text-foreground">{t('landing.mapTitle')}</p>
                </div>
                <span className="text-[10px] font-semibold text-muted-foreground">{nearby.length} {t('common.results')}</span>
              </div>
              <ComplaintsMap complaints={nearby} height={380} zoom={12} center={CHENNAI} />
            </div>
            <div className="absolute -bottom-5 -left-2 hidden w-56 rounded-2xl border border-border bg-white p-3 shadow-float sm:block">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-saffron-100 text-saffron-700">
                  <BrainCircuit className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">{t('complaints.aiInsights')}</p>
                  <p className="text-xs font-semibold text-foreground">Pothole · High priority</p>
                </div>
              </div>
              <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
                {t('landing.feature1Desc')}
              </p>
            </div>
          </div>
        </div>

        <div className="container pb-10">
          <div className="grid grid-cols-2 gap-3 rounded-2xl border border-border/70 bg-white p-4 shadow-soft sm:grid-cols-4 sm:p-5">
            {stats.map((stat) => (
              <div key={stat.label} className="flex items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-civic-50 text-civic-700">
                  <stat.icon className="h-4.5 w-4.5" />
                </span>
                <div className="min-w-0">
                  {isLoading ? (
                    <Skeleton className="h-6 w-14" />
                  ) : (
                    <p className="font-display text-xl font-extrabold text-foreground sm:text-2xl">{stat.value}</p>
                  )}
                  <p className="truncate text-[11px] font-medium text-muted-foreground">{stat.label}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Features */}
      <section className="container py-14">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-civic-600">SMART CIVIC</p>
          <h2 className="mt-2 font-display text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
            {t('landing.featuresTitle')}
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{t('landing.featuresSubtitle')}</p>
        </div>
        <div className="mt-9 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {features.map((feature) => (
            <div key={feature.title} className="surface surface-hover p-5">
              <span className={`flex h-11 w-11 items-center justify-center rounded-xl ${feature.tone}`}>
                <feature.icon className="h-5 w-5" />
              </span>
              <h3 className="mt-3.5 font-bold text-foreground">{feature.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{feature.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* How it works */}
      <section id="how" className="border-y border-border/60 bg-white py-14">
        <div className="container">
          <div className="mx-auto max-w-2xl text-center">
            <h2 className="font-display text-2xl font-extrabold tracking-tight sm:text-3xl">{t('landing.howTitle')}</h2>
            <p className="mt-2 text-sm text-muted-foreground">{t('landing.howSubtitle')}</p>
          </div>
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {steps.map((step, index) => (
              <div key={step.title} className="relative rounded-2xl border border-border/70 bg-background p-5">
                <span className="absolute right-4 top-4 font-display text-3xl font-extrabold text-civic-100">
                  0{index + 1}
                </span>
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-civic-700 text-white">
                  <step.icon className="h-5 w-5" />
                </span>
                <h3 className="mt-3.5 font-bold">{step.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{step.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Live map + recent */}
      <section className="container py-14">
        <div className="grid gap-6 lg:grid-cols-[1.35fr_1fr]">
          <div className="surface overflow-hidden p-2.5">
            <div className="flex items-center justify-between px-2 py-2">
              <div>
                <h2 className="text-base font-bold">{t('landing.mapTitle')}</h2>
                <p className="text-xs text-muted-foreground">{t('landing.mapSubtitle')}</p>
              </div>
              <Link to="/public-dashboard" className="shrink-0 text-xs font-semibold text-civic-700 hover:underline">
                {t('common.viewAll')}
              </Link>
            </div>
            <ComplaintsMap complaints={nearby} height={430} zoom={11} />
          </div>

          <div>
            <div className="mb-3 flex items-end justify-between">
              <h2 className="text-base font-bold">{t('landing.recentTitle')}</h2>
              <Link to="/public-dashboard" className="text-xs font-semibold text-civic-700 hover:underline">
                {t('common.viewAll')}
              </Link>
            </div>
            <div className="space-y-3">
              {isLoading &&
                Array.from({ length: 4 }).map((_, index) => <Skeleton key={index} className="h-24 w-full rounded-2xl" />)}
              {recent.map((item, index) => (
                <div key={`${item.trackingId}-${index}`} className="surface p-4">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">{item.trackingId}</p>
                    <StatusBadge status={item.status} />
                  </div>
                  <p className="mt-1 line-clamp-1 text-sm font-semibold text-foreground">{item.title}</p>
                  <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
                    <span className="truncate">{item.category?.name || item.department || item.ward || '—'}</span>
                    <span className="shrink-0">{timeAgo(item.createdAt)}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="container pb-16">
        <div className="relative overflow-hidden rounded-3xl bg-civic-900 px-6 py-12 text-center text-white sm:px-12">
          <div className="absolute inset-0 bg-[radial-gradient(600px_300px_at_20%_0%,rgba(43,158,130,.4),transparent_60%),radial-gradient(500px_300px_at_90%_100%,rgba(249,130,7,.3),transparent_60%)]" />
          <div className="relative z-10 mx-auto max-w-2xl">
            <h2 className="font-display text-2xl font-extrabold sm:text-3xl">{t('landing.ctaTitle')}</h2>
            <p className="mt-2 text-sm text-white/70">{t('landing.ctaSubtitle')}</p>
            <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
              <Link
                to="/register/citizen"
                className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-saffron-500 px-6 text-sm font-bold text-white transition hover:bg-saffron-600"
              >
                {t('landing.ctaButton')} <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/public-dashboard"
                className="inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-white/25 bg-white/5 px-6 text-sm font-bold text-white transition hover:bg-white/10"
              >
                {t('nav.publicDashboard')}
              </Link>
            </div>
            <p className="mt-5 text-[11px] text-white/50">
              {t('landing.recentTitle')}: {recent[0]?.trackingId || 'SC-26-1001'} · {formatDate(recent[0]?.createdAt)}
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
