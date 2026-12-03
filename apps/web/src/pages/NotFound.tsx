import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Compass, Home } from 'lucide-react';
import { useAuth, roleHome } from '../contexts/AuthContext';

export default function NotFoundPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  return (
    <div className="flex min-h-[70vh] items-center justify-center px-4 py-16">
      <div className="text-center">
        <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-civic-50 text-civic-700">
          <Compass className="h-8 w-8" />
        </span>
        <p className="mt-4 font-display text-6xl font-extrabold tracking-tight text-civic-200">404</p>
        <h1 className="mt-1 font-display text-2xl font-bold">{t('errors.notFoundTitle')}</h1>
        <p className="mx-auto mt-2 max-w-sm text-sm text-muted-foreground">{t('errors.notFoundBody')}</p>
        <Link
          to={user ? roleHome(user.role) : '/'}
          className="mt-5 inline-flex h-11 items-center gap-2 rounded-xl bg-civic-700 px-5 text-sm font-semibold text-white hover:bg-civic-800"
        >
          <Home className="h-4 w-4" /> {user ? t('errors.goDashboard') : t('errors.goHome')}
        </Link>
      </div>
    </div>
  );
}
