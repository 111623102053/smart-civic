import { useTranslation } from 'react-i18next';
import { ComplaintListPage } from '../../components/ComplaintListPage';

export default function AdminComplaintsPage() {
  const { t } = useTranslation();
  return (
    <ComplaintListPage
      basePath="/admin/complaints"
      title={t('complaints.title')}
      subtitle={t('dashboard.adminSubtitle')}
      showCitizen
      showDepartmentFilter
    />
  );
}
