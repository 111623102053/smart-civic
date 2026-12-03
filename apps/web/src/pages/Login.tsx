import { useMemo, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useTranslation } from 'react-i18next';
import { Eye, EyeOff, LockKeyhole, Mail } from 'lucide-react';
import { toast } from 'sonner';
import { AuthShell } from '../components/AuthShell';
import { Button } from '../components/ui/button';
import { Input, Label } from '../components/ui/input';
import { useAuth, roleHome } from '../contexts/AuthContext';
import { apiErrorMessage } from '../lib/api';
import type { Role } from '../lib/types';
import { cn } from '../lib/utils';

const ROLE_SLUGS: Record<string, Role> = {
  citizen: 'CITIZEN',
  admin: 'ADMIN',
  officer: 'OFFICER',
  worker: 'WORKER',
};

const DEMO: Record<Role, { email: string; password: string }> = {
  CITIZEN: { email: 'citizen@smartcivic.gov', password: 'Citizen@123' },
  ADMIN: { email: 'admin@smartcivic.gov', password: 'Admin@123' },
  OFFICER: { email: 'officer@smartcivic.gov', password: 'Officer@123' },
  WORKER: { email: 'worker@smartcivic.gov', password: 'Worker@123' },
};

export default function LoginPage() {
  const { t } = useTranslation();
  const { role: slug } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { user, login } = useAuth();
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const role = ROLE_SLUGS[slug || ''];

  const schema = useMemo(
    () =>
      z.object({
        email: z.string().email(t('auth.emailPlaceholder')),
        password: z.string().min(1, t('common.required')),
      }),
    [t],
  );

  const form = useForm<{ email: string; password: string }>({
    resolver: zodResolver(schema),
    defaultValues: { email: '', password: '' },
  });

  if (!role) {
    return <Navigate to="/not-found" replace />;
  }

  if (user) {
    return <Navigate to={roleHome(user.role)} replace />;
  }

  const onSubmit = form.handleSubmit(async (values) => {
    setError(null);
    try {
      const loggedIn = await login({ ...values, role });
      toast.success(t('auth.welcomeBack'));
      const from = (location.state as { from?: string } | null)?.from;
      const expected = `/${role.toLowerCase()}/`;
      navigate(from && from.startsWith(expected) ? from : roleHome(loggedIn.role), { replace: true });
    } catch (err) {
      const message = apiErrorMessage(err, t('auth.invalidRole'));
      setError(message);
    }
  });

  const fillDemo = () => {
    form.setValue('email', DEMO[role].email);
    form.setValue('password', DEMO[role].password);
    setError(null);
  };

  return (
    <AuthShell
      title={t('auth.welcomeBack')}
      subtitle={t('auth.signInSubtitle', { role: t(`roles.${role}`) })}
      footer={
        <>
          {t('auth.noAccount')}{' '}
          <Link to={`/register/${slug}`} className="font-semibold text-civic-700 hover:underline">
            {t('auth.createOne')}
          </Link>
        </>
      }
    >
      <div className="mb-5 grid grid-cols-4 gap-1 rounded-xl bg-muted/70 p-1">
        {(Object.keys(ROLE_SLUGS) as Array<keyof typeof ROLE_SLUGS>).map((key) => (
          <Link
            key={key}
            to={`/login/${key}`}
            className={cn(
              'rounded-lg px-1 py-1.5 text-center text-[11px] font-semibold transition',
              key === slug ? 'bg-white text-civic-800 shadow-sm' : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {t(`roles.${ROLE_SLUGS[key]}`)}
          </Link>
        ))}
      </div>

      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <div>
          <Label htmlFor="email">{t('auth.email')}</Label>
          <div className="relative">
            <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground/60" />
            <Input
              id="email"
              type="email"
              autoComplete="email"
              placeholder={t('auth.emailPlaceholder')}
              className="pl-10"
              {...form.register('email')}
            />
          </div>
          {form.formState.errors.email && (
            <p className="mt-1 text-xs text-rose-600">{form.formState.errors.email.message}</p>
          )}
        </div>

        <div>
          <Label htmlFor="password">{t('auth.password')}</Label>
          <div className="relative">
            <LockKeyhole className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground/60" />
            <Input
              id="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              placeholder={t('auth.passwordPlaceholder')}
              className="pl-10 pr-10"
              {...form.register('password')}
            />
            <button
              type="button"
              onClick={() => setShowPassword((value) => !value)}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-muted-foreground hover:text-foreground"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          {form.formState.errors.password && (
            <p className="mt-1 text-xs text-rose-600">{form.formState.errors.password.message}</p>
          )}
        </div>

        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">{error}</div>
        )}

        <Button type="submit" size="lg" className="w-full" loading={form.formState.isSubmitting}>
          {form.formState.isSubmitting ? t('auth.signingIn') : t('auth.signIn')}
        </Button>
      </form>

      <div className="mt-5 rounded-xl border border-dashed border-border bg-muted/40 p-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wide text-foreground/60">{t('auth.demoTitle')}</p>
            <p className="text-[11px] text-muted-foreground">{DEMO[role].email}</p>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={fillDemo}>
            {t('auth.fillDemo')}
          </Button>
        </div>
      </div>
    </AuthShell>
  );
}
