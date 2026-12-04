import { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { ArrowDownUp, Loader2, RefreshCw, Sparkles, UserCheck, UserPlus, Users } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { fetchFeedPosts } from '../services/postsService';
import { fetchSuggestedProfiles } from '../services/profilesService';
import { toggleFollowUser } from '../services/followsService';
import type { FeedScope, FeedSort, Post, Profile } from '../types';
import { PostComposer } from '../components/PostComposer';
import { PostCard } from '../components/PostCard';
import { PostSkeleton } from '../components/Skeletons';
import { Avatar } from '../components/Avatar';
import { translateError } from '../utils/errors';

interface FeedPageProps {
  onOpenProfile: (userId: string) => void;
  onOpenComments: (post: Post) => void;
  onOpenImage: (url: string) => void;
  onOpenQuoteRepost: (post: Post) => void;
  externalCreatedPost: Post | null;
  onConsumeExternalPost: () => void;
  commentDelta?: { postId: string; delta: number; seq: number } | null;
}

type SuggestedProfile = Pick<Profile, 'id' | 'username' | 'full_name' | 'avatar_url' | 'bio'> & {
  is_following: boolean;
};

export function FeedPage({
  onOpenProfile,
  onOpenComments,
  onOpenImage,
  onOpenQuoteRepost,
  externalCreatedPost,
  onConsumeExternalPost,
  commentDelta,
}: FeedPageProps) {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [scope, setScope] = useState<FeedScope>('all');
  const [sort, setSort] = useState<FeedSort>('newest');
  const [posts, setPosts] = useState<Post[]>([]);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(true);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  const [suggestions, setSuggestions] = useState<SuggestedProfile[]>([]);
  const [loadingSuggestions, setLoadingSuggestions] = useState(true);
  const [followBusyId, setFollowBusyId] = useState<string | null>(null);

  const loadMoreRef = useRef<HTMLDivElement | null>(null);

  const loadInitial = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setErrorText(null);
    try {
      const res = await fetchFeedPosts({
        currentUserId: user.id,
        scope,
        sort,
        page: 0,
        pageSize: 10,
      });
      setPosts(res.posts);
      setHasMore(res.hasMore);
      setPage(0);
    } catch (err) {
      setErrorText(translateError(err));
    } finally {
      setLoading(false);
    }
  }, [user, scope, sort]);

  useEffect(() => {
    loadInitial();
  }, [loadInitial]);

  useEffect(() => {
    if (!user) return;
    setLoadingSuggestions(true);
    fetchSuggestedProfiles(user.id, 5)
      .then(setSuggestions)
      .catch(() => {})
      .finally(() => setLoadingSuggestions(false));
  }, [user]);

  useEffect(() => {
    if (!externalCreatedPost) return;
    setPosts((prev) => {
      if (prev.some((p) => p.id === externalCreatedPost.id)) return prev;
      const next = prev.map((p) =>
        externalCreatedPost.repost_of_id && p.id === externalCreatedPost.repost_of_id
          ? { ...p, reposts_count: p.reposts_count + 1 }
          : p
      );
      return sort === 'newest' ? [externalCreatedPost, ...next] : [...next, externalCreatedPost];
    });
    onConsumeExternalPost();
  }, [externalCreatedPost, onConsumeExternalPost, sort]);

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

  const handleLoadMore = useCallback(async () => {
    if (!user || loadingMore || !hasMore) return;
    setLoadingMore(true);
    try {
      const nextPage = page + 1;
      const res = await fetchFeedPosts({
        currentUserId: user.id,
        scope,
        sort,
        page: nextPage,
        pageSize: 10,
      });
      setPosts((prev) => {
        const existingIds = new Set(prev.map((p) => p.id));
        const uniqueNew = res.posts.filter((p) => !existingIds.has(p.id));
        return [...prev, ...uniqueNew];
      });
      setHasMore(res.hasMore);
      setPage(nextPage);
    } catch (err) {
      showToast(translateError(err), 'error');
    } finally {
      setLoadingMore(false);
    }
  }, [user, loadingMore, hasMore, page, scope, sort, showToast]);

  // Бесконечная прокрутка через IntersectionObserver
  useEffect(() => {
    const target = loadMoreRef.current;
    if (!target || !hasMore || loading) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          handleLoadMore();
        }
      },
      { rootMargin: '240px' }
    );

    observer.observe(target);
    return () => observer.disconnect();
  }, [hasMore, loading, handleLoadMore]);

  const handleFollowSuggestion = async (target: SuggestedProfile) => {
    if (!user || followBusyId) return;
    setFollowBusyId(target.id);
    try {
      const nextState = await toggleFollowUser(user.id, target.id, target.is_following);
      setSuggestions((prev) =>
        prev.map((item) => (item.id === target.id ? { ...item, is_following: nextState } : item))
      );
      showToast(
        nextState ? `Вы подписались на ${target.full_name}` : `Вы отписались от ${target.full_name}`,
        'info'
      );
    } catch (err) {
      showToast(translateError(err), 'error');
    } finally {
      setFollowBusyId(null);
    }
  };

  return (
    <div className="max-w-[1040px] mx-auto px-3.5 sm:px-6 py-4 sm:py-6 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_300px] gap-6 items-start">
      {/* Центральная лента */}
      <div className="space-y-4 min-w-0">
        {/* Заголовок и фильтры */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-slate-100 tracking-tight">
              Лента
            </h1>
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-2">
            <div className="inline-flex items-center gap-1 p-1 bg-white dark:bg-slate-900 border border-slate-200/85 dark:border-slate-800 rounded-xl shadow-[0_1px_2px_rgba(16,24,40,0.03)]">
              <button
                type="button"
                onClick={() => setScope('all')}
                className={`relative px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  scope === 'all'
                    ? 'text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {scope === 'all' && (
                  <motion.span
                    layoutId="feed-scope-pill"
                    transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                    className="absolute inset-0 rounded-lg bg-[#FF5238] dark:bg-blue-600"
                  />
                )}
                <span className="relative z-10">Все публикации</span>
              </button>
              <button
                type="button"
                onClick={() => setScope('following')}
                className={`relative px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  scope === 'following'
                    ? 'text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {scope === 'following' && (
                  <motion.span
                    layoutId="feed-scope-pill"
                    transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                    className="absolute inset-0 rounded-lg bg-[#FF5238] dark:bg-blue-600"
                  />
                )}
                <span className="relative z-10">Подписки</span>
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <motion.button
                whileTap={{ scale: 0.96 }}
                type="button"
                onClick={() => setSort((prev) => (prev === 'newest' ? 'oldest' : 'newest'))}
                className="h-9 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/85 dark:border-slate-800 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shadow-[0_1px_2px_rgba(16,24,40,0.03)]"
              >
                <ArrowDownUp className="w-3.5 h-3.5 text-[#FF5238] dark:text-blue-400" />
                <span className="hidden min-[400px]:inline">
                  {sort === 'newest' ? 'Новые' : 'Старые'}
                </span>
              </motion.button>
              <motion.button
                whileTap={{ scale: 0.92 }}
                type="button"
                onClick={loadInitial}
                aria-label="Обновить ленту"
                className="w-9 h-9 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/85 dark:border-slate-800 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white flex items-center justify-center cursor-pointer shadow-[0_1px_2px_rgba(16,24,40,0.03)]"
              >
                <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              </motion.button>
            </div>
          </div>
        </div>

        {/* Создание публикации */}
        <PostComposer
          onCreated={(created) => {
            setPosts((prev) =>
              sort === 'newest' ? [created, ...prev] : [...prev, created]
            );
          }}
        />

        {/* Лента */}
        {loading ? (
          <div className="space-y-4">
            <PostSkeleton />
            <PostSkeleton />
            <PostSkeleton />
          </div>
        ) : errorText ? (
          <div className="mm-card rounded-2xl border-red-200 dark:border-red-500/30 p-6 text-center">
            <p className="text-sm font-semibold text-red-700 dark:text-red-300">{errorText}</p>
            <button
              type="button"
              onClick={loadInitial}
              className="mt-3 px-4 py-2 rounded-xl bg-[#FF5238] hover:bg-[#E03521] dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-xs font-semibold cursor-pointer transition-colors"
            >
              Повторить попытку
            </button>
          </div>
        ) : posts.length === 0 ? (
          <div className="mm-card rounded-2xl p-10 text-center">
            <div className="w-12 h-12 rounded-2xl bg-[#FFF2EF] dark:bg-blue-500/15 text-[#FF5238] dark:text-blue-400 flex items-center justify-center mx-auto mb-3">
              {scope === 'following' ? (
                <Users className="w-6 h-6" />
              ) : (
                <Sparkles className="w-6 h-6" />
              )}
            </div>
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
              {scope === 'following'
                ? 'В ленте подписок пока пусто'
                : 'Публикаций пока нет'}
            </h2>
            <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
              {scope === 'following'
                ? 'Подпишитесь на интересных авторов, чтобы видеть их записи здесь, или переключитесь на все публикации.'
                : 'Станьте первым, кто поделится записью в MessageMe!'}
            </p>
            {scope === 'following' && (
              <button
                type="button"
                onClick={() => setScope('all')}
                className="mt-4 px-4 py-2 rounded-xl bg-[#FF5238] hover:bg-[#E03521] dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-xs font-semibold cursor-pointer transition-colors"
              >
                Смотреть все публикации
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            {posts.map((post) => (
              <PostCard
                key={post.id}
                post={post}
                onOpenProfile={onOpenProfile}
                onOpenComments={onOpenComments}
                onOpenImage={onOpenImage}
                onOpenQuoteRepost={onOpenQuoteRepost}
                onRepostCreated={(repost) =>
                  setPosts((prev) =>
                    sort === 'newest' ? [repost, ...prev] : [...prev, repost]
                  )
                }
                onPostUpdated={(updated) =>
                  setPosts((prev) => prev.map((p) => (p.id === updated.id ? updated : p)))
                }
                onPostDeleted={(postId) =>
                  setPosts((prev) => prev.filter((p) => p.id !== postId))
                }
              />
            ))}

            <div ref={loadMoreRef} className="py-3 flex justify-center">
              {loadingMore ? (
                <div className="inline-flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <Loader2 className="w-4 h-4 animate-spin text-[#FF5238] dark:text-blue-400" />
                  <span>Загружаем ещё публикации...</span>
                </div>
              ) : hasMore ? (
                <button
                  type="button"
                  onClick={handleLoadMore}
                  className="px-4 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-slate-300 dark:hover:border-slate-700 cursor-pointer"
                >
                  Загрузить ещё
                </button>
              ) : (
                <p className="text-xs text-slate-400 dark:text-slate-500">
                  Вы просмотрели все публикации
                </p>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Правая панель рекомендаций (на десктопе) */}
      <aside className="hidden lg:block sticky top-6 space-y-4">
        <div className="mm-card rounded-2xl p-5">
          <h2 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
            Люди в MessageMe
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Рекомендованные авторы
          </p>

          <div className="mt-4 space-y-3.5">
            {loadingSuggestions ? (
              <div className="space-y-3 animate-pulse">
                {[1, 2, 3].map((n) => (
                  <div key={n} className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-full bg-slate-200 dark:bg-slate-800" />
                    <div className="flex-1 space-y-1.5">
                      <div className="h-3 w-24 bg-slate-200 dark:bg-slate-800 rounded" />
                      <div className="h-2.5 w-16 bg-slate-100 dark:bg-slate-800/60 rounded" />
                    </div>
                  </div>
                ))}
              </div>
            ) : suggestions.length === 0 ? (
              <p className="text-xs text-slate-400 dark:text-slate-500">
                Пока здесь только вы — пригласите друзей присоединиться!
              </p>
            ) : (
              suggestions.map((person) => (
                <div
                  key={person.id}
                  className="flex items-center justify-between gap-2.5"
                >
                  <button
                    type="button"
                    onClick={() => onOpenProfile(person.id)}
                    className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer group"
                  >
                    <Avatar
                      src={person.avatar_url}
                      name={person.full_name}
                      username={person.username}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900 dark:text-slate-100 group-hover:text-[#FF5238] dark:group-hover:text-blue-400 truncate transition-colors">
                        {person.full_name}
                      </p>
                      <p className="text-[11px] font-mono text-slate-400 dark:text-slate-500 truncate">
                        @{person.username}
                      </p>
                    </div>
                  </button>
                  <motion.button
                    whileTap={{ scale: 0.94 }}
                    type="button"
                    onClick={() => handleFollowSuggestion(person)}
                    disabled={followBusyId === person.id}
                    className={`h-8 px-2.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer shrink-0 ${
                      person.is_following
                        ? 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                        : 'bg-[#FFF2EF] text-[#D93822] hover:bg-[#FF5238] hover:text-white dark:bg-blue-500/15 dark:text-blue-400 dark:hover:bg-blue-600 dark:hover:text-white'
                    }`}
                  >
                    {person.is_following ? (
                      <>
                        <UserCheck className="w-3.5 h-3.5" />
                        <span>Читаете</span>
                      </>
                    ) : (
                      <>
                        <UserPlus className="w-3.5 h-3.5" />
                        <span>Читать</span>
                      </>
                    )}
                  </motion.button>
                </div>
              ))
            )}
          </div>
        </div>
      </aside>
    </div>
  );
}
