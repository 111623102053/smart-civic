import { useTranslation } from 'react-i18next';
import { Mail, MapPin, MessageSquare, Phone } from 'lucide-react';
import { PageHeader } from '../components/PageHeader';
import { Button } from '../components/ui/button';

function InfoPage({
  title,
  lead,
  updated,
  sections,
}: {
  title: string;
  lead: string;
  updated?: string;
  sections: Array<{ title: string; body: string }>;
}) {
  return (
    <div className="container max-w-3xl py-10 sm:py-14">
      <PageHeader title={title} subtitle={lead} />
      {updated && <p className="mt-3 text-xs font-medium text-muted-foreground">{updated}</p>}
      <div className="mt-8 space-y-4">
        {sections.map((section) => (
          <section key={section.title} className="surface p-5">
            <h2 className="font-display text-base font-extrabold text-foreground">{section.title}</h2>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{section.body}</p>
          </section>
        ))}
      </div>
    </div>
  );
}

export function PrivacyPage() {
  const { t } = useTranslation();
  return (
    <InfoPage
      title={t('info.privacyTitle')}
      lead={t('info.privacyLead')}
      updated={t('info.updated')}
      sections={[
        { title: t('info.privacyDataTitle'), body: t('info.privacyDataBody') },
        { title: t('info.privacyUseTitle'), body: t('info.privacyUseBody') },
        { title: t('info.privacyShareTitle'), body: t('info.privacyShareBody') },
        { title: t('info.privacySecurityTitle'), body: t('info.privacySecurityBody') },
        { title: t('info.privacyRightsTitle'), body: t('info.privacyRightsBody') },
        { title: t('info.privacyContactTitle'), body: t('info.privacyContactBody') },
      ]}
    />
  );
}

export function TermsPage() {
  const { t } = useTranslation();
  return (
    <InfoPage
      title={t('info.termsTitle')}
      lead={t('info.termsLead')}
      updated={t('info.updated')}
      sections={[
        { title: t('info.termsUseTitle'), body: t('info.termsUseBody') },
        { title: t('info.termsAccountTitle'), body: t('info.termsAccountBody') },
        { title: t('info.termsContentTitle'), body: t('info.termsContentBody') },
        { title: t('info.termsLiabilityTitle'), body: t('info.termsLiabilityBody') },
        { title: t('info.termsChangesTitle'), body: t('info.termsChangesBody') },
      ]}
    />
  );
}

export function AccessibilityPage() {
  const { t } = useTranslation();
  return (
    <InfoPage
      title={t('info.accessibilityTitle')}
      lead={t('info.accessibilityLead')}
      updated={t('info.updated')}
      sections={[
        { title: t('info.accessibilityStandardsTitle'), body: t('info.accessibilityStandardsBody') },
        { title: t('info.accessibilityFeaturesTitle'), body: t('info.accessibilityFeaturesBody') },
        { title: t('info.accessibilityFeedbackTitle'), body: t('info.accessibilityFeedbackBody') },
      ]}
    />
  );
}

export function ContactPage() {
  const { t } = useTranslation();

  const details = [
    { icon: Mail, label: t('info.contactEmailLabel'), value: 'help@smartcivic.gov', href: 'mailto:help@smartcivic.gov' },
    { icon: Phone, label: t('info.contactPhoneLabel'), value: '1800-425-0000', href: 'tel:18004250000' },
    { icon: MapPin, label: t('info.contactAddressLabel'), value: t('info.contactAddress') },
  ];

  return (
    <div className="container max-w-3xl py-10 sm:py-14">
      <PageHeader title={t('info.contactTitle')} subtitle={t('info.contactLead')} />

      <div className="mt-8 grid gap-3 sm:grid-cols-3">
        {details.map((detail) => (
          <div key={detail.label} className="surface p-4">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-civic-50 text-civic-700">
              <detail.icon className="h-4 w-4" />
            </span>
            <p className="mt-3 text-[10px] font-bold uppercase tracking-wide text-muted-foreground">{detail.label}</p>
            {detail.href ? (
              <a href={detail.href} className="mt-0.5 block text-sm font-semibold text-foreground hover:text-civic-700">
                {detail.value}
              </a>
            ) : (
              <p className="mt-0.5 text-sm font-semibold text-foreground">{detail.value}</p>
            )}
          </div>
        ))}
      </div>

      <div className="surface mt-4 p-5">
        <h2 className="font-display text-base font-extrabold">{t('info.contactHoursTitle')}</h2>
        <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{t('info.contactHoursBody')}</p>
      </div>

      <div className="mt-4 flex flex-col gap-3 rounded-2xl bg-civic-900 p-5 text-white sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/10">
            <MessageSquare className="h-4 w-4" />
          </span>
          <div>
            <h2 className="text-sm font-bold">{t('info.contactChatTitle')}</h2>
            <p className="mt-0.5 text-xs text-white/70">{t('info.contactChatBody')}</p>
          </div>
        </div>
        <Button
          type="button"
          className="shrink-0 bg-saffron-500 hover:bg-saffron-600"
          onClick={() => window.dispatchEvent(new CustomEvent('smartcivic:open-chat'))}
        >
          <MessageSquare className="h-4 w-4" /> {t('info.contactChatButton')}
        </Button>
      </div>
    </div>
  );
}
