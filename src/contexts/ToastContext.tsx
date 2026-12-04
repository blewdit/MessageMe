import React, { createContext, useCallback, useContext, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  CheckCircle2,
  Heart,
  Info,
  MessageCircle,
  MessageSquare,
  Repeat2,
  Sparkles,
  UserPlus,
  X,
} from 'lucide-react';
import type { LiveVisualNotification } from '../types';
import { Avatar } from '../components/Avatar';

type ToastVariant = 'success' | 'error' | 'info';

interface ToastItem {
  id: string;
  message: string;
  variant: ToastVariant;
}

interface LiveBannerItem extends LiveVisualNotification {
  onClick?: () => void;
}

interface ToastContextValue {
  showToast: (message: string, variant?: ToastVariant) => void;
  showLiveNotification: (notif: LiveVisualNotification, onClick?: () => void) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [liveBanners, setLiveBanners] = useState<LiveBannerItem[]>([]);

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const dismissBanner = useCallback((id: string) => {
    setLiveBanners((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const showToast = useCallback(
    (message: string, variant: ToastVariant = 'info') => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { id, message, variant }]);
      window.setTimeout(() => {
        dismiss(id);
      }, 4200);
    },
    [dismiss]
  );

  const showLiveNotification = useCallback(
    (notif: LiveVisualNotification, onClick?: () => void) => {
      setLiveBanners((prev) => {
        if (prev.some((b) => b.id === notif.id)) return prev;
        return [...prev.slice(-2), { ...notif, onClick }];
      });
      window.setTimeout(() => {
        dismissBanner(notif.id);
      }, 5200);
    },
    [dismissBanner]
  );

  return (
    <ToastContext.Provider value={{ showToast, showLiveNotification }}>
      {children}

      {/* Живые визуальные push-уведомления (в стиле Telegram, сверху справа) */}
      <div
        aria-live="polite"
        className="fixed top-14 md:top-5 right-3 left-3 md:left-auto md:w-[376px] z-[70] flex flex-col gap-2.5 pointer-events-none"
      >
        <AnimatePresence initial={false}>
          {liveBanners.map((banner) => {
            const BadgeIcon =
              banner.type === 'like'
                ? Heart
                : banner.type === 'comment'
                  ? MessageSquare
                  : banner.type === 'repost'
                    ? Repeat2
                    : banner.type === 'follow'
                      ? UserPlus
                      : banner.type === 'store'
                        ? Sparkles
                        : MessageCircle;

            const typeLabel =
              banner.type === 'like'
                ? 'Оценка публикации'
                : banner.type === 'comment'
                  ? 'Новый комментарий'
                  : banner.type === 'repost'
                    ? 'Репост публикации'
                    : banner.type === 'follow'
                      ? 'Новый подписчик'
                      : banner.type === 'store'
                        ? 'Покупка и бонусы'
                        : 'Новое сообщение';

            const badgeColor =
              banner.type === 'like'
                ? 'bg-rose-500 text-white'
                : banner.type === 'repost'
                  ? 'bg-emerald-500 text-white'
                  : banner.type === 'follow'
                    ? 'bg-violet-500 text-white'
                    : banner.type === 'store'
                      ? 'bg-amber-500 text-white'
                      : 'bg-[#FF5238] dark:bg-blue-600 text-white';

            const progressColor =
              banner.type === 'like'
                ? 'bg-rose-500'
                : banner.type === 'repost'
                  ? 'bg-emerald-500'
                  : banner.type === 'follow'
                    ? 'bg-violet-500'
                    : banner.type === 'store'
                      ? 'bg-amber-500'
                      : 'bg-[#FF5238] dark:bg-blue-500';

            return (
              <motion.div
                key={banner.id}
                layout
                initial={{ opacity: 0, y: -28, scale: 0.92 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -18, scale: 0.94 }}
                transition={{ type: 'spring', stiffness: 440, damping: 30 }}
                className="pointer-events-auto relative overflow-hidden rounded-2xl border border-neutral-200/90 dark:border-slate-700/80 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl shadow-2xl shadow-black/15 dark:shadow-black/60 p-3.5 pb-4 flex items-center gap-3"
              >
                <button
                  type="button"
                  onClick={() => {
                    dismissBanner(banner.id);
                    banner.onClick?.();
                  }}
                  className="flex items-center gap-3 flex-1 min-w-0 text-left cursor-pointer"
                >
                  <div className="relative shrink-0">
                    <Avatar
                      src={banner.actorAvatar}
                      name={banner.actorName}
                      username={banner.actorUsername}
                      size="md"
                    />
                    <span
                      className={`absolute -bottom-1 -right-1 w-5 h-5 rounded-full border-2 border-white dark:border-slate-900 flex items-center justify-center shadow-xs ${badgeColor}`}
                    >
                      <BadgeIcon className="w-2.5 h-2.5" />
                    </span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-semibold uppercase tracking-wide text-[#FF5238] dark:text-blue-400">
                        {typeLabel}
                      </span>
                      <span className="text-[10px] text-neutral-400 dark:text-slate-500 shrink-0">
                        сейчас
                      </span>
                    </div>
                    <p className="text-xs font-bold text-[#141416] dark:text-slate-100 truncate mt-0.5">
                      {banner.title}
                    </p>
                    <p className="text-xs text-neutral-600 dark:text-slate-300 line-clamp-2 leading-snug mt-0.5">
                      {banner.body}
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => dismissBanner(banner.id)}
                  aria-label="Скрыть уведомление"
                  className="w-7 h-7 rounded-lg text-neutral-400 hover:text-neutral-700 dark:hover:text-slate-200 hover:bg-neutral-100 dark:hover:bg-slate-800 flex items-center justify-center shrink-0 cursor-pointer self-start"
                >
                  <X className="w-3.5 h-3.5" />
                </button>

                <motion.div
                  initial={{ scaleX: 1 }}
                  animate={{ scaleX: 0 }}
                  transition={{ duration: 5.1, ease: 'linear' }}
                  style={{ transformOrigin: 'left' }}
                  className={`absolute bottom-0 left-0 right-0 h-[2.5px] opacity-80 ${progressColor}`}
                />
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>

      {/* Системные уведомления */}
      <div
        aria-live="polite"
        className="fixed bottom-20 md:bottom-6 right-4 left-4 md:left-auto md:w-96 z-50 flex flex-col gap-2 pointer-events-none"
      >
        <AnimatePresence initial={false}>
          {toasts.map((toast) => {
            const Icon =
              toast.variant === 'success'
                ? CheckCircle2
                : toast.variant === 'error'
                  ? AlertCircle
                  : Info;

            const toneClass =
              toast.variant === 'success'
                ? 'border-emerald-200 dark:border-emerald-800/70 bg-white dark:bg-slate-900 text-[#141416] dark:text-slate-100'
                : toast.variant === 'error'
                  ? 'border-red-200 dark:border-red-800/70 bg-white dark:bg-slate-900 text-[#141416] dark:text-slate-100'
                  : 'border-neutral-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[#141416] dark:text-slate-100';

            const iconClass =
              toast.variant === 'success'
                ? 'text-emerald-600 dark:text-emerald-400'
                : toast.variant === 'error'
                  ? 'text-red-600 dark:text-red-400'
                  : 'text-[#FF5238] dark:text-blue-400';

            return (
              <motion.div
                key={toast.id}
                layout
                initial={{ opacity: 0, y: 14, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 10, scale: 0.96 }}
                transition={{ type: 'spring', stiffness: 450, damping: 32 }}
                className={`pointer-events-auto flex items-start gap-3 rounded-xl border px-4 py-3 shadow-lg shadow-black/5 dark:shadow-black/40 ${toneClass}`}
              >
                <Icon className={`w-5 h-5 shrink-0 mt-0.5 ${iconClass}`} aria-hidden="true" />
                <p className="text-sm font-medium leading-snug flex-1">{toast.message}</p>
                <button
                  type="button"
                  onClick={() => dismiss(toast.id)}
                  aria-label="Закрыть уведомление"
                  className="text-neutral-400 hover:text-neutral-700 dark:hover:text-slate-200 transition-colors p-0.5 rounded-md cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast должен использоваться внутри ToastProvider');
  return ctx;
}
