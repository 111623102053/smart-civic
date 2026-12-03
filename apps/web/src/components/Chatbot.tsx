import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Bot, Mic, Send, Sparkles, X } from 'lucide-react';
import { aiApi } from '../lib/api';
import { cn } from '../lib/utils';

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

export function Chatbot() {
  const { t, i18n } = useTranslation();
  const [open, setOpen] = useState(false);
  const [sessionId, setSessionId] = useState<string | undefined>();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<any>(null);

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [messages, open, sending]);

  useEffect(() => {
    const openChat = () => setOpen(true);
    window.addEventListener('smartcivic:open-chat', openChat);
    return () => window.removeEventListener('smartcivic:open-chat', openChat);
  }, []);

  const send = async (text: string) => {
    const message = text.trim();
    if (!message || sending) return;
    setInput('');
    setError(null);
    setMessages((prev) => [...prev, { role: 'user', content: message }]);
    setSending(true);
    try {
      const data = await aiApi.chat({ message, language: i18n.language === 'ta' ? 'ta' : 'en', sessionId });
      setSessionId(data.sessionId);
      setMessages((prev) => [...prev, { role: 'assistant', content: data.reply }]);
    } catch {
      setError(t('chat.error'));
    } finally {
      setSending(false);
    }
  };

  const startVoice = () => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setError(t('complaints.voiceUnsupported'));
      return;
    }
    const recognition = new SpeechRecognition();
    recognition.lang = i18n.language === 'ta' ? 'ta-IN' : 'en-IN';
    recognition.interimResults = false;
    recognition.onresult = (event: any) => {
      const transcript = event.results?.[0]?.[0]?.transcript;
      if (transcript) setInput(transcript);
    };
    recognition.onend = () => setListening(false);
    recognition.onerror = () => setListening(false);
    recognitionRef.current = recognition;
    setListening(true);
    recognition.start();
  };

  const visibleMessages: ChatMessage[] = messages.length
    ? messages
    : [{ role: 'assistant', content: t('chat.welcome') }];

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="fixed bottom-[max(1.25rem,env(safe-area-inset-bottom))] right-4 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-civic-700 text-white shadow-float transition hover:bg-civic-800 sm:right-6"
        aria-label={open ? t('chat.close') : t('chat.open')}
      >
        {open ? <X className="h-6 w-6" /> : <Bot className="h-6 w-6" />}
        {!open && (
          <span className="absolute -right-0.5 -top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-saffron-400 text-[9px] font-bold text-civic-950">
            AI
          </span>
        )}
      </button>

      {open && (
        <div className="fixed bottom-24 right-4 z-40 flex h-[min(30rem,70vh)] w-[min(92vw,23rem)] flex-col overflow-hidden rounded-2xl border border-border bg-white shadow-float sm:right-6 animate-fade-up">
          <div className="flex items-center gap-2.5 border-b border-border/70 bg-gradient-to-r from-civic-800 to-civic-600 px-4 py-3 text-white">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/15">
              <Sparkles className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-bold leading-tight">{t('chat.title')}</p>
              <p className="truncate text-[11px] text-white/70">{t('chat.subtitle')}</p>
            </div>
          </div>

          <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto bg-civic-50/40 p-3">
            {visibleMessages.map((message, index) => (
              <div key={index} className={cn('flex', message.role === 'user' ? 'justify-end' : 'justify-start')}>
                <div
                  className={cn(
                    'max-w-[85%] whitespace-pre-wrap rounded-2xl px-3 py-2 text-[13px] leading-relaxed shadow-sm',
                    message.role === 'user'
                      ? 'rounded-br-md bg-civic-700 text-white'
                      : 'rounded-bl-md border border-border/60 bg-white text-foreground',
                  )}
                >
                  {message.content}
                </div>
              </div>
            ))}
            {sending && (
              <div className="flex justify-start">
                <div className="rounded-2xl rounded-bl-md border border-border/60 bg-white px-3 py-2 text-[13px] text-muted-foreground">
                  {t('chat.thinking')}
                </div>
              </div>
            )}
            {error && <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">{error}</p>}
          </div>

          <form
            onSubmit={(event) => {
              event.preventDefault();
              void send(input);
            }}
            className="flex items-end gap-2 border-t border-border/70 bg-white p-2.5"
          >
            <button
              type="button"
              onClick={startVoice}
              className={cn(
                'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-border text-muted-foreground transition hover:text-civic-700',
                listening && 'animate-pulse border-rose-300 bg-rose-50 text-rose-600',
              )}
              aria-label={t('chat.voice')}
            >
              <Mic className="h-4 w-4" />
            </button>
            <input
              value={input}
              onChange={(event) => setInput(event.target.value)}
              placeholder={t('chat.placeholder')}
              className="h-9 min-w-0 flex-1 rounded-xl border border-input bg-white px-3 text-sm outline-none focus:border-civic-500 focus:ring-2 focus:ring-civic-500/15"
            />
            <button
              type="submit"
              disabled={!input.trim() || sending}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-civic-700 text-white transition hover:bg-civic-800 disabled:opacity-50"
              aria-label={t('chat.send')}
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </div>
      )}
    </>
  );
}
