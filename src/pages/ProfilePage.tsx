import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  FileText,
  HeartHandshake,
  Loader2,
  MessageCircle,
  Pencil,
  Phone,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import { resolveMediaUrl } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { useCall } from '../contexts/CallContext';
import { useToast } from '../contexts/ToastContext';
import { checkAreFriends } from '../services/callService';
import { fetchProfileById } from '../services/profilesService';
import { fetchFeedPosts } from '../services/postsService';
import { fetchProfileStats, toggleFollowUser } from '../services/followsService';
import { getOrCreateDirectConversation } from '../services/chatService';
import type { Post, Profile, ProfileStats } from '../types';
import { Avatar } from '../components/Avatar';
import { PostCard } from '../components/PostCard';
import { PostComposer } from '../components/PostComposer';
import { EditProfileModal } from '../components/EditProfileModal';
import { FollowListModal } from '../components/FollowListModal';
import { PostSkeleton, ProfileSkeleton } from '../components/Skeletons';
import { VerifiedBadge } from '../components/VerifiedBadge';
import { formatJoinedDate, formatPresenceStatus } from '../utils/formatters';
import { translateError } from '../utils/errors';
import { isSafeHttpUrl } from '../utils/validators';

interface ProfilePageProps {
  profileUserId: string;
  onBack?: () => void;
  onOpenProfile: (userId: string) => void;
  onOpenComments: (post: Post) => void;
  onOpenImage: (url: string) => void;
  onOpenQuoteRepost: (post: Post) => void;
  onStartChat: (conversationId: string) => void;
  commentDelta?: { postId: string; delta: number; seq: number } | null;
  repostDelta?: { postId: string; delta: number; seq: number } | null;
}

