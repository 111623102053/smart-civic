import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { useMutation } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { BadgeCheck, Mail, Save, ShieldCheck, UserRound } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../../contexts/AuthContext';
import { apiErrorMessage, authApi } from '../../lib/api';
import { PageHeader } from '../../components/PageHeader';
import { Avatar } from '../../components/Avatar';
import { Button } from '../../components/ui/button';
import { Input, Label, Select } from '../../components/ui/input';
import { formatDate } from '../../lib/utils';

interface ProfileForm {
  name: string;
  phone: string;
  address: string;
  city: string;
  ward: string;
  preferredLanguage: string;
}

export default function CitizenProfilePage() {
  const { t, i18n } = useTranslation();
  const { user, setUser } = useAuth();
  const form = useForm<ProfileForm>({
    defaultValues: {
      name: user?.name || '',
      phone: user?.phone || '',
      address: user?.profile?.address || '',
      city: user?.profile?.city || '',
      ward: user?.profile?.ward || '',
      preferredLanguage: user?.preferredLanguage || 'en',
    },
  });

  useEffect(() => {
    if (!user) return;
    form.reset({
      name: user.name || '',
      phone: user.phone || '',
      address: user.profile?.address || '',
      city: user.profile?.city || '',
      ward: user.profile?.ward || '',
      preferredLanguage: user.preferredLanguage || 'en',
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

  if (!user) return null;

  const isTa = i18n.language === 'ta';

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title={t('nav.profile')} subtitle={t('dashboard.citizenSubtitle')} />

      <div className="mt-5 grid gap-4 md:grid-cols-[1fr_1.5fr]">
        <div className="surface h-fit p-5 text-center">
          <div className="flex justify-center">
            <Avatar name={user.name} size="lg" />
          </div>
          <h2 className="mt-3 font-display text-lg font-extrabold">{user.name}</h2>
          <p className="text-xs text-muted-foreground">{user.email}</p>
          <div className="mt-3 flex flex-wrap justify-center gap-1.5">
            <span className="chip bg-civic-50 text-civic-700">
              <ShieldCheck className="h-3 w-3" /> {t(`roles.${user.role}`)}
            </span>
            <span className="chip bg-emerald-50 text-emerald-700">
              <BadgeCheck className="h-3 w-3" /> {user.status}
            </span>
          </div>
          <dl className="mt-5 space-y-2 text-left text-xs">
            <div className="flex items-center gap-2 rounded-lg bg-muted/50 px-3 py-2">
              <Mail className="h-3.5 w-3.5 text-civic-600" />
              <span className="truncate text-muted-foreground">{user.email}</span>
            </div>
            <div className="flex items-center gap-2 rounded-lg bg-muted/50 px-3 py-2">
              <UserRound className="h-3.5 w-3.5 text-civic-600" />
              <span className="text-muted-foreground">{t('admin.joined')}: {formatDate(user.createdAt)}</span>
            </div>
          </dl>
        </div>

        <form onSubmit={form.handleSubmit((values) => mutation.mutate(values))} className="surface p-5">
          <h2 className="text-base font-bold">{t('nav.profile')}</h2>
          <div className="mt-4 space-y-3.5">
            <div>
              <Label htmlFor="name">{t('auth.name')}</Label>
              <Input id="name" {...form.register('name')} />
            </div>
            <div className="grid gap-3.5 sm:grid-cols-2">
              <div>
                <Label htmlFor="phone">{t('auth.phone')}</Label>
                <Input id="phone" type="tel" {...form.register('phone')} />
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
            <div className="grid gap-3.5 sm:grid-cols-2">
              <div>
                <Label htmlFor="city">{t('auth.city')}</Label>
                <Input id="city" {...form.register('city')} />
              </div>
              <div>
                <Label htmlFor="ward">{t('common.ward')}</Label>
                <Input id="ward" placeholder="Ward 12, Anna Nagar" {...form.register('ward')} />
              </div>
            </div>
          </div>
          <div className="mt-5 flex justify-end">
            <Button type="submit" loading={mutation.isPending}>
              <Save className="h-4 w-4" /> {t('common.save')}
            </Button>
          </div>
          <p className="mt-3 rounded-xl bg-muted/50 px-3 py-2 text-[11px] text-muted-foreground">
            {isTa ? 'உங்கள் மொழி விருப்பம் அறிவிப்புகளுக்கும் AI பதில்களுக்கும் பயன்படுத்தப்படும்.' : 'Your language preference is used for notifications and AI responses.'}
          </p>
        </form>
      </div>
    </div>
  );
}
