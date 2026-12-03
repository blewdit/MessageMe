import { useCallback, useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  Bell,
  CheckCheck,
  Heart,
  Loader2,
  MessageCircle,
  MessageSquare,
  Repeat2,
  UserPlus,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import {
  fetchNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '../services/notificationsService';
import type { AppNotification } from '../types';
import { Avatar } from '../components/Avatar';
import { formatRelativeTime } from '../utils/formatters';
import { translateError } from '../utils/errors';

interface NotificationsPageProps {
  onUnreadCountChange: (count: number) => void;
  onOpenProfile: (userId: string) => void;
  onOpenPostById: (postId: string) => void;
  onOpenConversation: (conversationId: string) => void;
}

export function NotificationsPage({
  onUnreadCountChange,
  onOpenProfile,
  onOpenPostById,
  onOpenConversation,
}: NotificationsPageProps) {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [items, setItems] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [markingAll, setMarkingAll] = useState(false);

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const list = await fetchNotifications(user.id);
      setItems(list);
      onUnreadCountChange(list.filter((n) => !n.is_read).length);
    } catch (err) {
      showToast(translateError(err), 'error');
    } finally {
      setLoading(false);
    }
  }, [user, onUnreadCountChange, showToast]);

  useEffect(() => {
    load();
  }, [load]);

  const handleMarkAll = async () => {
    if (!user || markingAll) return;
    setMarkingAll(true);
    try {
      await markAllNotificationsRead(user.id);
      setItems((prev) => prev.map((n) => ({ ...n, is_read: true })));
      onUnreadCountChange(0);
      showToast('Все уведомления отмечены прочитанными', 'success');
    } catch (err) {
      showToast(translateError(err), 'error');
    } finally {
      setMarkingAll(false);
    }
  };

  const handleNotificationClick = async (item: AppNotification) => {
    if (!user) return;
    if (!item.is_read) {
      setItems((prev) => {
        const next = prev.map((n) => (n.id === item.id ? { ...n, is_read: true } : n));
        onUnreadCountChange(next.filter((n) => !n.is_read).length);
        return next;
      });
      markNotificationRead(item.id, user.id).catch(() => {});
    }

    if (item.type === 'follow') {
      onOpenProfile(item.actor_id);
    } else if (
      (item.type === 'like' || item.type === 'comment' || item.type === 'repost') &&
      item.post_id
    ) {
      onOpenPostById(item.post_id);
    } else if (item.type === 'message' && item.conversation_id) {
      onOpenConversation(item.conversation_id);
    }
  };

  const unreadCount = items.filter((n) => !n.is_read).length;

  return (
    <div className="max-w-2xl mx-auto px-3.5 sm:px-6 py-4 sm:py-7 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-[#141416] dark:text-slate-100">
            Уведомления
          </h1>
          <p className="text-sm text-neutral-500 dark:text-slate-400 mt-0.5">
            {unreadCount > 0
              ? `Непрочитанных событий: ${unreadCount}`
              : 'Все события прочитаны'}
          </p>
        </div>

        {unreadCount > 0 && (
          <button
            type="button"
            onClick={handleMarkAll}
            disabled={markingAll}
            className="h-10 px-3.5 rounded-xl bg-white dark:bg-slate-900 border border-neutral-200 dark:border-slate-800 hover:bg-neutral-50 dark:hover:bg-slate-800 text-xs font-semibold text-[#141416] dark:text-slate-100 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            {markingAll ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <CheckCheck className="w-4 h-4 text-[#FF5238] dark:text-blue-400" />
            )}
            <span>Прочитать все</span>
          </button>
        )}
      </div>

      {loading ? (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-neutral-200/80 dark:border-slate-800 p-8 flex items-center justify-center gap-2 text-sm text-neutral-400 dark:text-slate-500">
          <Loader2 className="w-4 h-4 animate-spin text-[#FF5238] dark:text-blue-400" />
          <span>Загрузка уведомлений...</span>
        </div>
      ) : items.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-neutral-200/80 dark:border-slate-800 p-12 text-center">
          <div className="w-12 h-12 rounded-2xl bg-[#FFF2EF] dark:bg-blue-500/15 text-[#FF5238] dark:text-blue-400 flex items-center justify-center mx-auto mb-3">
            <Bell className="w-6 h-6" />
          </div>
          <h2 className="text-base font-bold text-[#141416] dark:text-slate-100">
            Уведомлений пока нет
          </h2>
          <p className="mt-1 text-sm text-neutral-500 dark:text-slate-400">
            Здесь появятся новые подписчики, лайки, репосты, комментарии и личные сообщения.
          </p>
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-neutral-200/80 dark:border-slate-800 divide-y divide-neutral-100 dark:divide-slate-800 overflow-hidden">
          {items.map((item, idx) => {
            const Icon =
              item.type === 'follow'
                ? UserPlus
                : item.type === 'like'
                  ? Heart
                  : item.type === 'comment'
                    ? MessageSquare
                    : item.type === 'repost'
                      ? Repeat2
                      : MessageCircle;

            const actionLabel =
              item.type === 'follow'
                ? 'подписался(-ась) на вас'
                : item.type === 'like'
                  ? 'оценил(а) вашу публикацию'
                  : item.type === 'comment'
                    ? 'прокомментировал(а) вашу публикацию'
                    : item.type === 'repost'
                      ? 'поделился(-ась) вашей публикацией'
                      : 'отправил(а) вам личное сообщение';

            const badgeColors =
              item.type === 'follow'
                ? 'bg-emerald-50 dark:bg-emerald-950/80 text-emerald-600 dark:text-emerald-400 border-emerald-200/80 dark:border-emerald-700/60'
                : item.type === 'like'
                  ? 'bg-rose-50 dark:bg-rose-950/80 text-[#FF5238] dark:text-rose-400 border-rose-200/80 dark:border-rose-700/60'
                  : item.type === 'comment'
                    ? 'bg-amber-50 dark:bg-amber-950/80 text-amber-600 dark:text-amber-400 border-amber-200/80 dark:border-amber-700/60'
                    : item.type === 'repost'
                      ? 'bg-violet-50 dark:bg-violet-950/80 text-violet-600 dark:text-violet-400 border-violet-200/80 dark:border-violet-700/60'
                      : 'bg-blue-50 dark:bg-blue-950/80 text-blue-600 dark:text-blue-400 border-blue-200/80 dark:border-blue-700/60';

            return (
              <motion.button
                key={item.id}
                initial={{ opacity: 0, x: -10, y: 4 }}
                animate={{ opacity: 1, x: 0, y: 0 }}
                transition={{
                  delay: Math.min(idx * 0.025, 0.25),
                  type: 'spring',
                  stiffness: 400,
                  damping: 30,
                }}
                whileHover={{ x: 2 }}
                whileTap={{ scale: 0.99 }}
                type="button"
                onClick={() => handleNotificationClick(item)}
                className={`relative w-full p-4 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                  item.is_read
                    ? 'hover:bg-neutral-50 dark:hover:bg-slate-800/60'
                    : 'bg-[#FFF2EF]/50 hover:bg-[#FFF2EF]/80 dark:bg-blue-950/40 dark:hover:bg-blue-950/60'
                }`}
              >
                {!item.is_read && (
                  <span className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-[#FF5238] dark:bg-blue-500" />
                )}
                <div className="flex items-center gap-3 min-w-0">
                  <div className="relative shrink-0">
                    <Avatar
                      src={item.actor?.avatar_url}
                      name={item.actor?.full_name}
                      username={item.actor?.username}
                      size="md"
                    />
                    <span
                      className={`absolute -bottom-1 -right-1 w-5 h-5 rounded-full border flex items-center justify-center shadow-2xs ${badgeColors}`}
                    >
                      <Icon className="w-3 h-3" />
                    </span>
                  </div>

                  <div className="min-w-0">
                    <p className="text-sm text-[#141416] dark:text-slate-100 leading-snug">
                      <span className="font-bold">{item.actor?.full_name || 'Пользователь'}</span>{' '}
                      <span className="text-neutral-600 dark:text-slate-300">{actionLabel}</span>
                    </p>
                    <p className="text-xs text-neutral-400 dark:text-slate-500 mt-0.5">
                      {formatRelativeTime(item.created_at)}
                    </p>
                  </div>
                </div>

                {!item.is_read && (
                  <span className="px-2 py-0.5 rounded-full bg-[#FF5238]/10 dark:bg-blue-500/20 text-[11px] font-semibold text-[#FF5238] dark:text-blue-300 shrink-0">
                    Новое
                  </span>
                )}
              </motion.button>
            );
          })}
        </div>
      )}
    </div>
  );
}
