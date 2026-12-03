import { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, CheckCheck } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { notificationsApi } from '../lib/api';
import { useSocketEvent } from '../lib/socket';
import { cn } from '../lib/utils';
import { EmptyState, Spinner } from './ui/feedback';

export function NotificationBell({ className }: { className?: string }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['notifications'],
    queryFn: () => notificationsApi.list(20),
    refetchInterval: 60_000,
  });

  useSocketEvent('notification', () => {
    void queryClient.invalidateQueries({ queryKey: ['notifications'] });
  });

  useEffect(() => {
    if (!open) return;
    const onClick = (event: MouseEvent) => {
      if (!panelRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, [open]);

  const notifications = data?.data || [];
  const unread = data?.unread || 0;

  const markAll = async () => {
    await notificationsApi.markAll();
    void queryClient.invalidateQueries({ queryKey: ['notifications'] });
  };

  const markOne = async (id: string) => {
    await notificationsApi.markRead(id);
    void queryClient.invalidateQueries({ queryKey: ['notifications'] });
  };

  return (
    <div className={cn('relative', className)} ref={panelRef}>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="relative flex h-9 w-9 items-center justify-center rounded-full border border-border bg-white text-foreground/70 transition hover:border-civic-300 hover:text-civic-800"
        aria-label={t('common.notifications')}
      >
        <Bell className="h-4 w-4" />
        {unread > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-saffron-500 px-1 text-[9px] font-bold text-white">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>

      {open && (
          <div
            className="absolute right-0 z-50 mt-2 w-[min(92vw,22rem)] overflow-hidden rounded-2xl border border-border bg-white shadow-float animate-fade-up"
          >
            <div className="flex items-center justify-between border-b border-border/70 px-4 py-3">
              <p className="text-sm font-bold">{t('common.notifications')}</p>
              {unread > 0 && (
                <button
                  type="button"
                  onClick={markAll}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-civic-700 hover:underline"
                >
                  <CheckCheck className="h-3.5 w-3.5" /> {t('common.markAllRead')}
                </button>
              )}
            </div>
            <div className="max-h-[24rem] overflow-y-auto">
              {isLoading ? (
                <div className="flex justify-center p-6">
                  <Spinner />
                </div>
              ) : notifications.length === 0 ? (
                <EmptyState title={t('common.noNotifications')} className="m-3 border-0 py-8" />
              ) : (
                notifications.map((item) => {
                  const content = (
                    <div className={cn('flex gap-3 px-4 py-3 transition hover:bg-civic-50/60', !item.readAt && 'bg-saffron-50/40')}>
                      <span className={cn('mt-1 h-2 w-2 shrink-0 rounded-full', item.readAt ? 'bg-slate-300' : 'bg-saffron-500')} />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-foreground">{item.title}</p>
                        <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{item.body}</p>
                        <p className="mt-1 text-[10px] font-medium uppercase tracking-wide text-muted-foreground/70">
                          {formatDistanceToNow(new Date(item.createdAt), { addSuffix: true })}
                        </p>
                      </div>
                    </div>
                  );
                  return (
                    <div key={item.id} onClick={() => void markOne(item.id)} className="cursor-pointer border-b border-border/40 last:border-0">
                      {item.link ? <Link to={item.link}>{content}</Link> : content}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}
    </div>
  );
}