export function ProfilePage({
  profileUserId,
  onBack,
  onOpenProfile,
  onOpenComments,
  onOpenImage,
  onOpenQuoteRepost,
  onStartChat,
  commentDelta,
  repostDelta,
}: ProfilePageProps) {
  const { user, profile: myProfile } = useAuth();
  const { startAudioCall } = useCall();
  const { showToast } = useToast();

  const [profile, setProfile] = useState<Profile | null>(null);
  const [stats, setStats] = useState<ProfileStats>({
    followersCount: 0,
    followingCount: 0,
    postsCount: 0,
    isFollowing: false,
  });
  const [isMutualFriend, setIsMutualFriend] = useState(false);
  const [posts, setPosts] = useState<Post[]>([]);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(false);

  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [followBusy, setFollowBusy] = useState(false);
  const [chatBusy, setChatBusy] = useState(false);

  const [editModalOpen, setEditModalOpen] = useState(false);
  const [followModalMode, setFollowModalMode] = useState<'followers' | 'following' | null>(null);

  const isOwnProfile = user?.id === profileUserId;

  const loadProfileData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const [prof, st, feedRes, mutual] = await Promise.all([
        fetchProfileById(profileUserId),
        fetchProfileStats(profileUserId, user.id),
        fetchFeedPosts({
          currentUserId: user.id,
          scope: 'all',
          sort: 'newest',
          page: 0,
          pageSize: 10,
          authorId: profileUserId,
        }),
        user.id !== profileUserId
          ? checkAreFriends(user.id, profileUserId).catch(() => false)
          : Promise.resolve(false),
      ]);

      setProfile(prof);
      setStats(st);
      setIsMutualFriend(mutual);
      setPosts(feedRes.posts);
      setHasMore(feedRes.hasMore);
      setPage(0);
    } catch (err) {
      showToast(translateError(err), 'error');
    } finally {
      setLoading(false);
    }
  }, [profileUserId, user, showToast]);

  useEffect(() => {
    loadProfileData();
  }, [loadProfileData]);

  // Синхронизируем собственный профиль если он обновился в AuthContext
  useEffect(() => {
    if (isOwnProfile && myProfile) {
      setProfile(myProfile);
    }
  }, [isOwnProfile, myProfile]);

  useEffect(() => {
    if (!commentDelta) return;
    setPosts((prev) =>
      prev.map((p) =>
        p.id === commentDelta.postId
          ? { ...p, comments_count: Math.max(0, p.comments_count + commentDelta.delta) }
          : p
      )
    );
  }, [commentDelta]);

  useEffect(() => {
    if (!repostDelta) return;
    setPosts((prev) =>
      prev.map((p) =>
        p.id === repostDelta.postId
          ? { ...p, reposts_count: Math.max(0, p.reposts_count + repostDelta.delta) }
          : p
      )
    );
  }, [repostDelta]);

  const handleToggleFollow = async () => {
    if (!user || !profile || isOwnProfile || followBusy) return;
    setFollowBusy(true);
    try {
      const nextState = await toggleFollowUser(user.id, profile.id, stats.isFollowing);
      const mutual = nextState
        ? await checkAreFriends(user.id, profile.id).catch(() => false)
        : false;
      setIsMutualFriend(mutual);
      setStats((prev) => ({
        ...prev,
        isFollowing: nextState,
        followersCount: Math.max(0, prev.followersCount + (nextState ? 1 : -1)),
      }));
      showToast(
        nextState
          ? `Вы подписались на ${profile.full_name}`
          : `Вы отписались от ${profile.full_name}`,
        'info'
      );
    } catch (err) {
      showToast(translateError(err), 'error');
    } finally {
      setFollowBusy(false);
    }
  };

  const handleMessageClick = async () => {
    if (!profile || isOwnProfile || chatBusy) return;
    setChatBusy(true);
    try {
      const convId = await getOrCreateDirectConversation(profile.id);
      onStartChat(convId);
    } catch (err) {
      showToast(translateError(err), 'error');
    } finally {
      setChatBusy(false);
    }
  };

  const handleLoadMore = async () => {
    if (!user || loadingMore || !hasMore) return;
    setLoadingMore(true);
    try {
      const nextPage = page + 1;
      const res = await fetchFeedPosts({
        currentUserId: user.id,
        scope: 'all',
        sort: 'newest',
        page: nextPage,
        pageSize: 10,
        authorId: profileUserId,
      });
      setPosts((prev) => [...prev, ...res.posts]);
      setHasMore(res.hasMore);
      setPage(nextPage);
    } catch (err) {
      showToast(translateError(err), 'error');
    } finally {
      setLoadingMore(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-3xl mx-auto px-3.5 sm:px-6 py-5 sm:py-6 space-y-5">
        <ProfileSkeleton />
        <PostSkeleton />
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12">
        <div className="mm-card p-8 text-center">
          <p className="text-base font-bold text-slate-900 dark:text-slate-100">
            Пользователь не найден
          </p>
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="mt-4 h-10 px-4 rounded-xl bg-[#FF5238] hover:bg-[#E03521] dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              Вернуться назад
            </button>
          )}
        </div>
      </div>
    );
  }

  const resolvedCover = resolveMediaUrl(profile.cover_url);
  const safeCoverUrl = isSafeHttpUrl(resolvedCover) ? resolvedCover : null;
  const resolvedAvatar = resolveMediaUrl(profile.avatar_url);
  const safeAvatarUrl = isSafeHttpUrl(resolvedAvatar) ? resolvedAvatar : null;

  return (
    <div className="max-w-3xl mx-auto px-3.5 sm:px-6 py-4 sm:py-6 space-y-5">
      {onBack && (
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 min-h-[36px] text-sm font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Назад</span>
        </button>
      )}

      {/* Карточка профиля */}
      <section className="mm-card overflow-hidden">
        {/* Обложка */}
        <div className="h-36 sm:h-52 bg-gradient-to-br from-slate-100 via-[#FFF3EF] to-slate-100 dark:from-slate-800 dark:via-slate-800/90 dark:to-slate-900 relative overflow-hidden group">
          {safeCoverUrl ? (
            <img
              src={safeCoverUrl}
              alt="Обложка профиля"
              referrerPolicy="no-referrer"
              loading="lazy"
              onClick={() => onOpenImage(safeCoverUrl)}
              className="w-full h-full object-cover cursor-zoom-in transition-transform duration-300 group-hover:scale-[1.015]"
            />
          ) : (
            <div
              className="absolute inset-0 opacity-45 dark:opacity-25 pointer-events-none"
              style={{
                backgroundImage:
                  'radial-gradient(circle at 20% 25%, rgba(255, 82, 56, 0.16), transparent 55%), radial-gradient(circle at 82% 75%, rgba(255, 122, 47, 0.12), transparent 50%)',
              }}
            />
          )}
        </div>

        <div className="px-4 sm:px-7 pb-6">
          <div className="flex flex-wrap items-end justify-between gap-3 sm:gap-4 -mt-12 sm:-mt-14 relative z-10">
            <button
              type="button"
              onClick={() => {
                if (safeAvatarUrl) onOpenImage(safeAvatarUrl);
              }}
              aria-label={safeAvatarUrl ? 'Открыть фото профиля' : 'Аватар профиля'}
              className={`rounded-full ring-4 ring-white dark:ring-slate-900 shadow-sm bg-white dark:bg-slate-900 ${
                safeAvatarUrl ? 'cursor-zoom-in' : 'cursor-default'
              }`}
            >
              <Avatar
                src={profile.avatar_url}
                name={profile.full_name}
                username={profile.username}
                size="xl"
                frame={profile.active_frame}
              />
            </button>

            <div className="flex flex-wrap items-center gap-2 pt-2">
              {isOwnProfile ? (
                <button
                  type="button"
                  onClick={() => setEditModalOpen(true)}
                  className="h-10 px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700/80 text-sm font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Pencil className="w-4 h-4 text-[#FF5238] dark:text-blue-400" />
                  <span>Редактировать</span>
                </button>
              ) : (
                <>
                  {isMutualFriend && (
                    <button
                      type="button"
                      onClick={() => void startAudioCall(profile)}
                      className="h-10 px-3.5 rounded-xl border border-emerald-200 dark:border-emerald-700/60 bg-emerald-50 dark:bg-emerald-500/15 hover:bg-emerald-100 dark:hover:bg-emerald-500/25 text-sm font-semibold text-emerald-700 dark:text-emerald-300 inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Phone className="w-4 h-4" />
                      <span>Позвонить</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={handleMessageClick}
                    disabled={chatBusy}
                    className="h-10 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700/80 text-sm font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {chatBusy ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <MessageCircle className="w-4 h-4 text-[#FF5238] dark:text-blue-400" />
                    )}
                    <span>Написать</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleToggleFollow}
                    disabled={followBusy}
                    className={`h-10 px-4 rounded-xl text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap ${
                      stats.isFollowing
                        ? 'bg-slate-100 text-slate-800 hover:bg-slate-200/80 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700'
                        : 'bg-[#FF5238] hover:bg-[#E03521] dark:bg-blue-600 dark:hover:bg-blue-500 text-white shadow-xs'
                    }`}
                  >
                    {followBusy ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : stats.isFollowing ? (
                      <UserCheck className="w-4 h-4" />
                    ) : (
                      <UserPlus className="w-4 h-4" />
                    )}
                    <span>{stats.isFollowing ? 'Вы подписаны' : 'Подписаться'}</span>
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="mt-4">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                {profile.full_name}
              </h1>
              {profile.is_verified && <VerifiedBadge size="md" />}
              {profile.supporter_badge && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-blue-50 dark:bg-blue-500/15 text-blue-600 dark:text-blue-300 border border-blue-200/80 dark:border-blue-500/25 text-[11px] font-semibold">
                  <HeartHandshake className="w-3 h-3" />
                  Меценат
                </span>
              )}
              {isMutualFriend && !isOwnProfile && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-500/25 text-[11px] font-semibold">
                  В друзьях
                </span>
              )}
            </div>
            {profile.username && (
              <p className="text-sm font-mono text-slate-500 dark:text-slate-400 mt-0.5">
                @{profile.username}
              </p>
            )}

            {profile.bio && (
              <p className="mt-3 text-sm sm:text-[15px] text-slate-700 dark:text-slate-300 whitespace-pre-wrap leading-relaxed">
                {profile.bio}
              </p>
            )}

            <div className="mt-3.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              {(() => {
                const presence = isOwnProfile
                  ? profile.show_last_seen === false
                    ? { text: 'время визита скрыто', isOnline: false }
                    : { text: 'в сети', isOnline: true }
                  : formatPresenceStatus(profile.last_seen_at, profile.show_last_seen);
                return (
                  <div className="inline-flex items-center gap-1.5">
                    <span
                      className={`w-2 h-2 rounded-full ${
                        presence.isOnline
                          ? 'bg-emerald-500'
                          : 'bg-slate-300 dark:bg-slate-600'
                      }`}
                    />
                    <span
                      className={
                        presence.isOnline
                          ? 'font-semibold text-emerald-600 dark:text-emerald-400'
                          : 'text-slate-500 dark:text-slate-400'
                      }
                    >
                      {presence.text}
                    </span>
                  </div>
                );
              })()}

              <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                ·
              </span>

              <div className="inline-flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" />
                <span>На платформе с {formatJoinedDate(profile.created_at)}</span>
              </div>
            </div>

            {/* Статистика и подписки */}
            <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
              <button
                type="button"
                onClick={() => setFollowModalMode('followers')}
                className="hover:text-[#FF5238] dark:hover:text-blue-400 transition-colors cursor-pointer tabular-nums"
              >
                <span className="font-bold text-slate-900 dark:text-slate-100">
                  {stats.followersCount}
                </span>{' '}
                <span className="text-slate-500 dark:text-slate-400">подписчиков</span>
              </button>

              <button
                type="button"
                onClick={() => setFollowModalMode('following')}
                className="hover:text-[#FF5238] dark:hover:text-blue-400 transition-colors cursor-pointer tabular-nums"
              >
                <span className="font-bold text-slate-900 dark:text-slate-100">
                  {stats.followingCount}
                </span>{' '}
                <span className="text-slate-500 dark:text-slate-400">подписок</span>
              </button>

              <div className="tabular-nums">
                <span className="font-bold text-slate-900 dark:text-slate-100">
                  {stats.postsCount}
                </span>{' '}
                <span className="text-slate-500 dark:text-slate-400">публикаций</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Создание публикации прямо из своего профиля */}
      {isOwnProfile && (
        <PostComposer
          onCreated={(created) => {
            setPosts((prev) => [created, ...prev]);
            setStats((prev) => ({ ...prev, postsCount: prev.postsCount + 1 }));
          }}
        />
      )}

      {/* Публикации пользователя */}
      <div className="space-y-4">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-sm font-bold text-slate-600 dark:text-slate-400">Публикации</h2>
          <span className="text-xs font-medium text-slate-400 dark:text-slate-500 tabular-nums">
            {stats.postsCount}
          </span>
        </div>

        {posts.length === 0 ? (
          <div className="mm-card p-10 text-center">
            <div className="w-11 h-11 rounded-2xl bg-[#FFF2EF] dark:bg-blue-500/15 text-[#FF5238] dark:text-blue-400 flex items-center justify-center mx-auto mb-3">
              <FileText className="w-5 h-5" />
            </div>
            <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Публикаций пока нет
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {isOwnProfile
                ? 'Поделитесь своей первой записью с подписчиками.'
                : 'Этот пользователь ещё ничего не опубликовал.'}
            </p>
          </div>
        ) : (
          <>
            {posts.map((post) => (
              <PostCard
                key={post.id}
                post={post}
                onOpenProfile={onOpenProfile}
                onOpenComments={onOpenComments}
                onOpenImage={onOpenImage}
                onOpenQuoteRepost={onOpenQuoteRepost}
                onRepostCreated={(repost) => {
                  if (isOwnProfile) {
                    setPosts((prev) => [repost, ...prev]);
                    setStats((prev) => ({ ...prev, postsCount: prev.postsCount + 1 }));
                  }
                }}
                onPostUpdated={(updated) =>
                  setPosts((prev) => prev.map((p) => (p.id === updated.id ? updated : p)))
                }
                onPostDeleted={(postId) => {
                  setPosts((prev) => prev.filter((p) => p.id !== postId));
                  setStats((prev) => ({ ...prev, postsCount: Math.max(0, prev.postsCount - 1) }));
                }}
              />
            ))}

            {hasMore && (
              <div className="flex justify-center pt-2">
                <button
                  type="button"
                  onClick={handleLoadMore}
                  disabled={loadingMore}
                  className="h-10 px-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-2 transition-colors cursor-pointer"
                >
                  {loadingMore && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Загрузить ещё
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {isOwnProfile && (
        <EditProfileModal
          open={editModalOpen}
          profile={profile}
          onClose={() => setEditModalOpen(false)}
          onUpdated={(updated) => setProfile(updated)}
        />
      )}

      {followModalMode && (
        <FollowListModal
          open={Boolean(followModalMode)}
          targetUserId={profile.id}
          mode={followModalMode}
          onClose={() => setFollowModalMode(null)}
          onOpenProfile={onOpenProfile}
          onFollowChanged={() => {
            if (user) {
              fetchProfileStats(profile.id, user.id).then(setStats).catch(() => {});
            }
          }}
        />
      )}
    </div>
  );
}
