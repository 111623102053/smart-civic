import { useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { MapPin, Navigation, Phone } from 'lucide-react';
import { complaintsApi } from '../../lib/api';
import { navigationUrl } from '../../lib/geo';
import { ComplaintDetailView } from '../../components/ComplaintDetailView';
import { ShareLocationButton } from '../../components/ShareLocationButton';
import { Skeleton } from '../../components/ui/feedback';

export default function WorkerTaskDetailPage() {
  const { id = '' } = useParams();
  const { t } = useTranslation();
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['complaint', id],
    queryFn: () => complaintsApi.get(id),
    enabled: !!id,
    retry: false,
  });

  const citizenPhone = data?.reportedBy?.phone;

  return (
    <div className="mx-auto max-w-3xl">
      {isLoading && <Skeleton className="mb-3 h-14 w-full rounded-2xl" />}

      {data && (
        <div className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {data.latitude && data.longitude ? (
            <a
              href={navigationUrl(data.latitude, data.longitude)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl bg-civic-700 px-3 text-xs font-semibold text-white hover:bg-civic-800"
            >
              <Navigation className="h-4 w-4" /> {t('worker.navigate')}
            </a>
          ) : (
            <span className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl border border-dashed border-border bg-white px-3 text-xs font-semibold text-muted-foreground">
              <MapPin className="h-4 w-4" /> {t('complaints.noLocation')}
            </span>
          )}

          {citizenPhone ? (
            <a
              href={`tel:${citizenPhone}`}
              className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl border border-border bg-white px-3 text-xs font-semibold text-foreground/75 hover:border-civic-300"
            >
              <Phone className="h-4 w-4" /> {t('worker.callCitizen')}
            </a>
          ) : (
            <span className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl border border-dashed border-border bg-white px-3 text-xs font-semibold text-muted-foreground">
              <Phone className="h-4 w-4" /> {t('worker.callCitizen')}
            </span>
          )}

          <ShareLocationButton size="default" className="col-span-2 h-11 sm:col-span-1" />
        </div>
      )}

      <ComplaintDetailView
        complaint={data}
        isLoading={isLoading}
        isError={isError}
        error={error}
        backTo="/worker/tasks"
        backLabel={t('worker.title')}
        onRefetch={() => void refetch()}
        showCitizen
      />
    </div>
  );
}
