import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useMutation } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { BadgeCheck, Building2, KeyRound, Mail, MapPin, Save, ShieldCheck, Wrench } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../../contexts/AuthContext';
import { apiErrorMessage, authApi } from '../../lib/api';
import { PageHeader } from '../../components/PageHeader';
import { Avatar } from '../../components/Avatar';
import { ShareLocationButton } from '../../components/ShareLocationButton';
import { Button } from '../../components/ui/button';
import { Input, Label, Select, Textarea } from '../../components/ui/input';
import { formatDate } from '../../lib/utils';

interface ProfileForm {
  name: string;
  phone: string;
  preferredLanguage: string;
  zone: string;
  address: string;
  city: string;
  bio: string;
}

export default function WorkerProfilePage() {
  const { t } = useTranslation();
  const { user, setUser } = useAuth();
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const form = useForm<ProfileForm>({
    defaultValues: {
      name: user?.name || '',
      phone: user?.phone || '',
      preferredLanguage: user?.preferredLanguage || 'en',
      zone: user?.zone || '',
      address: user?.profile?.address || '',
      city: user?.profile?.city || '',
      bio: user?.profile?.bio || '',
    },
  });

  useEffect(() => {
    if (!user) return;
    form.reset({
      name: user.name || '',
      phone: user.phone || '',
      preferredLanguage: user.preferredLanguage || 'en',
      zone: user.zone || '',
      address: user.profile?.address || '',
      city: user.profile?.city || '',
      bio: user.profile?.bio || '',
    });
  }, [user, form]);

  const mutation = useMutation({
    mutationFn: (values: ProfileForm) => authApi.updateProfile(values),
    onSuccess: (updated) => {
      setUser({ ...user!, ...updated });
      toast.success(t('common.save'));
    },
    onError: (error) => toast.error(apiErrorMessage(error, t('common.somethingWrong'))),
  });

  const passwordMutation = useMutation({
    mutationFn: () => authApi.changePassword({ currentPassword, newPassword }),
    onSuccess: () => {
      toast.success(t('common.save'));
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPasswordOpen(false);
    },
    onError: (error) => toast.error(apiErrorMessage(error, t('common.somethingWrong'))),
  });

  if (!user) return null;

  const passwordValid = newPassword.length >= 8 && newPassword === confirmPassword;

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title={t('nav.profile')} subtitle={t('dashboard.workerSubtitle')} />

      <div className="mt-4 surface p-4">
        <div className="flex items-center gap-3">
          <Avatar name={user.name} size="lg" />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <h2 className="truncate font-display text-lg font-extrabold">{user.name}</h2>
              <BadgeCheck className="h-4 w-4 shrink-0 text-emerald-500" />
            </div>
            <p className="truncate text-xs text-muted-foreground">{user.email}</p>
            <div className="mt-1 flex flex-wrap gap-1.5">
              <span className="chip bg-civic-50 text-civic-700">
                <Wrench className="h-3 w-3" /> {t('roles.WORKER')}
              </span>
              <span className="chip bg-emerald-50 text-emerald-700">
                <ShieldCheck className="h-3 w-3" /> {user.status}
              </span>
            </div>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2 text-xs">
          <div className="rounded-xl bg-muted/50 px-3 py-2">
            <p className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">{t('complaints.employeeId')}</p>
            <p className="mt-0.5 truncate font-semibold">{user.employeeId || '—'}</p>
          </div>
          <div className="rounded-xl bg-muted/50 px-3 py-2">
            <p className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">{t('common.department')}</p>
            <p className="mt-0.5 truncate font-semibold">{user.department?.name || '—'}</p>
          </div>
          <div className="rounded-xl bg-muted/50 px-3 py-2">
            <p className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">{t('complaints.zone')}</p>
            <p className="mt-0.5 truncate font-semibold">{user.zone || '—'}</p>
          </div>
          <div className="rounded-xl bg-muted/50 px-3 py-2">
            <p className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">{t('admin.joined')}</p>
            <p className="mt-0.5 truncate font-semibold">{user.createdAt ? formatDate(user.createdAt) : '—'}</p>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <ShareLocationButton size="default" />
          {user.phone && (
            <a
              href={`tel:${user.phone}`}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-border bg-white px-3 text-xs font-semibold text-foreground/75 hover:border-civic-300"
            >
              <Mail className="h-3.5 w-3.5" /> {user.phone}
            </a>
          )}
          {user.department && (
            <span className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-border bg-white px-3 text-xs font-semibold text-foreground/75">
              <Building2 className="h-3.5 w-3.5" /> {user.department.name}
            </span>
          )}
        </div>
      </div>

      <form onSubmit={form.handleSubmit((values) => mutation.mutate(values))} className="mt-4 surface p-5">
        <h2 className="text-base font-bold">{t('nav.profile')}</h2>
        <div className="mt-4 space-y-3.5">
          <div className="grid gap-3.5 sm:grid-cols-2">
            <div>
              <Label htmlFor="name">{t('auth.name')}</Label>
              <Input id="name" {...form.register('name')} />
            </div>
            <div>
              <Label htmlFor="phone">{t('auth.phone')}</Label>
              <Input id="phone" type="tel" {...form.register('phone')} />
            </div>
          </div>
          <div className="grid gap-3.5 sm:grid-cols-2">
            <div>
              <Label htmlFor="zone">{t('auth.zone')}</Label>
              <Input id="zone" placeholder="Zone 4, Anna Nagar" {...form.register('zone')} />
            </div>
            <div>
              <Label htmlFor="preferredLanguage">{t('common.language')}</Label>
              <Select id="preferredLanguage" {...form.register('preferredLanguage')}>
                <option value="en">{t('common.english')}</option>
                <option value="ta">{t('common.tamil')}</option>
              </Select>
            </div>
          </div>
          <div>
            <Label htmlFor="address">{t('auth.address')}</Label>
            <Input id="address" {...form.register('address')} />
          </div>
          <div>
            <Label htmlFor="city">{t('auth.city')}</Label>
            <Input id="city" {...form.register('city')} />
          </div>
          <div>
            <Label htmlFor="bio">{t('admin.description')}</Label>
            <Textarea id="bio" rows={3} placeholder="Skills, certifications, shift preferences…" {...form.register('bio')} />
          </div>
        </div>
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <Button type="button" variant="outline" onClick={() => setPasswordOpen((value) => !value)}>
            <KeyRound className="h-4 w-4" /> {t('auth.password', { defaultValue: 'Password' })}
          </Button>
          <Button type="submit" loading={mutation.isPending}>
            <Save className="h-4 w-4" /> {t('common.save')}
          </Button>
        </div>
      </form>

      {passwordOpen && (
        <div className="mt-4 surface p-5">
          <h2 className="text-base font-bold">{t('auth.password')}</h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            <div>
              <Label>{t('auth.password')}</Label>
              <Input type="password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} autoComplete="current-password" />
            </div>
            <div>
              <Label>{t('auth.confirmPassword')}</Label>
              <Input type="password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} autoComplete="new-password" />
            </div>
            <div>
              <Label>{t('auth.confirmPassword')}</Label>
              <Input type="password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} autoComplete="new-password" />
            </div>
          </div>
          <p className="mt-2 flex items-center gap-1.5 text-[11px] text-muted-foreground">
            <MapPin className="h-3 w-3" /> {t('auth.passwordNote')}
          </p>
          <div className="mt-3 flex justify-end">
            <Button
              onClick={() => passwordMutation.mutate()}
              loading={passwordMutation.isPending}
              disabled={!currentPassword || !passwordValid}
            >
              <Save className="h-4 w-4" /> {t('common.save')}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
