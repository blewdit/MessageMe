import { useCallback, useEffect, useState } from 'react';
import {
  Ban,
  CheckCircle2,
  ExternalLink,
  FileText,
  Loader2,
  MessageSquare,
  RefreshCw,
  Search,
  Shield,
  ShieldCheck,
  ShieldOff,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import {
  adminBanUser,
  adminDeletePost,
  adminSetUserRole,
  adminUnbanUser,
  fetchAdminRecentPosts,
  fetchAdminStats,
  fetchAdminUsers,
  type AdminStats,
} from '../services/adminService';
import type { Post, Profile } from '../types';
import { Avatar } from '../components/Avatar';
import { ConfirmModal } from '../components/ConfirmModal';
import { formatRelativeTime } from '../utils/formatters';
import { translateError } from '../utils/errors';

interface AdminPageProps {
  onOpenProfile: (userId: string) => void;
}

type AdminTab = 'users' | 'posts';

export function AdminPage({ onOpenProfile }: AdminPageProps) {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [tab, setTab] = useState<AdminTab>('users');
  const [stats, setStats] = useState<AdminStats>({
    totalUsers: 0,
    bannedUsers: 0,
    totalPosts: 0,
    totalComments: 0,
  });
  const [users, setUsers] = useState<Profile[]>([]);
  const [posts, setPosts] = useState<Post[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [banTarget, setBanTarget] = useState<Profile | null>(null);
  const [banReason, setBanReason] = useState('');
  const [banning, setBanning] = useState(false);

  const [roleTarget, setRoleTarget] = useState<Profile | null>(null);
  const [postToDelete, setPostToDelete] = useState<Post | null>(null);
  const [deletingPost, setDeletingPost] = useState(false);

  const loadData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const [nextStats, nextUsers, nextPosts] = await Promise.all([
        fetchAdminStats(),
        fetchAdminUsers(searchQuery),
        fetchAdminRecentPosts(user.id),
      ]);
      setStats(nextStats);
      setUsers(nextUsers);
      setPosts(nextPosts);
    } catch (err) {
      showToast(translateError(err), 'error');
    } finally {
      setLoading(false);
    }
  }, [user, searchQuery, showToast]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      loadData();
    }, 200);
    return () => window.clearTimeout(timer);
  }, [loadData]);

  const handleConfirmBan = async () => {
    if (!banTarget || banning) return;
    setBanning(true);
    try {
      await adminBanUser(banTarget.id, banReason);
      setUsers((prev) =>
        prev.map((u) =>
          u.id === banTarget.id
            ? {
                ...u,
                is_banned: true,
                ban_reason: banReason.trim() || null,
              }
            : u
        )
      );
      setStats((prev) => ({ ...prev, bannedUsers: prev.bannedUsers + 1 }));
      showToast(`Пользователь ${banTarget.full_name} заблокирован`, 'info');
      setBanTarget(null);
      setBanReason('');
    } catch (err) {
      showToast(translateError(err), 'error');
    } finally {
      setBanning(false);
    }
  };

  const handleUnban = async (target: Profile) => {
    if (busyId) return;
    setBusyId(target.id);
    try {
      await adminUnbanUser(target.id);
      setUsers((prev) =>
        prev.map((u) =>
          u.id === target.id ? { ...u, is_banned: false, ban_reason: null } : u
        )
      );
      setStats((prev) => ({ ...prev, bannedUsers: Math.max(0, prev.bannedUsers - 1) }));
      showToast(`Пользователь ${target.full_name} разблокирован`, 'success');
    } catch (err) {
      showToast(translateError(err), 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmRoleToggle = async () => {
    if (!roleTarget || busyId) return;
    const nextRole = roleTarget.role === 'admin' ? 'user' : 'admin';
    setBusyId(roleTarget.id);
    try {
      await adminSetUserRole(roleTarget.id, nextRole);
      setUsers((prev) =>
        prev.map((u) => (u.id === roleTarget.id ? { ...u, role: nextRole } : u))
      );
      showToast(
        nextRole === 'admin'
          ? `${roleTarget.full_name} назначен(а) администратором`
          : `${roleTarget.full_name} снят(а) с роли администратора`,
        'success'
      );
      setRoleTarget(null);
    } catch (err) {
      showToast(translateError(err), 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmDeletePost = async () => {
    if (!postToDelete || deletingPost) return;
    setDeletingPost(true);
    try {
      await adminDeletePost(postToDelete.id);
      setPosts((prev) => prev.filter((p) => p.id !== postToDelete.id));
      setStats((prev) => ({ ...prev, totalPosts: Math.max(0, prev.totalPosts - 1) }));
      setPostToDelete(null);
      showToast('Публикация удалена модератором', 'info');
    } catch (err) {
      showToast(translateError(err), 'error');
    } finally {
      setDeletingPost(false);
    }
  };

  const statCards = [
    {
      label: 'Пользователей',
      value: stats.totalUsers,
      icon: Users,
      accent: 'text-[#FF5238] dark:text-blue-400',
    },
    {
      label: 'Заблокировано',
      value: stats.bannedUsers,
      icon: Ban,
      accent: 'text-red-600 dark:text-red-400',
    },
    {
      label: 'Публикаций',
      value: stats.totalPosts,
      icon: FileText,
      accent: 'text-[#FF5238] dark:text-blue-400',
    },
    {
      label: 'Комментариев',
      value: stats.totalComments,
      icon: MessageSquare,
      accent: 'text-[#FF5238] dark:text-blue-400',
    },
  ];

  return (
    <div className="max-w-5xl mx-auto px-3.5 sm:px-6 py-4 sm:py-7 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Shield className="w-5 h-5 text-[#FF5238] dark:text-blue-400" />
            <h1 className="text-2xl font-extrabold text-[#141416] dark:text-slate-100">
              Панель администратора
            </h1>
          </div>
          <p className="text-sm text-neutral-500 dark:text-slate-400 mt-0.5">
            Модерация участников, блокировки и управление публикациями
          </p>
        </div>

        <button
          type="button"
          onClick={loadData}
          className="h-10 px-3.5 rounded-xl bg-white dark:bg-slate-900 border border-neutral-200 dark:border-slate-800 text-xs font-semibold text-[#141416] dark:text-slate-100 hover:bg-neutral-50 dark:hover:bg-slate-800 inline-flex items-center gap-2 cursor-pointer"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          <span>Обновить</span>
        </button>
      </div>

      {/* Статистика */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {statCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="bg-white dark:bg-slate-900 rounded-2xl border border-neutral-200/80 dark:border-slate-800 p-4 sm:p-5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-neutral-500 dark:text-slate-400">
                  {card.label}
                </span>
                <Icon className={`w-4 h-4 ${card.accent}`} />
              </div>
              <p className="mt-2 text-2xl font-extrabold text-[#141416] dark:text-slate-100 tabular-nums">
                {card.value}
              </p>
            </div>
          );
        })}
      </div>

      {/* Переключатель вкладок */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 bg-white dark:bg-slate-900 border border-neutral-200/80 dark:border-slate-800 rounded-xl">
          <button
            type="button"
            onClick={() => setTab('users')}
            className={`px-4 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
              tab === 'users'
                ? 'bg-[#FF5238] dark:bg-blue-600 text-white'
                : 'text-neutral-600 dark:text-slate-300 hover:text-[#141416] dark:hover:text-white'
            }`}
          >
            Пользователи ({users.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('posts')}
            className={`px-4 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
              tab === 'posts'
                ? 'bg-[#FF5238] dark:bg-blue-600 text-white'
                : 'text-neutral-600 dark:text-slate-300 hover:text-[#141416] dark:hover:text-white'
            }`}
          >
            Публикации ({posts.length})
          </button>
        </div>

        {tab === 'users' && (
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-neutral-400 dark:text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Поиск пользователя..."
              className="w-full h-10 pl-9 pr-3 rounded-xl bg-white dark:bg-slate-900 border border-neutral-200 dark:border-slate-800 text-xs sm:text-sm text-[#141416] dark:text-slate-100 placeholder:text-neutral-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-[#FF5238] dark:focus:border-blue-500"
            />
          </div>
        )}
      </div>

      {/* Содержимое вкладок */}
      {loading ? (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-neutral-200/80 dark:border-slate-800 p-12 flex items-center justify-center gap-2 text-sm text-neutral-400 dark:text-slate-500">
          <Loader2 className="w-5 h-5 animate-spin text-[#FF5238] dark:text-blue-400" />
          <span>Загружаем данные...</span>
        </div>
      ) : tab === 'users' ? (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-neutral-200/80 dark:border-slate-800 divide-y divide-neutral-100 dark:divide-slate-800 overflow-hidden">
          {users.length === 0 ? (
            <p className="p-8 text-center text-sm text-neutral-500 dark:text-slate-400">
              Пользователи не найдены
            </p>
          ) : (
            users.map((person) => {
              const isSelf = person.id === user?.id;
              return (
                <div
                  key={person.id}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-neutral-50/70 dark:hover:bg-slate-800/40 transition-colors"
                >
                  <div className="flex items-start sm:items-center gap-3 min-w-0">
                    <button
                      type="button"
                      onClick={() => onOpenProfile(person.id)}
                      className="cursor-pointer shrink-0"
                    >
                      <Avatar
                        src={person.avatar_url}
                        name={person.full_name}
                        username={person.username}
                        size="md"
                      />
                    </button>

                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <button
                          type="button"
                          onClick={() => onOpenProfile(person.id)}
                          className="text-sm font-bold text-[#141416] dark:text-slate-100 hover:text-[#FF5238] dark:hover:text-blue-400 truncate cursor-pointer"
                        >
                          {person.full_name}
                        </button>
                        {person.username && (
                          <span className="text-xs font-mono text-neutral-400 dark:text-slate-500 truncate">
                            @{person.username}
                          </span>
                        )}
                      </div>

                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                        <span
                          className={`inline-flex items-center gap-1 font-medium ${
                            person.role === 'admin'
                              ? 'text-[#FF5238] dark:text-blue-400'
                              : 'text-neutral-500 dark:text-slate-400'
                          }`}
                        >
                          <ShieldCheck className="w-3.5 h-3.5" />
                          {person.role === 'admin' ? 'Администратор' : 'Участник'}
                        </span>

                        <span className="text-neutral-300 dark:text-slate-700" aria-hidden="true">
                          ·
                        </span>

                        {person.is_banned ? (
                          <span className="inline-flex items-center gap-1 font-medium text-red-600 dark:text-red-400">
                            <Ban className="w-3.5 h-3.5" />
                            Заблокирован
                            {person.ban_reason ? ` (${person.ban_reason})` : ''}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 font-medium text-emerald-600 dark:text-emerald-400">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Активен
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0 pl-12 sm:pl-0">
                    <button
                      type="button"
                      onClick={() => onOpenProfile(person.id)}
                      aria-label="Открыть профиль"
                      className="h-9 px-3 rounded-xl border border-neutral-200 dark:border-slate-700 text-xs font-medium text-neutral-700 dark:text-slate-300 hover:bg-neutral-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Профиль</span>
                    </button>

                    {!isSelf && (
                      <>
                        <button
                          type="button"
                          onClick={() => setRoleTarget(person)}
                          disabled={busyId === person.id}
                          className="h-9 px-3 rounded-xl border border-neutral-200 dark:border-slate-700 text-xs font-medium text-neutral-700 dark:text-slate-200 hover:bg-neutral-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          {person.role === 'admin' ? (
                            <>
                              <ShieldOff className="w-3.5 h-3.5" />
                              <span>Снять админа</span>
                            </>
                          ) : (
                            <>
                              <ShieldCheck className="w-3.5 h-3.5 text-[#FF5238] dark:text-blue-400" />
                              <span>Сделать админом</span>
                            </>
                          )}
                        </button>

                        {person.is_banned ? (
                          <button
                            type="button"
                            onClick={() => handleUnban(person)}
                            disabled={busyId === person.id}
                            className="h-9 px-3 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 hover:bg-emerald-100 dark:hover:bg-emerald-500/25 text-emerald-700 dark:text-emerald-300 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                          >
                            {busyId === person.id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <UserCheck className="w-3.5 h-3.5" />
                            )}
                            <span>Разблокировать</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setBanTarget(person);
                              setBanReason('');
                            }}
                            className="h-9 px-3 rounded-xl bg-red-50 dark:bg-red-500/15 hover:bg-red-100 dark:hover:bg-red-500/25 text-red-700 dark:text-red-300 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <Ban className="w-3.5 h-3.5" />
                            <span>Заблокировать</span>
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-neutral-200/80 dark:border-slate-800 divide-y divide-neutral-100 dark:divide-slate-800 overflow-hidden">
          {posts.length === 0 ? (
            <p className="p-8 text-center text-sm text-neutral-500 dark:text-slate-400">
              Публикаций пока нет
            </p>
          ) : (
            posts.map((post) => (
              <div
                key={post.id}
                className="p-4 flex items-start justify-between gap-4 hover:bg-neutral-50/70 dark:hover:bg-slate-800/40 transition-colors"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                    <button
                      type="button"
                      onClick={() => onOpenProfile(post.author.id)}
                      className="font-bold text-[#141416] dark:text-slate-100 hover:text-[#FF5238] dark:hover:text-blue-400 cursor-pointer"
                    >
                      {post.author.full_name}
                    </button>
                    {post.author.username && (
                      <span className="font-mono text-neutral-400 dark:text-slate-500">
                        @{post.author.username}
                      </span>
                    )}
                    <span className="text-neutral-300 dark:text-slate-700" aria-hidden="true">
                      ·
                    </span>
                    <span className="text-neutral-400 dark:text-slate-500">
                      {formatRelativeTime(post.created_at)}
                    </span>
                  </div>

                  <p className="text-sm text-neutral-700 dark:text-slate-300 line-clamp-2 break-words">
                    {post.content ||
                      (post.repost_of_id
                        ? 'Репост публикации'
                        : post.audio_title
                          ? `MP3: ${post.audio_title}`
                          : 'Медиа-публикация')}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setPostToDelete(post)}
                  aria-label="Удалить публикацию"
                  className="h-9 px-3 rounded-xl bg-red-50 dark:bg-red-500/15 hover:bg-red-100 dark:hover:bg-red-500/25 text-red-700 dark:text-red-300 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Удалить</span>
                </button>
              </div>
            ))
          )}
        </div>
      )}

      {/* Модалка блокировки пользователя с указанием причины */}
      {banTarget && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div
            onClick={() => setBanTarget(null)}
            className="fixed inset-0 bg-black/45 backdrop-blur-[2px]"
          />
          <div className="relative z-10 w-full sm:max-w-md bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-3xl border border-neutral-200 dark:border-slate-800 shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-bold text-[#141416] dark:text-slate-100">
                Заблокировать пользователя
              </h2>
              <button
                type="button"
                onClick={() => setBanTarget(null)}
                className="w-9 h-9 rounded-xl text-neutral-400 hover:bg-neutral-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-neutral-600 dark:text-slate-400">
              Участник <strong className="text-[#141416] dark:text-slate-100">{banTarget.full_name}</strong> не сможет создавать посты, комментарии и отправлять сообщения.
            </p>

            <div>
              <label className="block text-xs font-semibold text-neutral-700 dark:text-slate-300 mb-1.5">
                Причина блокировки (видна пользователю)
              </label>
              <textarea
                value={banReason}
                onChange={(e) => setBanReason(e.target.value)}
                rows={3}
                maxLength={250}
                placeholder="Например: нарушение правил сообщества или спам..."
                className="w-full p-3 rounded-xl border border-neutral-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-[#141416] dark:text-slate-100 placeholder:text-neutral-400 dark:placeholder:text-slate-500 resize-none focus:outline-none focus:border-red-500"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-1 pb-[env(safe-area-inset-bottom)]">
              <button
                type="button"
                onClick={() => setBanTarget(null)}
                disabled={banning}
                className="h-10 px-4 rounded-xl text-xs font-medium text-neutral-700 dark:text-slate-200 bg-neutral-100 dark:bg-slate-800 hover:bg-neutral-200 dark:hover:bg-slate-700 cursor-pointer"
              >
                Отмена
              </button>
              <button
                type="button"
                onClick={handleConfirmBan}
                disabled={banning}
                className="h-10 px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {banning && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Заблокировать
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(roleTarget)}
        title={
          roleTarget?.role === 'admin'
            ? `Снять права администратора с ${roleTarget.full_name}?`
            : `Назначить ${roleTarget?.full_name} администратором?`
        }
        description="Администраторы могут блокировать пользователей и удалять любые публикации и комментарии."
        confirmLabel="Подтвердить"
        danger={roleTarget?.role === 'admin'}
        loading={Boolean(busyId)}
        onConfirm={handleConfirmRoleToggle}
        onCancel={() => setRoleTarget(null)}
      />

      <ConfirmModal
        open={Boolean(postToDelete)}
        title="Удалить публикацию?"
        description="Публикация, все её комментарии и лайки будут удалены безвозвратно."
        confirmLabel="Удалить"
        loading={deletingPost}
        onConfirm={handleConfirmDeletePost}
        onCancel={() => setPostToDelete(null)}
      />
    </div>
  );
}
