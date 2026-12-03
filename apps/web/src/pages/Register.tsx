import { useMemo, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, Clock3, Eye, EyeOff } from 'lucide-react';
import { toast } from 'sonner';
import { AuthShell } from '../components/AuthShell';
import { Button } from '../components/ui/button';
import { Input, Label, Select } from '../components/ui/input';
import { useAuth, roleHome } from '../contexts/AuthContext';
import { apiErrorMessage, catalogApi } from '../lib/api';
import type { Role } from '../lib/types';
import { cn } from '../lib/utils';

const ROLE_SLUGS: Record<string, Role> = {
  citizen: 'CITIZEN',
  admin: 'ADMIN',
  officer: 'OFFICER',
  worker: 'WORKER',
};

export default function RegisterPage() {
  const { t, i18n } = useTranslation();
  const { role: slug } = useParams();
  const navigate = useNavigate();
  const { user, register } = useAuth();
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<{ message?: string } | null>(null);

  const role = ROLE_SLUGS[slug || ''];
  const needsDepartment = role === 'OFFICER' || role === 'WORKER';

  const { data: departments = [] } = useQuery({
    queryKey: ['departments'],
    queryFn: () => catalogApi.departments(),
    enabled: needsDepartment,
  });

  const schema = useMemo(
    () =>
      z
        .object({
          name: z.string().min(2, t('common.required')).max(80),
          email: z.string().email(t('auth.emailPlaceholder')),
          phone: z.string().max(20).optional().or(z.literal('')),
          password: z
            .string()
            .min(8, t('auth.passwordNote'))
            .regex(/[A-Za-z]/, t('auth.passwordNote'))
            .regex(/[0-9]/, t('auth.passwordNote')),
          confirmPassword: z.string().min(1, t('common.required')),
          departmentId: z.string().optional(),
          employeeId: z.string().max(40).optional().or(z.literal('')),
          zone: z.string().max(80).optional().or(z.literal('')),
          address: z.string().max(300).optional().or(z.literal('')),
          city: z.string().max(80).optional().or(z.literal('')),
          inviteCode: z.string().optional().or(z.literal('')),
        })
        .refine((data) => data.password === data.confirmPassword, {
          message: t('auth.confirmPassword'),
          path: ['confirmPassword'],
        })
        .refine((data) => role !== 'OFFICER' || !!data.departmentId, {
          message: t('auth.selectDepartment'),
          path: ['departmentId'],
        }),
    [role, t],
  );

  type FormValues = z.infer<typeof schema>;

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: '',
      email: '',
      phone: '',
      password: '',
      confirmPassword: '',
      departmentId: '',
      employeeId: '',
      zone: '',
      address: '',
      city: 'Chennai',
      inviteCode: '',
    },
  });

  if (!role) return <Navigate to="/not-found" replace />;
  if (user && !pending) return <Navigate to={roleHome(user.role)} replace />;

  const onSubmit = form.handleSubmit(async (values) => {
    setError(null);
    const { confirmPassword, ...rest } = values;
    const payload: Record<string, unknown> = {
      ...rest,
      preferredLanguage: i18n.language === 'ta' ? 'ta' : 'en',
      departmentId: rest.departmentId || undefined,
      employeeId: rest.employeeId || undefined,
      zone: rest.zone || undefined,
      address: rest.address || undefined,
      city: rest.city || undefined,
      inviteCode: rest.inviteCode || undefined,
      phone: rest.phone || undefined,
    };
    try {
      const result = await register(role, payload);
      if (result.requiresApproval) {
        setPending({ message: result.message });
      } else {
        toast.success(t('auth.createAccount'));
        navigate(roleHome(role), { replace: true });
      }
    } catch (err) {
      setError(apiErrorMessage(err, t('common.somethingWrong')));
    }
  });

  if (pending) {
    return (
      <AuthShell
        title={t('auth.pendingTitle')}
        subtitle={t('auth.registerSubtitle', { role: t(`roles.${role}`) })}
        footer={
          <Link to={`/login/${slug}`} className="font-semibold text-civic-700 hover:underline">
            {t('auth.signInInstead')}
          </Link>
        }
      >
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
            <Clock3 className="h-5 w-5" />
          </span>
          <h2 className="mt-3 font-bold text-amber-900">{t('auth.pendingTitle')}</h2>
          <p className="mt-1.5 text-sm leading-relaxed text-amber-800/80">{pending.message || t('auth.pendingMessage')}</p>
          <Link
            to={`/login/${slug}`}
            className="mt-4 inline-flex h-10 items-center rounded-xl bg-amber-700 px-4 text-sm font-semibold text-white hover:bg-amber-800"
          >
            {t('auth.signInInstead')}
          </Link>
        </div>
        <p className="mt-4 flex items-start gap-2 rounded-xl bg-muted/60 p-3 text-xs text-muted-foreground">
          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          {t('auth.pendingMessage')}
        </p>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title={t('auth.createAccount')}
      subtitle={t('auth.registerSubtitle', { role: t(`roles.${role}`) })}
      footer={
        <>
          {t('auth.haveAccount')}{' '}
          <Link to={`/login/${slug}`} className="font-semibold text-civic-700 hover:underline">
            {t('auth.signInInstead')}
          </Link>
        </>
      }
    >
      <div className="mb-5 grid grid-cols-4 gap-1 rounded-xl bg-muted/70 p-1">
        {(Object.keys(ROLE_SLUGS) as Array<keyof typeof ROLE_SLUGS>).map((key) => (
          <Link
            key={key}
            to={`/register/${key}`}
            className={cn(
              'rounded-lg px-1 py-1.5 text-center text-[11px] font-semibold transition',
              key === slug ? 'bg-white text-civic-800 shadow-sm' : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {t(`roles.${ROLE_SLUGS[key]}`)}
          </Link>
        ))}
      </div>

      <form onSubmit={onSubmit} className="space-y-3.5" noValidate>
        <div>
          <Label htmlFor="name">{t('auth.name')}</Label>
          <Input id="name" placeholder={t('auth.namePlaceholder')} autoComplete="name" {...form.register('name')} />
          {form.formState.errors.name && <p className="mt-1 text-xs text-rose-600">{form.formState.errors.name.message}</p>}
        </div>

        <div className="grid gap-3.5 sm:grid-cols-2">
          <div>
            <Label htmlFor="email">{t('auth.email')}</Label>
            <Input id="email" type="email" placeholder={t('auth.emailPlaceholder')} autoComplete="email" {...form.register('email')} />
            {form.formState.errors.email && <p className="mt-1 text-xs text-rose-600">{form.formState.errors.email.message}</p>}
          </div>
          <div>
            <Label htmlFor="phone">{t('auth.phone')}</Label>
            <Input id="phone" type="tel" placeholder={t('auth.phonePlaceholder')} autoComplete="tel" {...form.register('phone')} />
          </div>
        </div>

        {role === 'CITIZEN' && (
          <div className="grid gap-3.5 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Label htmlFor="address">{t('auth.address')}</Label>
              <Input id="address" placeholder="Street, area, landmark" {...form.register('address')} />
            </div>
            <div>
              <Label htmlFor="city">{t('auth.city')}</Label>
              <Input id="city" placeholder="Chennai" {...form.register('city')} />
            </div>
          </div>
        )}

        {needsDepartment && (
          <div className="grid gap-3.5 sm:grid-cols-2">
            <div className={role === 'OFFICER' ? 'sm:col-span-2' : ''}>
              <Label htmlFor="departmentId">{t('auth.department')}</Label>
              <Select id="departmentId" {...form.register('departmentId')}>
                <option value="">{t('auth.selectDepartment')}</option>
                {departments.map((department) => (
                  <option key={department.id} value={department.id}>
                    {i18n.language === 'ta' ? department.nameTa : department.name}
                  </option>
                ))}
              </Select>
              {form.formState.errors.departmentId && (
                <p className="mt-1 text-xs text-rose-600">{form.formState.errors.departmentId.message}</p>
              )}
            </div>
            <div>
              <Label htmlFor="employeeId">{t('auth.employeeId')}</Label>
              <Input id="employeeId" placeholder="EMP-1024" {...form.register('employeeId')} />
            </div>
            {role === 'WORKER' && (
              <div className="sm:col-span-2">
                <Label htmlFor="zone">{t('auth.zone')}</Label>
                <Input id="zone" placeholder="Ward 12, Anna Nagar" {...form.register('zone')} />
              </div>
            )}
          </div>
        )}

        {role === 'ADMIN' && (
          <div>
            <Label htmlFor="inviteCode">{t('auth.inviteCode')}</Label>
            <Input id="inviteCode" placeholder="SMARTCIVIC-ADMIN-2026" {...form.register('inviteCode')} />
            <p className="mt-1 text-[11px] text-muted-foreground">{t('auth.inviteCodeHint')}</p>
          </div>
        )}

        <div>
          <Label htmlFor="password">{t('auth.password')}</Label>
          <div className="relative">
            <Input
              id="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              placeholder={t('auth.passwordPlaceholder')}
              className="pr-10"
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
          {form.formState.errors.password && <p className="mt-1 text-xs text-rose-600">{form.formState.errors.password.message}</p>}
          <p className="mt-1 text-[11px] text-muted-foreground">{t('auth.passwordNote')}</p>
        </div>

        <div>
          <Label htmlFor="confirmPassword">{t('auth.confirmPassword')}</Label>
          <Input id="confirmPassword" type="password" autoComplete="new-password" {...form.register('confirmPassword')} />
          {form.formState.errors.confirmPassword && (
            <p className="mt-1 text-xs text-rose-600">{form.formState.errors.confirmPassword.message}</p>
          )}
        </div>

        {error && <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">{error}</div>}

        <Button type="submit" size="lg" className="w-full" loading={form.formState.isSubmitting}>
          {form.formState.isSubmitting ? t('auth.creating') : t('auth.create')}
        </Button>

        {role !== 'CITIZEN' && (
          <p className="rounded-xl bg-muted/60 px-3 py-2 text-[11px] leading-relaxed text-muted-foreground">
            {t('auth.pendingMessage')}
          </p>
        )}
      </form>
    </AuthShell>
  );
}
