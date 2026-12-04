import { useCallback, useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  Bell,
  CheckCheck,
  Heart,
  Loader2,
  MessageCircle,
  MessageSquare,
  Repeat2,
  Sparkles,
  UserPlus,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { supabase } from '../lib/supabase';
import {
  fetchNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '../services/notificationsService';
import type { AppNotification } from '../types';
import { Avatar } from '../components/Avatar';
import { translateError } from '../utils/errors';
import { formatRelativeTime } from '../utils/formatters';

interface NotificationsPageProps {
  onUnreadCountChange: (count: number) => void;
  onOpenProfile: (userId: string) => void;
  onOpenPostById: (postId: string) => void;
  onOpenConversation: (conversationId: string) => void;
  onOpenStore?: () => void;
}

type NotifFilter = 'all' | 'unread' | 'messages' | 'activity';

export function NotificationsPage({
  onUnreadCountChange,
  onOpenProfile,
  onOpenPostById,
  onOpenConversation,
  onOpenStore,
}: NotificationsPageProps) {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [items, setItems] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [markingAll, setMarkingAll] = useState(false);
  const [filter, setFilter] = useState<NotifFilter>('all');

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

  // Живое обновление списка при новых событиях
  useEffect(() => {
    const client = supabase;
    if (!client || !user) return;
    const channel = client
      .channel(`notif-page-${user.id}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'notifications',
          filter: `user_id=eq.${user.id}`,
        },
        () => {
          load();
        }
      )
      .subscribe();

    return () => {
      client.removeChannel(channel);
    };
  }, [user, load]);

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
    } else if (item.type === 'store') {
      onOpenStore?.();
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

  const filteredItems = useMemo(() => {
    switch (filter) {
      case 'unread':
        return items.filter((n) => !n.is_read);
      case 'messages':
        return items.filter((n) => n.type === 'message');
      case 'activity':
        return items.filter((n) => n.type !== 'message');
      default:
        return items;
    }
  }, [items, filter]);

  return (
    <div className="max-w-2xl mx-auto px-3.5 sm:px-6 py-4 sm:py-7 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-[#141416] dark:text-slate-100">
            Уведомления
          </h1>
          <p className="text-sm text-neutral-500 dark:text-slate-400 mt-0.5 tabular-nums">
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

      {/* Фильтры уведомлений */}
      <div className="flex items-center gap-1.5 overflow-x-auto thin-scrollbar pb-1">
        {(
          [
            { id: 'all', label: 'Все' },
            { id: 'unread', label: unreadCount > 0 ? `Новые · ${unreadCount}` : 'Новые' },
            { id: 'messages', label: 'Сообщения' },
            { id: 'activity', label: 'Реакции и подписки' },
          ] as const
        ).map((tab) => {
          const active = filter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`relative h-9 px-3.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                active
                  ? 'text-white'
                  : 'bg-white dark:bg-slate-900 border border-neutral-200/80 dark:border-slate-800 text-neutral-600 dark:text-slate-300 hover:bg-neutral-50 dark:hover:bg-slate-800'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="notif-filter-active"
                  transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                  className="absolute inset-0 rounded-xl bg-[#FF5238] dark:bg-blue-600 shadow-xs"
                />
              )}
              <span className="relative z-10 tabular-nums">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-neutral-200/80 dark:border-slate-800 p-8 flex items-center justify-center gap-2 text-sm text-neutral-400 dark:text-slate-500">
          <Loader2 className="w-4 h-4 animate-spin text-[#FF5238] dark:text-blue-400" />
          <span>Загрузка уведомлений...</span>
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-neutral-200/80 dark:border-slate-800 p-12 text-center">
          <div className="w-12 h-12 rounded-2xl bg-[#FFF2EF] dark:bg-blue-500/15 text-[#FF5238] dark:text-blue-400 flex items-center justify-center mx-auto mb-3">
            <Bell className="w-6 h-6" />
          </div>
          <h2 className="text-base font-bold text-[#141416] dark:text-slate-100">
            {filter === 'all' ? 'Уведомлений пока нет' : 'В этом разделе пусто'}
          </h2>
          <p className="mt-1 text-sm text-neutral-500 dark:text-slate-400">
            Здесь появятся новые подписчики, лайки, репосты, комментарии и личные сообщения.
          </p>
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-neutral-200/80 dark:border-slate-800 divide-y divide-neutral-100 dark:divide-slate-800 overflow-hidden">
          {filteredItems.map((item, idx) => {
            const Icon =
              item.type === 'follow'
                ? UserPlus
                : item.type === 'like'
                  ? Heart
                  : item.type === 'comment'
                    ? MessageSquare
                    : item.type === 'repost'
                      ? Repeat2
                      : item.type === 'store'
                        ? Sparkles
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
                      : item.type === 'store'
                        ? 'обновил(а) статус вашего донат-заказа'
                        : 'отправил(а) вам личное сообщение';

            const badgeColors =
              item.type === 'follow'
                ? 'bg-emerald-500 text-white border-white dark:border-slate-900'
                : item.type === 'like'
                  ? 'bg-rose-500 text-white border-white dark:border-slate-900'
                  : item.type === 'comment'
                    ? 'bg-amber-500 text-white border-white dark:border-slate-900'
                    : item.type === 'repost'
                      ? 'bg-violet-500 text-white border-white dark:border-slate-900'
                      : item.type === 'store'
                        ? 'bg-amber-500 text-white border-white dark:border-slate-900'
                        : 'bg-[#FF5238] dark:bg-blue-600 text-white border-white dark:border-slate-900';

            return (
              <motion.button
                key={item.id}
                initial={{ opacity: 0, x: -10, y: 4 }}
                animate={{ opacity: 1, x: 0, y: 0 }}
                transition={{
                  delay: Math.min(idx * 0.02, 0.2),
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
                <div className="flex items-center gap-3 min-w-0">
                  <div className="relative shrink-0">
                    <Avatar
                      src={item.actor?.avatar_url}
                      name={item.actor?.full_name}
                      username={item.actor?.username}
                      size="md"
                    />
                    <span
                      className={`absolute -bottom-1 -right-1 w-5 h-5 rounded-full border-2 flex items-center justify-center shadow-xs ${badgeColors}`}
                    >
                      <Icon className="w-2.5 h-2.5" />
                    </span>
                  </div>

                  <div className="min-w-0">
                    <p className="text-sm text-[#141416] dark:text-slate-100 leading-snug">
                      <span className="font-bold">{item.actor?.full_name || 'Пользователь'}</span>{' '}
                      <span className="text-neutral-600 dark:text-slate-300">{actionLabel}</span>
                    </p>
                    <p className="text-xs text-neutral-400 dark:text-slate-500 mt-0.5 tabular-nums">
                      {formatRelativeTime(item.created_at)}
                      {!item.is_read && (
                        <>
                          <span className="mx-1.5" aria-hidden="true">
                            ·
                          </span>
                          <span className="font-semibold text-[#FF5238] dark:text-blue-400">
                            Непрочитано
                          </span>
                        </>
                      )}
                    </p>
                  </div>
                </div>
              </motion.button>
            );
          })}
        </div>
      )}
    </div>
  );
}
