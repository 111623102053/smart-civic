import { useState } from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ChevronDown, Globe2, Menu, ShieldCheck, X } from 'lucide-react';
import { Logo } from './Logo';
import { LanguageToggle } from './LanguageToggle';
import { Chatbot } from './Chatbot';
import { cn } from '../lib/utils';
import type { Role } from '../lib/types';

const links = [
  { to: '/', labelKey: 'nav.home', end: true },
  { to: '/public-dashboard', labelKey: 'nav.publicDashboard' },
  { to: '/track', labelKey: 'nav.track' },
];

const roles: Array<{ role: Role; slug: string; labelKey: string }> = [
  { role: 'CITIZEN', slug: 'citizen', labelKey: 'common.citizen' },
  { role: 'ADMIN', slug: 'admin', labelKey: 'common.admin' },
  { role: 'OFFICER', slug: 'officer', labelKey: 'common.officer' },
  { role: 'WORKER', slug: 'worker', labelKey: 'common.worker' },
];

export function PublicLayout() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [signIn, setSignIn] = useState(false);

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-40 border-b border-border/60 bg-background/85 backdrop-blur-md">
        <div className="container flex h-16 items-center gap-4">
          <Logo />
          <nav className="ml-6 hidden items-center gap-1 md:flex">
            {links.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                end={link.end}
                className={({ isActive }) =>
                  cn(
                    'rounded-lg px-3 py-2 text-sm font-medium transition',
                    isActive ? 'text-civic-800' : 'text-foreground/65 hover:bg-muted hover:text-foreground',
                  )
                }
              >
                {t(link.labelKey)}
              </NavLink>
            ))}
            <Link to="/how-it-works" className="rounded-lg px-3 py-2 text-sm font-medium text-foreground/65 transition hover:bg-muted hover:text-foreground">
              {t('footer.about')}
            </Link>
          </nav>

          <div className="ml-auto flex items-center gap-2">
            <LanguageToggle className="hidden sm:inline-flex" />
            <div className="relative hidden sm:block">
              <button
                type="button"
                onClick={() => setSignIn((value) => !value)}
                className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-white px-3.5 text-xs font-semibold text-foreground/75 transition hover:border-civic-300 hover:text-civic-800"
              >
                {t('nav.login')} <ChevronDown className="h-3.5 w-3.5" />
              </button>
              {signIn && (
                <>
                  <button type="button" className="fixed inset-0 z-10 cursor-default" aria-label="Close" onClick={() => setSignIn(false)} />
                  <div className="absolute right-0 z-20 mt-2 w-52 overflow-hidden rounded-xl border border-border bg-white py-1 shadow-float animate-fade-up">
                    {roles.map((item) => (
                      <Link
                        key={item.slug}
                        to={`/login/${item.slug}`}
                        onClick={() => setSignIn(false)}
                        className="flex items-center justify-between px-3 py-2 text-xs font-medium text-foreground/75 hover:bg-civic-50 hover:text-civic-900"
                      >
                        {t(item.labelKey)}
                        <span className="text-[9px] font-bold uppercase tracking-wide text-muted-foreground/60">{item.slug}</span>
                      </Link>
                    ))}
                  </div>
                </>
              )}
            </div>
            <Link
              to="/login/citizen"
              className="hidden h-9 items-center gap-1.5 rounded-full bg-civic-700 px-4 text-xs font-semibold text-white shadow-sm transition hover:bg-civic-800 sm:inline-flex"
            >
              <ShieldCheck className="h-3.5 w-3.5" /> {t('nav.report')}
            </Link>
            <button
              type="button"
              onClick={() => setOpen((value) => !value)}
              className="rounded-lg p-2 text-foreground/70 md:hidden"
              aria-label="Menu"
            >
              {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {open && (
          <div className="border-t border-border/70 bg-white md:hidden">
            <div className="container flex flex-col gap-1 py-3">
              {links.map((link) => (
                <NavLink
                  key={link.to}
                  to={link.to}
                  end={link.end}
                  onClick={() => setOpen(false)}
                  className="rounded-lg px-3 py-2.5 text-sm font-medium text-foreground/75 hover:bg-muted"
                >
                  {t(link.labelKey)}
                </NavLink>
              ))}
              <Link to="/how-it-works" onClick={() => setOpen(false)} className="rounded-lg px-3 py-2.5 text-sm font-medium text-foreground/75 hover:bg-muted">
                {t('footer.about')}
              </Link>
              <div className="my-2 grid grid-cols-2 gap-1.5 border-t border-border/60 pt-2">
                {roles.map((item) => (
                  <Link
                    key={item.slug}
                    to={`/login/${item.slug}`}
                    onClick={() => setOpen(false)}
                    className="rounded-lg bg-muted/60 px-3 py-2 text-xs font-semibold text-foreground/70"
                  >
                    {t('nav.login')} · {t(item.labelKey)}
                  </Link>
                ))}
              </div>
              <div className="flex items-center justify-between pt-1">
                <LanguageToggle />
                <Link
                  to="/register/citizen"
                  onClick={() => setOpen(false)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-full bg-civic-700 px-4 text-xs font-semibold text-white"
                >
                  {t('nav.register')}
                </Link>
              </div>
            </div>
          </div>
        )}
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      <footer className="mt-16 border-t border-border/70 bg-white">
        <div className="container grid gap-8 py-12 sm:grid-cols-2 lg:grid-cols-4">
          <div className="sm:col-span-2 lg:col-span-1">
            <Logo />
            <p className="mt-3 max-w-xs text-sm leading-relaxed text-muted-foreground">{t('landing.footerAbout')}</p>
            <p className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-civic-700">
              <Globe2 className="h-3.5 w-3.5" /> English · தமிழ்
            </p>
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-foreground/50">{t('footer.product')}</p>
            <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
              <li><Link to="/public-dashboard" className="hover:text-civic-700">{t('footer.dashboard')}</Link></li>
              <li><Link to="/track" className="hover:text-civic-700">{t('footer.track')}</Link></li>
              <li><Link to="/login/citizen" className="hover:text-civic-700">{t('footer.report')}</Link></li>
              <li><Link to="/how-it-works" className="hover:text-civic-700">{t('footer.about')}</Link></li>
            </ul>
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-foreground/50">{t('footer.support')}</p>
            <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
              <li>
                <button
                  type="button"
                  onClick={() => window.dispatchEvent(new CustomEvent('smartcivic:open-chat'))}
                  className="hover:text-civic-700"
                >
                  {t('footer.help')}
                </button>
              </li>
              <li><Link to="/contact" className="hover:text-civic-700">{t('footer.contact')}</Link></li>
            </ul>
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-foreground/50">{t('footer.legal')}</p>
            <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
              <li><Link to="/privacy" className="hover:text-civic-700">{t('footer.privacy')}</Link></li>
              <li><Link to="/terms" className="hover:text-civic-700">{t('footer.terms')}</Link></li>
              <li><Link to="/accessibility" className="hover:text-civic-700">{t('footer.accessibility')}</Link></li>
            </ul>
          </div>
        </div>
        <div className="border-t border-border/60 py-5">
          <div className="container flex flex-col items-center justify-between gap-2 text-xs text-muted-foreground sm:flex-row">
            <p>© {new Date().getFullYear()} SMART CIVIC. {t('footer.rights')}</p>
            <p>{t('landing.madeFor')}</p>
          </div>
        </div>
      </footer>

      <Chatbot />
    </div>
  );
}
