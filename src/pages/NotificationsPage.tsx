import { useCallback, useEffect, useState } from 'react';
import { Bell, CheckCheck, Heart, Loader2, MessageCircle, MessageSquare, UserPlus } from 'lucide-react';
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
    } else if ((item.type === 'like' || item.type === 'comment') && item.post_id) {
      onOpenPostById(item.post_id);
    } else if (item.type === 'message' && item.conversation_id) {
      onOpenConversation(item.conversation_id);
    }
  };

  const unreadCount = items.filter((n) => !n.is_read).length;

  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 py-5 sm:py-7 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-[#141416]">Уведомления</h1>
          <p className="text-sm text-neutral-500 mt-0.5">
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
            className="h-9 px-3.5 rounded-xl bg-white border border-neutral-200 hover:bg-neutral-50 text-xs font-semibold text-[#141416] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            {markingAll ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <CheckCheck className="w-4 h-4 text-[#FF5238]" />
            )}
            <span>Прочитать все</span>
          </button>
        )}
      </div>

      {loading ? (
        <div className="bg-white rounded-2xl border border-neutral-200/80 p-8 flex items-center justify-center gap-2 text-sm text-neutral-400">
          <Loader2 className="w-4 h-4 animate-spin text-[#FF5238]" />
          <span>Загрузка уведомлений...</span>
        </div>
      ) : items.length === 0 ? (
        <div className="bg-white rounded-2xl border border-neutral-200/80 p-12 text-center">
          <div className="w-12 h-12 rounded-2xl bg-[#FFF2EF] text-[#FF5238] flex items-center justify-center mx-auto mb-3">
            <Bell className="w-6 h-6" />
          </div>
          <h2 className="text-base font-bold text-[#141416]">Уведомлений пока нет</h2>
          <p className="mt-1 text-sm text-neutral-500">
            Здесь появятся новые подписчики, лайки, комментарии и личные сообщения.
          </p>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-neutral-200/80 divide-y divide-neutral-100 overflow-hidden">
          {items.map((item) => {
            const Icon =
              item.type === 'follow'
                ? UserPlus
                : item.type === 'like'
                  ? Heart
                  : item.type === 'comment'
                    ? MessageSquare
                    : MessageCircle;

            const actionLabel =
              item.type === 'follow'
                ? 'подписался(-ась) на вас'
                : item.type === 'like'
                  ? 'оценил(а) вашу публикацию'
                  : item.type === 'comment'
                    ? 'прокомментировал(а) вашу публикацию'
                    : 'отправил(а) вам личное сообщение';

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNotificationClick(item)}
                className={`w-full p-4 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                  item.is_read
                    ? 'hover:bg-neutral-50'
                    : 'bg-[#FFF2EF]/45 hover:bg-[#FFF2EF]/70'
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
                    <span className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-white border border-neutral-200 flex items-center justify-center text-[#FF5238]">
                      <Icon className="w-3 h-3" />
                    </span>
                  </div>

                  <div className="min-w-0">
                    <p className="text-sm text-[#141416] leading-snug">
                      <span className="font-bold">{item.actor?.full_name || 'Пользователь'}</span>{' '}
                      <span className="text-neutral-600">{actionLabel}</span>
                    </p>
                    <p className="text-xs text-neutral-400 mt-0.5">
                      {formatRelativeTime(item.created_at)}
                    </p>
                  </div>
                </div>

                {!item.is_read && (
                  <span className="text-[11px] font-semibold text-[#FF5238] shrink-0">
                    Новое
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
