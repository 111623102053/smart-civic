import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ShieldX } from 'lucide-react';
import { useAuth, roleHome } from '../contexts/AuthContext';

export default function UnauthorizedPage() {
  const { t } = useTranslation();
  const { user, logout } = useAuth();
  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <div className="surface max-w-md p-8 text-center">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
          <ShieldX className="h-7 w-7" />
        </span>
        <h1 className="mt-4 font-display text-xl font-bold">{t('errors.unauthorizedTitle')}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{t('errors.unauthorizedBody')}</p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <Link
            to={user ? roleHome(user.role) : '/login/citizen'}
            className="inline-flex h-10 items-center rounded-xl bg-civic-700 px-4 text-sm font-semibold text-white hover:bg-civic-800"
          >
            {t('errors.goDashboard')}
          </Link>
          <button
            type="button"
            onClick={() => void logout()}
            className="inline-flex h-10 items-center rounded-xl border border-border bg-white px-4 text-sm font-semibold text-foreground/75"
          >
            {t('common.logout')}
          </button>
        </div>
      </div>
    </div>
  );
}
