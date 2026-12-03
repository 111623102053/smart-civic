import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { FilePlus2 } from 'lucide-react';
import { ComplaintListPage } from '../../components/ComplaintListPage';

export default function CitizenComplaintsPage() {
  const { t } = useTranslation();
  return (
    <ComplaintListPage
      basePath="/citizen/complaints"
      title={t('complaints.myTitle')}
      subtitle={t('dashboard.citizenSubtitle')}
      action={
        <Link
          to="/citizen/complaints/new"
          className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-civic-700 px-4 text-sm font-semibold text-white hover:bg-civic-800"
        >
          <FilePlus2 className="h-4 w-4" /> {t('complaints.reportNew')}
        </Link>
      }
    />
  );
}
