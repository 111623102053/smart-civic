import { useEffect, useMemo, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BarChart3,
  BellRing,
  ClipboardList,
  FilePlus2,
  FolderTree,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  ShieldCheck,
  Users,
  UserRound,
  Wrench,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { connectSocket, disconnectSocket, useSocketEvent } from '../lib/socket';
import { ACCESS_KEY, usersApi } from '../lib/api';
import type { Role } from '../lib/types';
import { Avatar } from './Avatar';
import { LanguageToggle } from './LanguageToggle';
import { Logo } from './Logo';
import { NotificationBell } from './NotificationBell';
import { Chatbot } from './Chatbot';
import { cn } from '../lib/utils';

interface NavItem {
  to: string;
  labelKey: string;
  icon: React.ComponentType<{ className?: string }>;
  end?: boolean;
}

const NAV: Record<Role, NavItem[]> = {
  CITIZEN: [
    { to: '/citizen/dashboard', labelKey: 'nav.overview', icon: LayoutDashboard, end: true },
    { to: '/citizen/complaints', labelKey: 'nav.myComplaints', icon: ClipboardList, end: true },
    { to: '/citizen/complaints/new', labelKey: 'nav.newComplaint', icon: FilePlus2 },
    { to: '/track', labelKey: 'nav.track', icon: MapPin },
    { to: '/citizen/profile', labelKey: 'nav.profile', icon: UserRound },
  ],
  ADMIN: [
    { to: '/admin/dashboard', labelKey: 'nav.overview', icon: LayoutDashboard, end: true },
    { to: '/admin/complaints', labelKey: 'nav.complaints', icon: ClipboardList },
    { to: '/admin/users', labelKey: 'nav.users', icon: Users },
    { to: '/admin/departments', labelKey: 'nav.departments', icon: FolderTree },
    { to: '/admin/analytics', labelKey: 'nav.analytics', icon: BarChart3 },
    { to: '/admin/audit', labelKey: 'nav.audit', icon: ShieldCheck },
  ],
  OFFICER: [
    { to: '/officer/dashboard', labelKey: 'nav.overview', icon: LayoutDashboard, end: true },
    { to: '/officer/complaints', labelKey: 'nav.complaints', icon: ClipboardList },
    { to: '/officer/workers', labelKey: 'nav.workers', icon: Wrench },
    { to: '/officer/analytics', labelKey: 'nav.analytics', icon: BarChart3 },
  ],
  WORKER: [
    { to: '/worker/dashboard', labelKey: 'nav.overview', icon: LayoutDashboard, end: true },
    { to: '/worker/tasks', labelKey: 'nav.tasks', icon: ClipboardList },
    { to: '/worker/profile', labelKey: 'nav.profile', icon: UserRound },
  ],
};

export function RoleLayout() {
  const { t } = useTranslation();
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const [drawer, setDrawer] = useState(false);
  const [menu, setMenu] = useState(false);

  const role = (user?.role || 'CITIZEN') as Role;
  const nav = NAV[role];
  const activeItem = useMemo(
    () =>
      [...nav]
        .sort((a, b) => b.to.length - a.to.length)
        .find((item) => location.pathname === item.to || (!item.end && location.pathname.startsWith(item.to))),
    [nav, location.pathname],
  );

  const { data: userStats } = useQuery({
    queryKey: ['user-stats'],
    queryFn: usersApi.stats,
    enabled: role === 'ADMIN',
    staleTime: 60_000,
  });

  useEffect(() => {
    const token = localStorage.getItem(ACCESS_KEY);
    if (token) connectSocket(token);
    return () => disconnectSocket();
  }, []);

  useSocketEvent('notification', () => {
    void queryClient.invalidateQueries({ queryKey: ['notifications'] });
  });
  useSocketEvent('complaint:created', () => {
    void queryClient.invalidateQueries({ queryKey: ['complaints'] });
    void queryClient.invalidateQueries({ queryKey: ['analytics'] });
  });
  useSocketEvent('complaint:resolved', () => {
    void queryClient.invalidateQueries({ queryKey: ['complaints'] });
    void queryClient.invalidateQueries({ queryKey: ['analytics'] });
  });
  useSocketEvent('task:assigned', () => {
    void queryClient.invalidateQueries({ queryKey: ['complaints'] });
  });

  useEffect(() => {
    setDrawer(false);
    setMenu(false);
  }, [location.pathname]);

  const onLogout = async () => {
    await logout();
    navigate('/');
  };

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="flex h-16 items-center justify-between px-5">
        <Logo />
        <button
          type="button"
          onClick={() => setDrawer(false)}
          className="rounded-lg p-1.5 text-muted-foreground lg:hidden"
          aria-label={t('common.close')}
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="mx-4 mb-4 flex items-center gap-2.5 rounded-xl bg-civic-50 px-3 py-2.5">
        <Avatar name={user?.name} size="sm" />
        <div className="min-w-0">
          <p className="truncate text-xs font-bold text-civic-900">{user?.name}</p>
          <p className="truncate text-[10px] font-medium uppercase tracking-wide text-civic-700/70">
            {t(`roles.${role}`)}
            {user?.department ? ` · ${user.department.name}` : ''}
          </p>
        </div>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 pb-4">
        {nav.map((item) => {
          const Icon = item.icon;
          const pending = role === 'ADMIN' && item.to === '/admin/users' && (userStats?.pending || 0) > 0;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition',
                  isActive
                    ? 'bg-civic-700 text-white shadow-sm'
                    : 'text-foreground/70 hover:bg-civic-50 hover:text-civic-900',
                )
              }
            >
              <Icon className="h-[18px] w-[18px] shrink-0" />
              <span className="flex-1 truncate">{t(item.labelKey)}</span>
              {pending && (
                <span className="rounded-full bg-saffron-400 px-1.5 py-0.5 text-[10px] font-bold text-civic-950">
                  {userStats?.pending}
                </span>
              )}
            </NavLink>
          );
        })}

        <div className="pt-3">
          <p className="px-3 pb-1 text-[10px] font-bold uppercase tracking-[0.16em] text-muted-foreground/60">
            {t('nav.publicDashboard')}
          </p>
          <Link
            to="/public-dashboard"
            className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-foreground/60 transition hover:bg-civic-50 hover:text-civic-900"
          >
            <BarChart3 className="h-[18px] w-[18px]" /> {t('nav.analytics')}
          </Link>
        </div>
      </nav>

      <div className="border-t border-border/70 p-3">
        <button
          type="button"
          onClick={() => void onLogout()}
          className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-muted-foreground transition hover:bg-rose-50 hover:text-rose-700"
        >
          <LogOut className="h-[18px] w-[18px]" /> {t('common.logout')}
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-background">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 border-r border-border/70 bg-white/95 backdrop-blur lg:block">
        {sidebar}
      </aside>

      {drawer && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            className="absolute inset-0 bg-slate-950/40 backdrop-blur-[2px]"
            aria-label="Close menu"
            onClick={() => setDrawer(false)}
          />
          <div className="absolute inset-y-0 left-0 w-[min(84vw,18rem)] bg-white shadow-float">{sidebar}</div>
        </div>
      )}

      <div className="lg:pl-64">
        <header className="sticky top-0 z-20 border-b border-border/70 bg-background/85 backdrop-blur-md">
          <div className="flex h-16 items-center gap-3 px-4 sm:px-6">
            <button
              type="button"
              onClick={() => setDrawer(true)}
              className="rounded-lg p-2 text-foreground/70 hover:bg-muted lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold text-foreground">{t(activeItem?.labelKey || 'nav.dashboard')}</p>
              <p className="hidden text-[11px] text-muted-foreground sm:block">
                {t('common.appName')} · {t(`roles.${role}`)}
              </p>
            </div>
            <LanguageToggle className="hidden sm:inline-flex" />
            <NotificationBell />
            <div className="relative">
              <button
                type="button"
                onClick={() => setMenu((value) => !value)}
                className="flex items-center gap-2 rounded-full border border-border bg-white p-0.5 pr-2 transition hover:border-civic-300"
                aria-label="Account menu"
              >
                <Avatar name={user?.name} size="sm" />
                <span className="hidden max-w-[7rem] truncate text-xs font-semibold text-foreground/80 sm:block">
                  {user?.name?.split(' ')[0]}
                </span>
              </button>
              {menu && (
                <div className="absolute right-0 z-40 mt-2 w-52 overflow-hidden rounded-xl border border-border bg-white py-1 shadow-float animate-fade-up">
                  <div className="border-b border-border/60 px-3 py-2">
                    <p className="truncate text-xs font-bold">{user?.name}</p>
                    <p className="truncate text-[10px] text-muted-foreground">{user?.email}</p>
                  </div>
                  {(role === 'CITIZEN' || role === 'WORKER') && (
                    <Link
                      to={`/${role.toLowerCase()}/profile`}
                      className="flex items-center gap-2 px-3 py-2 text-xs font-medium text-foreground/75 hover:bg-civic-50"
                    >
                      <UserRound className="h-3.5 w-3.5" /> {t('nav.profile')}
                    </Link>
                  )}
                  <Link
                    to="/public-dashboard"
                    className="flex items-center gap-2 px-3 py-2 text-xs font-medium text-foreground/75 hover:bg-civic-50"
                  >
                    <BellRing className="h-3.5 w-3.5" /> {t('nav.publicDashboard')}
                  </Link>
                  <button
                    type="button"
                    onClick={() => void onLogout()}
                    className="flex w-full items-center gap-2 px-3 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50"
                  >
                    <LogOut className="h-3.5 w-3.5" /> {t('common.logout')}
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1400px] px-4 py-5 sm:px-6 sm:py-6">
          <Outlet />
        </main>
      </div>

      <Chatbot />
    </div>
  );
}
