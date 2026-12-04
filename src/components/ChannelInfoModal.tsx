import { AnimatePresence, motion } from 'motion/react';
import {
  BadgeCheck,
  Bell,
  BellOff,
  Calendar,
  Loader2,
  MessageSquare,
  Settings,
  Share2,
  User,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { resolveMediaUrl } from '../lib/supabase';
import type { Channel } from '../types';
import { Avatar } from './Avatar';
import { formatJoinedDate } from '../utils/formatters';
import { isSafeHttpUrl } from '../utils/validators';

interface ChannelInfoModalProps {
  channel: Channel | null;
  subscribing?: boolean;
  onClose: () => void;
  onOpenProfile: (userId: string) => void;
  onToggleSubscribe: (channel: Channel) => void;
  onEditChannel: (channel: Channel) => void;
  onShareChannel: (channel: Channel) => void;
  onOpenImage?: (url: string) => void;
}

export function formatSubscribersCount(count: number): string {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) return `${count} подписчик`;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
    return `${count} подписчика`;
  }
  return `${count} подписчиков`;
}

export function ChannelInfoModal({
  channel,
  subscribing = false,
  onClose,
  onOpenProfile,
  onToggleSubscribe,
  onEditChannel,
  onShareChannel,
  onOpenImage,
}: ChannelInfoModalProps) {
  const { user } = useAuth();
  const isOwner = Boolean(channel && user?.id === channel.owner_id);

  const resolvedCover = channel ? resolveMediaUrl(channel.cover_url) : null;
  const validCover = isSafeHttpUrl(resolvedCover) ? resolvedCover : null;

  return (
    <AnimatePresence>
      {channel && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/45 backdrop-blur-[2px]"
          />

          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.98 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 w-full sm:max-w-md bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-3xl border border-neutral-200 dark:border-slate-800 shadow-2xl overflow-hidden max-h-[88dvh] flex flex-col"
          >
            {/* Обложка */}
            <div className="relative h-32 bg-gradient-to-br from-[#FF5238]/25 via-[#FF7A2F]/20 to-amber-100/70 dark:from-blue-600/30 dark:via-indigo-600/20 dark:to-slate-800 shrink-0">
              {validCover && (
                <img
                  src={validCover}
                  alt={channel.title}
                  referrerPolicy="no-referrer"
                  onClick={() => onOpenImage?.(validCover)}
                  className="w-full h-full object-cover cursor-zoom-in"
                />
              )}
              <button
                type="button"
                onClick={onClose}
                aria-label="Закрыть информацию о канале"
                className="absolute top-3 right-3 w-9 h-9 rounded-full bg-black/45 hover:bg-black/65 text-white flex items-center justify-center backdrop-blur-sm transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-5 pb-6 overflow-y-auto thin-scrollbar">
              <div className="-mt-10 flex items-end justify-between gap-3">
                <Avatar
                  src={channel.avatar_url}
                  name={channel.title}
                  username={channel.handle}
                  size="xl"
                  className="ring-4 ring-white dark:ring-slate-900 bg-white dark:bg-slate-900"
                />

                <div className="flex items-center gap-2 pb-1">
                  <button
                    type="button"
                    onClick={() => onShareChannel(channel)}
                    title="Скопировать ссылку на канал"
                    aria-label="Поделиться каналом"
                    className="h-10 w-10 rounded-xl bg-neutral-100 hover:bg-neutral-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-neutral-700 dark:text-slate-200 flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <Share2 className="w-4 h-4" />
                  </button>

                  {isOwner ? (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onEditChannel(channel);
                      }}
                      className="h-10 px-4 rounded-xl bg-[#FF5238] hover:bg-[#EB3B22] dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Settings className="w-3.5 h-3.5" />
                      <span>Настройки</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={subscribing}
                      onClick={() => onToggleSubscribe(channel)}
                      className={`h-10 px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60 ${
                        channel.is_subscribed
                          ? 'bg-neutral-100 hover:bg-neutral-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-[#141416] dark:text-slate-200'
                          : 'bg-[#FF5238] hover:bg-[#EB3B22] dark:bg-blue-600 dark:hover:bg-blue-500 text-white'
                      }`}
                    >
                      {subscribing ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : channel.is_subscribed ? (
                        <BellOff className="w-3.5 h-3.5" />
                      ) : (
                        <Bell className="w-3.5 h-3.5" />
                      )}
                      <span>{channel.is_subscribed ? 'Отписаться' : 'Подписаться'}</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="mt-3.5">
                <h2 className="text-xl font-extrabold text-[#141416] dark:text-slate-100 break-words flex items-center gap-1.5 flex-wrap">
                  <span>{channel.title}</span>
                  {channel.is_verified && (
                    <BadgeCheck
                      className="w-5 h-5 text-sky-500 dark:text-blue-400 shrink-0"
                      aria-label="Верифицированный канал"
                    />
                  )}
                </h2>
                <p className="mt-1 text-xs text-neutral-500 dark:text-slate-400 tabular-nums">
                  <span className="font-mono">@{channel.handle}</span>
                  <span className="mx-1.5" aria-hidden="true">
                    ·
                  </span>
                  <span>{formatSubscribersCount(channel.subscribers_count)}</span>
                </p>
              </div>

              {channel.description && (
                <div className="mt-4 p-3.5 rounded-2xl bg-[#F6F6F8] dark:bg-slate-800/70">
                  <p className="text-xs font-semibold text-neutral-400 dark:text-slate-500 uppercase tracking-wide mb-1">
                    О канале
                  </p>
                  <p className="text-sm text-[#141416] dark:text-slate-200 whitespace-pre-wrap break-words leading-relaxed">
                    {channel.description}
                  </p>
                </div>
              )}

              <div className="mt-4 divide-y divide-neutral-100 dark:divide-slate-800 border-t border-neutral-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenProfile(channel.owner.id);
                  }}
                  className="w-full py-3 flex items-center justify-between gap-3 text-left hover:bg-neutral-50 dark:hover:bg-slate-800/50 rounded-xl px-2 -mx-2 transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-2.5 text-xs text-neutral-500 dark:text-slate-400">
                    <User className="w-4 h-4" />
                    <span>Автор канала</span>
                  </span>
                  <span className="text-xs font-semibold text-[#FF5238] dark:text-blue-400 truncate max-w-[190px]">
                    {channel.owner.full_name}
                  </span>
                </button>

                <div className="py-3 flex items-center justify-between gap-3 text-xs">
                  <span className="flex items-center gap-2.5 text-neutral-500 dark:text-slate-400">
                    <MessageSquare className="w-4 h-4" />
                    <span>Комментарии</span>
                  </span>
                  <span className="font-semibold text-[#141416] dark:text-slate-200">
                    {channel.allow_comments ? 'Включены' : 'Отключены'}
                  </span>
                </div>

                <div className="py-3 flex items-center justify-between gap-3 text-xs">
                  <span className="flex items-center gap-2.5 text-neutral-500 dark:text-slate-400">
                    <Calendar className="w-4 h-4" />
                    <span>Создан</span>
                  </span>
                  <span className="font-medium text-neutral-700 dark:text-slate-300">
                    {formatJoinedDate(channel.created_at)}
                  </span>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
