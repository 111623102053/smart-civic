import { useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { complaintsApi } from '../../lib/api';
import { ComplaintDetailView } from '../../components/ComplaintDetailView';

export default function CitizenComplaintDetail() {
  const { id = '' } = useParams();
  const { t } = useTranslation();
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['complaint', id],
    queryFn: () => complaintsApi.get(id),
    enabled: !!id,
    retry: false,
  });

  return (
    <ComplaintDetailView
      complaint={data}
      isLoading={isLoading}
      isError={isError}
      error={error}
      backTo="/citizen/complaints"
      backLabel={t('complaints.myTitle')}
      onRefetch={() => void refetch()}
    />
  );
}
