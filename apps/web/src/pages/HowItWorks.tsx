import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  ArrowRight,
  ClipboardCheck,
  ClipboardList,
  MapPin,
  MessageSquare,
  Search,
  ShieldCheck,
  Smartphone,
  Sparkles,
  UserCog,
  Users,
  Wrench,
} from 'lucide-react';
import { PageHeader } from '../components/PageHeader';

export default function HowItWorksPage() {
  const { t } = useTranslation();

  const steps = [
    { icon: Smartphone, title: t('landing.step1Title'), body: t('landing.step1Desc') },
    { icon: ShieldCheck, title: t('landing.step2Title'), body: t('landing.step2Desc') },
    { icon: Wrench, title: t('landing.step3Title'), body: t('landing.step3Desc') },
    { icon: ClipboardCheck, title: t('landing.step4Title'), body: t('landing.step4Desc') },
  ];

  const stages = [
    { title: t('info.stage1Title'), body: t('info.stage1Body') },
    { title: t('info.stage2Title'), body: t('info.stage2Body') },
    { title: t('info.stage3Title'), body: t('info.stage3Body') },
    { title: t('info.stage4Title'), body: t('info.stage4Body') },
    { title: t('info.stage5Title'), body: t('info.stage5Body') },
    { title: t('info.stage6Title'), body: t('info.stage6Body') },
  ];

  const roles = [
    { icon: Users, label: t('common.citizen'), body: t('info.roleCitizen') },
    { icon: UserCog, label: t('common.admin'), body: t('info.roleAdmin') },
    { icon: ClipboardList, label: t('common.officer'), body: t('info.roleOfficer') },
    { icon: Wrench, label: t('common.worker'), body: t('info.roleWorker') },
  ];

  return (
    <div className="container max-w-5xl py-10 sm:py-14">
      <PageHeader
        title={t('landing.howTitle')}
        subtitle={t('landing.howSubtitle')}
        eyebrow={
          <span className="inline-flex items-center gap-1.5 rounded-full bg-civic-50 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-civic-700">
            <Sparkles className="h-3.5 w-3.5" /> SMART CIVIC
          </span>
        }
      />

      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {steps.map((step, index) => (
          <div key={step.title} className="relative rounded-2xl border border-border/70 bg-white p-5 shadow-soft">
            <span className="absolute right-4 top-4 font-display text-3xl font-extrabold text-civic-100">0{index + 1}</span>
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-civic-700 text-white">
              <step.icon className="h-5 w-5" />
            </span>
            <h3 className="mt-3.5 font-bold">{step.title}</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{step.body}</p>
          </div>
        ))}
      </div>

      <section className="mt-10 rounded-2xl border border-border/70 bg-white p-5 shadow-soft sm:p-7">
        <h2 className="font-display text-xl font-extrabold tracking-tight sm:text-2xl">{t('info.stagesTitle')}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{t('info.stagesSubtitle')}</p>
        <ol className="mt-5 space-y-4">
          {stages.map((stage, index) => (
            <li key={stage.title} className="flex gap-3.5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-civic-50 text-xs font-extrabold text-civic-700">
                {index + 1}
              </span>
              <div>
                <h3 className="text-sm font-bold text-foreground">{stage.title}</h3>
                <p className="mt-0.5 text-sm leading-relaxed text-muted-foreground">{stage.body}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section className="mt-10">
        <h2 className="font-display text-xl font-extrabold tracking-tight sm:text-2xl">{t('info.rolesTitle')}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{t('info.rolesSubtitle')}</p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {roles.map((role) => (
            <div key={role.label} className="rounded-2xl border border-border/70 bg-white p-4 shadow-soft">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-civic-50 text-civic-700">
                  <role.icon className="h-4 w-4" />
                </span>
                <h3 className="text-sm font-bold">{role.label}</h3>
              </div>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{role.body}</p>
            </div>
          ))}
        </div>
      </section>

      <div className="mt-10 flex flex-col gap-3 rounded-2xl bg-civic-900 p-6 text-white sm:flex-row sm:items-center sm:justify-between sm:p-7">
        <div>
          <h2 className="font-display text-lg font-extrabold">{t('info.readyTitle')}</h2>
          <p className="mt-1 text-sm text-white/70">{t('info.readyBody')}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            to="/login/citizen"
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-saffron-500 px-4 text-sm font-bold text-white hover:bg-saffron-600"
          >
            {t('nav.report')} <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            to="/track"
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-white/25 bg-white/5 px-4 text-sm font-bold text-white hover:bg-white/10"
          >
            <Search className="h-4 w-4" /> {t('nav.track')}
          </Link>
        </div>
      </div>

      <div className="mt-8 grid gap-3 sm:grid-cols-3">
        <Link to="/public-dashboard" className="flex items-center gap-2 rounded-xl border border-border/70 bg-white p-3 text-sm font-semibold text-foreground/75 hover:border-civic-300">
          <MapPin className="h-4 w-4 text-civic-600" /> {t('nav.publicDashboard')}
        </Link>
        <Link to="/contact" className="flex items-center gap-2 rounded-xl border border-border/70 bg-white p-3 text-sm font-semibold text-foreground/75 hover:border-civic-300">
          <MessageSquare className="h-4 w-4 text-civic-600" /> {t('footer.contact')}
        </Link>
        <Link to="/accessibility" className="flex items-center gap-2 rounded-xl border border-border/70 bg-white p-3 text-sm font-semibold text-foreground/75 hover:border-civic-300">
          <ShieldCheck className="h-4 w-4 text-civic-600" /> {t('footer.accessibility')}
        </Link>
      </div>
    </div>
  );
}
