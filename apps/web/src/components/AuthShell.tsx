import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, BadgeCheck, Cpu, Languages, MapPinned } from 'lucide-react';
import { Logo } from './Logo';
import { LanguageToggle } from './LanguageToggle';

export function AuthShell({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <div className="grid min-h-screen lg:grid-cols-[1.05fr_1fr]">
      <aside className="relative hidden overflow-hidden bg-civic-900 px-10 py-10 text-white lg:flex lg:flex-col">
        <div className="absolute inset-0 bg-[radial-gradient(800px_400px_at_110%_0%,rgba(249,130,7,.22),transparent_60%),radial-gradient(700px_500px_at_-10%_100%,rgba(43,158,130,.35),transparent_55%)]" />
        <div className="relative z-10 flex items-center justify-between">
          <Logo className="[&_span]:!text-white" />
          <span className="rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-white/80">
            {t('landing.badge')}
          </span>
        </div>

        <div className="relative z-10 my-auto max-w-md">
          <h2 className="font-display text-4xl font-extrabold leading-[1.1] text-balance">{t('landing.heroTitle')}</h2>
          <p className="mt-4 text-sm leading-relaxed text-white/70">{t('landing.featuresSubtitle')}</p>

          <div className="mt-8 grid gap-3">
            {[
              { icon: Cpu, label: t('landing.feature1Title') },
              { icon: MapPinned, label: t('landing.feature2Title') },
              { icon: Languages, label: t('landing.feature6Title') },
              { icon: BadgeCheck, label: t('landing.step4Title') },
            ].map((item) => (
              <div key={item.label} className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/5 px-3.5 py-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-saffron-400/20 text-saffron-300">
                  <item.icon className="h-4 w-4" />
                </span>
                <p className="text-sm font-medium text-white/85">{item.label}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="relative z-10 flex items-center justify-between text-[11px] text-white/50">
          <p>© {new Date().getFullYear()} SMART CIVIC</p>
          <p>Chennai · Tamil Nadu</p>
        </div>
      </aside>

      <main className="flex flex-col px-5 py-6 sm:px-8">
        <div className="flex items-center justify-between">
          <Link to="/" className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-civic-700">
            <ArrowLeft className="h-3.5 w-3.5" /> {t('common.back')}
          </Link>
          <div className="flex items-center gap-2">
            <LanguageToggle />
            <div className="lg:hidden">
              <Logo compact />
            </div>
          </div>
        </div>

        <div className="mx-auto flex w-full max-w-[26rem] flex-1 flex-col justify-center py-8">
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-foreground sm:text-[28px]">{title}</h1>
          <p className="mt-1.5 text-sm text-muted-foreground">{subtitle}</p>
          <div className="mt-6">{children}</div>
          {footer && <div className="mt-5 text-center text-sm text-muted-foreground">{footer}</div>}
        </div>

        <p className="text-center text-[11px] text-muted-foreground/70">{t('common.poweredBy')}</p>
      </main>
    </div>
  );
}
