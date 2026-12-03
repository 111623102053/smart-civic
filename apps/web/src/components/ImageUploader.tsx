import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Camera, ImagePlus, Loader2, Trash2 } from 'lucide-react';
import { uploadsApi, apiErrorMessage } from '../lib/api';
import { toast } from 'sonner';
import { cn, mediaUrl } from '../lib/utils';
import { Button } from './ui/button';
import { Modal } from './ui/modal';

export function ImageUploader({
  value,
  onChange,
  max = 6,
  label,
  hint,
  className,
}: {
  value: string[];
  onChange: (urls: string[]) => void;
  max?: number;
  label?: string;
  hint?: string;
  className?: string;
}) {
  const { t } = useTranslation();
  const [uploading, setUploading] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraLoading, setCameraLoading] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const stopStream = () => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
  };

  useEffect(() => {
    if (!cameraOpen) return;
    let cancelled = false;

    const start = async () => {
      setCameraLoading(true);
      setCameraReady(false);
      setCameraError(null);
      let timedOut = false;
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error('unsupported');
        const request = navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        });
        const stream = await Promise.race([
          request,
          new Promise<MediaStream>((_, reject) => {
            timer = setTimeout(() => {
              timedOut = true;
              reject(new Error('timeout'));
            }, 8000);
          }),
        ]);
        // If the request resolves after we gave up, release the camera promptly.
        void request
          .then((late) => {
            if (timedOut || cancelled) late.getTracks().forEach((track) => track.stop());
          })
          .catch(() => undefined);
        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => undefined);
        }
      } catch {
        if (!cancelled) setCameraError(t('complaints.cameraUnavailable'));
      } finally {
        if (timer) clearTimeout(timer);
        if (!cancelled) setCameraLoading(false);
      }
    };

    void start();
    return () => {
      cancelled = true;
      stopStream();
    };
  }, [cameraOpen, t]);

  const handleFiles = async (files: FileList | File[] | null) => {
    if (!files?.length) return;
    const remaining = max - value.length;
    if (remaining <= 0) {
      toast.error(`You can attach up to ${max} photos.`);
      return;
    }
    const selected = Array.from(files).slice(0, remaining);
    setUploading(true);
    try {
      const uploaded = await uploadsApi.upload(selected);
      onChange([...value, ...uploaded.map((file) => file.url)]);
      toast.success(`${uploaded.length} photo${uploaded.length > 1 ? 's' : ''} attached.`);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Could not upload the photo.'));
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
      if (cameraRef.current) cameraRef.current.value = '';
    }
  };

  const openCamera = () => {
    const canUseLiveCamera =
      typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && window.isSecureContext;
    if (canUseLiveCamera) {
      setCameraOpen(true);
    } else {
      // Older browsers / insecure origins: fall back to the native capture input.
      cameraRef.current?.click();
    }
  };

  const closeCamera = () => {
    stopStream();
    setCameraOpen(false);
    setCameraReady(false);
    setCameraError(null);
  };

  const capturePhoto = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext('2d')?.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const file = new File([blob], `camera-${Date.now()}.jpg`, { type: 'image/jpeg' });
        closeCamera();
        void handleFiles([file]);
      },
      'image/jpeg',
      0.9,
    );
  };

  return (
    <div className={className}>
      <div className="mb-1.5 flex items-center justify-between">
        <label className="field-label mb-0">{label || t('complaints.imageUpload')}</label>
        <span className="text-[11px] text-muted-foreground">
          {value.length}/{max}
        </span>
      </div>
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
        {value.map((url, index) => (
          <div key={`${url}-${index}`} className="group relative aspect-square overflow-hidden rounded-xl border border-border bg-muted">
            <img src={mediaUrl(url)} alt={`Attachment ${index + 1}`} className="h-full w-full object-cover" loading="lazy" />
            <button
              type="button"
              onClick={() => onChange(value.filter((_, i) => i !== index))}
              className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-slate-900/70 text-white opacity-90 transition hover:bg-rose-600"
              aria-label="Remove photo"
            >
              <Trash2 className="h-3 w-3" />
            </button>
          </div>
        ))}
        {value.length < max && (
          <>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={uploading}
              className={cn(
                'flex aspect-square flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-border bg-white text-muted-foreground transition hover:border-civic-400 hover:text-civic-700',
                uploading && 'opacity-60',
              )}
            >
              {uploading ? <Loader2 className="h-5 w-5 animate-spin" /> : <ImagePlus className="h-5 w-5" />}
              <span className="px-1 text-[10px] font-medium leading-tight text-center">
                {uploading ? t('complaints.uploading') : t('complaints.choosePhoto')}
              </span>
            </button>
            <button
              type="button"
              onClick={openCamera}
              disabled={uploading}
              className="flex aspect-square flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-border bg-white text-muted-foreground transition hover:border-civic-400 hover:text-civic-700 disabled:opacity-60"
            >
              <Camera className="h-5 w-5" />
              <span className="px-1 text-[10px] font-medium leading-tight text-center">{t('complaints.takePhoto')}</span>
            </button>
          </>
        )}
      </div>
      <p className="mt-1.5 text-[11px] text-muted-foreground">{hint || t('complaints.imageHint')}</p>
      <input
        ref={fileRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple
        className="hidden"
        onChange={(event) => void handleFiles(event.target.files)}
      />
      <input
        ref={cameraRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(event) => void handleFiles(event.target.files)}
      />

      <Modal
        open={cameraOpen}
        onClose={closeCamera}
        title={t('complaints.cameraTitle')}
        description={t('complaints.cameraHint')}
        footer={
          <>
            <Button type="button" variant="outline" onClick={closeCamera}>
              {t('common.close')}
            </Button>
            <Button type="button" onClick={capturePhoto} disabled={cameraLoading || !!cameraError || !cameraReady}>
              <Camera className="h-4 w-4" /> {t('complaints.cameraCapture')}
            </Button>
          </>
        }
      >
        {cameraError ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            <p>{cameraError}</p>
            <Button
              type="button"
              variant="outline"
              className="mt-3"
              onClick={() => {
                closeCamera();
                fileRef.current?.click();
              }}
            >
              <ImagePlus className="h-4 w-4" /> {t('complaints.choosePhoto')}
            </Button>
          </div>
        ) : (
          <div className="relative overflow-hidden rounded-xl bg-slate-900">
            <video
              ref={videoRef}
              playsInline
              muted
              className="aspect-[4/3] w-full object-cover"
              onLoadedMetadata={() => setCameraReady(true)}
            />
            {cameraLoading && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-900/70 text-xs font-medium text-white">
                <Loader2 className="h-5 w-5 animate-spin" />
                {t('complaints.cameraStarting')}
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
