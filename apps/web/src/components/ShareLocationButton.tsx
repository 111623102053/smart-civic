import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Crosshair, Loader2, MapPinCheck } from 'lucide-react';
import { toast } from 'sonner';
import { currentPosition } from '@/lib/geo';
import { apiErrorMessage, workerApi } from '@/lib/api';
import { cn } from '@/lib/utils';
import { Button } from './ui/button';

export function ShareLocationButton({
  className,
  variant = 'outline',
  size = 'default',
}: {
  className?: string;
  variant?: 'default' | 'outline' | 'secondary' | 'ghost' | 'saffron';
  size?: 'sm' | 'default' | 'lg';
}) {
  const { t } = useTranslation();
  const [loading, setLoading] = useState(false);
  const [sharedAt, setSharedAt] = useState<Date | null>(null);

  const share = async () => {
    setLoading(true);
    try {
      const position = await currentPosition();
      await workerApi.updateLocation({
        latitude: position.lat,
        longitude: position.lng,
        accuracy: position.accuracy,
      });
      setSharedAt(new Date());
      toast.success(t('worker.locationShared'));
    } catch (error) {
      toast.error(
        error instanceof Error && error.message.includes('not supported')
          ? t('complaints.locationUnavailable')
          : apiErrorMessage(error, t('worker.locationError')),
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <Button
      type="button"
      variant={sharedAt ? 'secondary' : variant}
      size={size}
      onClick={() => void share()}
      loading={loading}
      className={cn(sharedAt && 'text-emerald-700', className)}
    >
      {sharedAt ? (
        <>
          <MapPinCheck className="h-4 w-4" /> {sharedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
        </>
      ) : loading ? (
        <>
          <Loader2 className="h-4 w-4 animate-spin" /> {t('worker.sharingLocation')}
        </>
      ) : (
        <>
          <Crosshair className="h-4 w-4" /> {t('worker.shareLocation')}
        </>
      )}
    </Button>
  );
}
