import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Copy,
  LocateFixed,
  MapPin,
  Mic,
  Sparkles,
  Wand2,
} from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '../../components/PageHeader';
import { Button } from '../../components/ui/button';
import { Input, Label, Select, Textarea } from '../../components/ui/input';
import { ImageUploader } from '../../components/ImageUploader';
import { MapPicker } from '../../components/Map';
import { StatusBadge, PriorityBadge } from '../../components/Badges';
import { aiApi, apiErrorMessage, catalogApi, complaintsApi } from '../../lib/api';
import { currentPosition } from '../../lib/geo';
import { cn } from '../../lib/utils';
import type { Complaint } from '../../lib/types';

const schema = z.object({
  title: z.string().min(5, 'Add a short title of at least 5 characters').max(160),
  description: z.string().min(10, 'Describe the issue in at least 10 characters').max(4000),
  categoryId: z.string().optional(),
  priority: z.string().optional(),
  address: z.string().max(300).optional(),
  ward: z.string().max(80).optional(),
});

type FormValues = z.infer<typeof schema>;

interface Analysis {
  category: string;
  categoryConfidence: number;
  priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  priorityConfidence: number;
  resolutionHours: number;
  keywords?: string[];
  model?: string;
}

export default function NewComplaintPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const [images, setImages] = useState<string[]>([]);
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [listening, setListening] = useState(false);
  const [created, setCreated] = useState<(Complaint & { duplicateWarning?: { message?: string; matches?: unknown[] } }) | null>(null);
  const recognitionRef = useRef<any>(null);

  const { data: categories = [] } = useQuery({ queryKey: ['categories'], queryFn: () => catalogApi.categories() });

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { title: '', description: '', categoryId: '', priority: '', address: '', ward: '' },
  });

  const title = form.watch('title');
  const description = form.watch('description');
  const categoryId = form.watch('categoryId');
  const address = form.watch('address');

  const { data: similar = [] } = useQuery({
    queryKey: ['nearby-new', coords?.lat, coords?.lng],
    queryFn: () => complaintsApi.nearby(coords!.lat, coords!.lng, 0.75, 4),
    enabled: !!coords,
  });

  useEffect(() => {
    if (!title || title.length < 5 || !description || description.length < 15) {
      setAnalysis(null);
      return;
    }
    const timeout = setTimeout(async () => {
      setAnalyzing(true);
      try {
        const result = await aiApi.analyze({ title, description, language: i18n.language === 'ta' ? 'ta' : 'en' });
        setAnalysis(result as Analysis);
      } catch {
        // The backend has its own offline fallback; ignore transient AI errors.
      } finally {
        setAnalyzing(false);
      }
    }, 900);
    return () => clearTimeout(timeout);
  }, [title, description, i18n.language]);

  const suggestedCategory = useMemo(
    () => categories.find((category) => category.code === analysis?.category),
    [categories, analysis],
  );

  const mutation = useMutation({
    mutationFn: (values: FormValues) =>
      complaintsApi.create({
        title: values.title,
        description: values.description,
        categoryId: values.categoryId || undefined,
        priority: values.priority || undefined,
        address: values.address || undefined,
        ward: values.ward || undefined,
        latitude: coords?.lat,
        longitude: coords?.lng,
        imageUrls: images,
        language: i18n.language === 'ta' ? 'ta' : 'en',
      }),
    onSuccess: (data) => {
      setCreated(data as Complaint & { duplicateWarning?: { message?: string } });
      toast.success(t('complaints.submitSuccess'));
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    onError: (error) => toast.error(apiErrorMessage(error, t('common.somethingWrong'))),
  });

  const useMyLocation = async () => {
    setLocating(true);
    try {
      const position = await currentPosition();
      setCoords({ lat: position.lat, lng: position.lng });
      toast.success('Location captured.');
    } catch {
      toast.error(t('complaints.locationUnavailable'));
    } finally {
      setLocating(false);
    }
  };

  const startVoice = () => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      toast.error(t('complaints.voiceUnsupported'));
      return;
    }
    const recognition = new SpeechRecognition();
    recognition.lang = i18n.language === 'ta' ? 'ta-IN' : 'en-IN';
    recognition.interimResults = true;
    recognition.continuous = false;
    const base = form.getValues('description');
    recognition.onresult = (event: any) => {
      let transcript = '';
      for (let i = 0; i < event.results.length; i += 1) transcript += event.results[i][0].transcript;
      form.setValue('description', `${base}${base ? ' ' : ''}${transcript}`.slice(0, 4000), { shouldValidate: true });
    };
    recognition.onend = () => setListening(false);
    recognition.onerror = () => setListening(false);
    recognitionRef.current = recognition;
    setListening(true);
    recognition.start();
  };

  const copyTracking = async () => {
    if (!created) return;
    await navigator.clipboard.writeText(created.trackingId);
    toast.success(t('common.copied'));
  };

  if (created) {
    return (
      <div className="mx-auto max-w-2xl">
        <div className="surface overflow-hidden">
          <div className="bg-gradient-to-br from-civic-700 to-civic-900 px-6 py-8 text-center text-white">
            <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-white/15">
              <CheckCircle2 className="h-7 w-7" />
            </span>
            <h1 className="mt-3 font-display text-xl font-extrabold">{t('complaints.submitSuccess')}</h1>
            <p className="mt-1 text-sm text-white/70">
              {t('complaints.trackingNotice', { id: created.trackingId })}
            </p>
          </div>
          <div className="p-6">
            <div className="flex items-center justify-between gap-3 rounded-xl border border-dashed border-civic-300 bg-civic-50 px-4 py-3">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-civic-700">{t('common.trackingId')}</p>
                <p className="font-mono text-lg font-bold tracking-wide text-civic-900">{created.trackingId}</p>
              </div>
              <Button variant="outline" size="sm" onClick={() => void copyTracking()}>
                <Copy className="h-3.5 w-3.5" /> {t('common.copy')}
              </Button>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2">
              <StatusBadge status={created.status} />
              <PriorityBadge priority={created.priority} />
              {created.category && <span className="chip bg-muted text-muted-foreground">{created.category.name}</span>}
            </div>

            {created.duplicateWarning && (
              <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-800">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <div>
                  <p className="font-semibold">{t('complaints.duplicateWarning')}</p>
                  <p className="mt-0.5">{t('complaints.duplicateBody')}</p>
                </div>
              </div>
            )}

            <div className="mt-5 flex flex-col gap-2 sm:flex-row">
              <Link
                to={`/citizen/complaints/${created.id}`}
                className="inline-flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-civic-700 px-4 text-sm font-semibold text-white hover:bg-civic-800"
              >
                {t('common.details')} <ArrowRight className="h-4 w-4" />
              </Link>
              <button
                type="button"
                onClick={() => {
                  setCreated(null);
                  form.reset();
                  setImages([]);
                  setCoords(null);
                  setAnalysis(null);
                }}
                className="inline-flex h-11 flex-1 items-center justify-center rounded-xl border border-border bg-white px-4 text-sm font-semibold text-foreground/75 hover:border-civic-300"
              >
                {t('complaints.reportNew')}
              </button>
            </div>
            <button
              type="button"
              onClick={() => navigate('/citizen/dashboard')}
              className="mt-3 w-full text-center text-xs font-semibold text-civic-700 hover:underline"
            >
              {t('errors.goDashboard')}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title={t('complaints.newTitle')}
        subtitle={t('complaints.newSubtitle')}
        eyebrow={
          <span className="inline-flex items-center gap-1.5 rounded-full bg-saffron-50 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-saffron-700">
            <Sparkles className="h-3.5 w-3.5" /> {t('common.poweredBy')}
          </span>
        }
      />

      <form
        onSubmit={form.handleSubmit((values) => mutation.mutate(values))}
        className="mt-5 grid gap-4 lg:grid-cols-[1.35fr_1fr]"
      >
        <div className="space-y-4">
          <div className="surface p-5">
            <div>
              <Label htmlFor="title">{t('complaints.titleLabel')}</Label>
              <Input id="title" placeholder={t('complaints.titlePlaceholder')} {...form.register('title')} />
              {form.formState.errors.title && <p className="mt-1 text-xs text-rose-600">{form.formState.errors.title.message}</p>}
            </div>

            <div className="mt-3.5">
              <div className="mb-1.5 flex items-center justify-between">
                <Label htmlFor="description" className="mb-0">
                  {t('complaints.descriptionLabel')}
                </Label>
                <button
                  type="button"
                  onClick={startVoice}
                  className={cn(
                    'inline-flex items-center gap-1 rounded-full border border-border px-2.5 py-1 text-[11px] font-semibold text-muted-foreground transition hover:text-civic-700',
                    listening && 'animate-pulse border-rose-300 bg-rose-50 text-rose-600',
                  )}
                >
                  <Mic className="h-3 w-3" /> {listening ? t('complaints.voiceListening') : t('complaints.voiceNote')}
                </button>
              </div>
              <Textarea
                id="description"
                rows={5}
                placeholder={t('complaints.descriptionPlaceholder')}
                {...form.register('description')}
              />
              {form.formState.errors.description && (
                <p className="mt-1 text-xs text-rose-600">{form.formState.errors.description.message}</p>
              )}
              <p className="mt-1 text-[11px] text-muted-foreground">{t('complaints.voiceHint')}</p>
            </div>

            <div className="mt-3.5 grid gap-3.5 sm:grid-cols-2">
              <div>
                <Label htmlFor="categoryId">{t('complaints.selectCategory')}</Label>
                <Select id="categoryId" {...form.register('categoryId')}>
                  <option value="">{t('complaints.suggestedCategory')} — AI</option>
                  {categories.map((category) => (
                    <option key={category.id} value={category.id}>
                      {i18n.language === 'ta' ? category.nameTa : category.name}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <Label htmlFor="priority">{t('common.priority')}</Label>
                <Select id="priority" {...form.register('priority')}>
                  <option value="">{t('complaints.suggestedPriority')} — AI</option>
                  {(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'] as const).map((value) => (
                    <option key={value} value={value}>
                      {t(`priority.${value}`)}
                    </option>
                  ))}
                </Select>
              </div>
            </div>
          </div>

          <div className="surface p-5">
            <h2 className="text-sm font-bold">{t('complaints.location')}</h2>
            <p className="mt-0.5 text-xs text-muted-foreground">{t('complaints.locationHint')}</p>

            <div className="mt-3 flex flex-wrap gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => void useMyLocation()} loading={locating}>
                <LocateFixed className="h-3.5 w-3.5" /> {locating ? t('complaints.locating') : t('complaints.useLocation')}
              </Button>
              {coords && (
                <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-700">
                  <MapPin className="h-3.5 w-3.5" /> {coords.lat}, {coords.lng}
                </span>
              )}
            </div>

            <div className="mt-3">
              <MapPicker value={coords} onChange={(lat, lng) => setCoords({ lat, lng })} height={240} />
              <p className="mt-1.5 text-[11px] text-muted-foreground">{t('complaints.mapPick')}</p>
            </div>

            <div className="mt-3.5 grid gap-3.5 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <Label htmlFor="address">{t('common.address')}</Label>
                <Input id="address" placeholder={t('complaints.addressPlaceholder')} {...form.register('address')} />
              </div>
              <div>
                <Label htmlFor="ward">{t('common.ward')}</Label>
                <Input id="ward" placeholder={t('complaints.wardPlaceholder')} {...form.register('ward')} />
              </div>
            </div>
          </div>

          <div className="surface p-5">
            <ImageUploader value={images} onChange={setImages} />
          </div>
        </div>

        <div className="space-y-4">
          <div className="surface p-5">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-civic-50 text-civic-700">
                <Wand2 className="h-4 w-4" />
              </span>
              <div>
                <h2 className="text-sm font-bold">{t('complaints.aiInsights')}</h2>
                <p className="text-[11px] text-muted-foreground">{t('common.poweredBy')}</p>
              </div>
            </div>

            {!analysis && !analyzing && (
              <p className="mt-3 rounded-xl border border-dashed border-border p-3 text-xs leading-relaxed text-muted-foreground">
                {t('landing.feature1Desc')}
              </p>
            )}

            {analyzing && (
              <div className="mt-3 space-y-2">
                <div className="skeleton h-4 w-2/3" />
                <div className="skeleton h-4 w-1/2" />
                <div className="skeleton h-4 w-3/4" />
              </div>
            )}

            {analysis && !analyzing && (
              <div className="mt-3 space-y-3 animate-fade-up">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">{t('complaints.suggestedCategory')}</p>
                  <div className="mt-1 flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold">{suggestedCategory ? (i18n.language === 'ta' ? suggestedCategory.nameTa : suggestedCategory.name) : analysis.category}</p>
                    <span className="text-[10px] font-bold text-civic-700">{Math.round(analysis.categoryConfidence * 100)}%</span>
                  </div>
                  {suggestedCategory && !categoryId && (
                    <button
                      type="button"
                      onClick={() => form.setValue('categoryId', suggestedCategory.id)}
                      className="mt-1 text-[11px] font-semibold text-civic-700 hover:underline"
                    >
                      Use this category
                    </button>
                  )}
                </div>
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">{t('complaints.suggestedPriority')}</p>
                  <div className="mt-1 flex items-center justify-between">
                    <PriorityBadge priority={analysis.priority} />
                    <span className="text-[10px] font-bold text-civic-700">{Math.round(analysis.priorityConfidence * 100)}%</span>
                  </div>
                </div>
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">{t('complaints.predictedResolution')}</p>
                  <p className="mt-0.5 text-sm font-semibold">≈ {analysis.resolutionHours} {t('complaints.hours')}</p>
                </div>
                {analysis.keywords && analysis.keywords.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {analysis.keywords.slice(0, 6).map((keyword) => (
                      <span key={keyword} className="chip bg-muted py-0.5 text-[10px] text-muted-foreground">
                        {keyword}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {coords && similar.length > 0 && (
            <div className="surface p-5">
              <h2 className="flex items-center gap-1.5 text-sm font-bold">
                <AlertTriangle className="h-4 w-4 text-amber-500" /> {t('complaints.similarTitle')}
              </h2>
              <div className="mt-2.5 space-y-2">
                {similar.map((item: any) => (
                  <div key={item.id} className="rounded-xl border border-border/70 p-2.5">
                    <p className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">{item.trackingId}</p>
                    <p className="line-clamp-1 text-xs font-semibold">{item.title}</p>
                    <div className="mt-1 flex items-center gap-1.5">
                      <StatusBadge status={item.status} className="py-0 text-[9px]" />
                      <span className="text-[10px] text-muted-foreground">{item.distanceKm} km</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="surface p-5">
            <h2 className="text-sm font-bold">{t('complaints.submitComplaint')}</h2>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{t('common.poweredBy')}</p>
            {!address && !coords && (
              <p className="mt-2 rounded-lg bg-amber-50 px-2.5 py-2 text-[11px] text-amber-800">{t('complaints.locationHint')}</p>
            )}
            <Button type="submit" size="lg" className="mt-3 w-full" loading={mutation.isPending}>
              {mutation.isPending ? t('complaints.submitting') : t('complaints.submitComplaint')}
              {!mutation.isPending && <ArrowRight className="h-4 w-4" />}
            </Button>
          </div>
        </div>
      </form>
    </div>
  );
}
