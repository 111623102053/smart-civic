import { useTranslation } from 'react-i18next';
import { AnalyticsView } from '../../components/AnalyticsView';

export default function AdminAnalyticsPage() {
  const { t } = useTranslation();
  return <AnalyticsView title={t('analytics.title')} subtitle={t('analytics.subtitle')} />;
}
