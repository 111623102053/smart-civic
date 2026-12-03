import { useTranslation } from 'react-i18next';
import { ComplaintListPage } from '../../components/ComplaintListPage';

export default function OfficerComplaintsPage() {
  const { t } = useTranslation();
  return (
    <ComplaintListPage
      basePath="/officer/complaints"
      title={t('complaints.title')}
      subtitle={t('dashboard.officerSubtitle')}
      showCitizen
    />
  );
}
