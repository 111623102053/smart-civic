import { useTranslation } from 'react-i18next';
import { Languages } from 'lucide-react';
import { cn } from '@/lib/utils';

export function LanguageToggle({ className }: { className?: string }) {
  const { i18n } = useTranslation();
  const next = i18n.language === 'ta' ? 'en' : 'ta';
  const label = i18n.language === 'ta' ? 'English' : 'தமிழ்';

  return (
    <button
      type="button"
      onClick={() => void i18n.changeLanguage(next)}
      className={cn(
        'inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-white px-3 text-xs font-semibold text-foreground/75 transition hover:border-civic-300 hover:text-civic-800',
        className,
      )}
      aria-label={`Switch language to ${label}`}
      title={`Switch to ${label}`}
    >
      <Languages className="h-3.5 w-3.5" />
      {label}
    </button>
  );
}
