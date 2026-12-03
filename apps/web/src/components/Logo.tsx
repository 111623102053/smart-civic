import { ShieldCheck } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Link } from 'react-router-dom';

export function Logo({ className, compact = false, to = '/' }: { className?: string; compact?: boolean; to?: string }) {
  return (
    <Link to={to} className={cn('group inline-flex items-center gap-2.5', className)} aria-label="SMART CIVIC home">
      <span className="relative flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-civic-500 to-civic-800 text-white shadow-md shadow-civic-900/20 transition group-hover:shadow-lg">
        <ShieldCheck className="h-5 w-5" strokeWidth={2.2} />
        <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-saffron-400" />
      </span>
      {!compact && (
        <span className="leading-none">
          <span className="block font-display text-[17px] font-extrabold tracking-tight text-civic-900">
            SMART <span className="text-saffron-600">CIVIC</span>
          </span>
          <span className="mt-0.5 block text-[10px] font-semibold uppercase tracking-[0.18em] text-civic-700/70">
            Civic intelligence
          </span>
        </span>
      )}
    </Link>
  );
}
