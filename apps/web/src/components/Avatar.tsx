import { cn, initials, mediaUrl } from '@/lib/utils';

const palettes = [
  'bg-civic-100 text-civic-800',
  'bg-saffron-100 text-saffron-800',
  'bg-sky-100 text-sky-800',
  'bg-violet-100 text-violet-800',
  'bg-rose-100 text-rose-800',
  'bg-emerald-100 text-emerald-800',
];

export function Avatar({
  name,
  src,
  size = 'md',
  className,
}: {
  name?: string | null;
  src?: string | null;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}) {
  const sizes = {
    xs: 'h-7 w-7 text-[10px]',
    sm: 'h-8 w-8 text-xs',
    md: 'h-10 w-10 text-sm',
    lg: 'h-12 w-12 text-base',
    xl: 'h-16 w-16 text-xl',
  };
  const palette = palettes[(name?.charCodeAt(0) || 0) % palettes.length];

  if (src) {
    return <img src={mediaUrl(src)} alt={name || 'User avatar'} className={cn('rounded-full object-cover', sizes[size], className)} />;
  }
  return (
    <span
      className={cn('inline-flex shrink-0 items-center justify-center rounded-full font-bold uppercase', sizes[size], palette, className)}
      aria-hidden
    >
      {initials(name)}
    </span>
  );
}
