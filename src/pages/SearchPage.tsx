import { useEffect, useState } from 'react';
import { Loader2, MessageCircle, Search as SearchIcon, UserCheck, UserPlus, X } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { searchGlobal } from '../services/searchService';
import { toggleFollowUser } from '../services/followsService';
import { getOrCreateDirectConversation } from '../services/chatService';
import type { FollowUser, Post } from '../types';
import { Avatar } from '../components/Avatar';
import { PostCard } from '../components/PostCard';
import { VerifiedBadge } from '../components/VerifiedBadge';
import { translateError } from '../utils/errors';

interface SearchPageProps {
  onOpenProfile: (userId: string) => void;
  onOpenComments: (post: Post) => void;
  onOpenImage: (url: string) => void;
  onOpenQuoteRepost: (post: Post) => void;
  onStartChat: (conversationId: string) => void;
  commentDelta?: { postId: string; delta: number; seq: number } | null;
  repostDelta?: { postId: string; delta: number; seq: number } | null;
}

type SearchTab = 'all' | 'users' | 'posts';

export function SearchPage({
  onOpenProfile,
  onOpenComments,
  onOpenImage,
  onOpenQuoteRepost,
  onStartChat,
  commentDelta,
  repostDelta,
}: SearchPageProps) {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [query, setQuery] = useState('');
  const [tab, setTab] = useState<SearchTab>('all');
  const [users, setUsers] = useState<FollowUser[]>([]);
  const [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(false);
  const [busyFollowId, setBusyFollowId] = useState<string | null>(null);
  const [busyChatId, setBusyChatId] = useState<string | null>(null);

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

  useEffect(() => {
    if (!user) return;
    const trimmed = query.trim();
    if (!trimmed) {
      setUsers([]);
      setPosts([]);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    const timer = window.setTimeout(async () => {
      try {
        const res = await searchGlobal(trimmed, user.id);
        if (!cancelled) {
          setUsers(res.users);
          setPosts(res.posts);
        }
      } catch (err) {
        if (!cancelled) showToast(translateError(err), 'error');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 300);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query, user, showToast]);

  const handleToggleFollow = async (target: FollowUser) => {
    if (!user || busyFollowId) return;
    setBusyFollowId(target.id);
    try {
      const next = await toggleFollowUser(user.id, target.id, target.is_following);
      const updater = (list: FollowUser[]) =>
        list.map((u) => (u.id === target.id ? { ...u, is_following: next } : u));
      setUsers(updater);
    } catch (err) {
      showToast(translateError(err), 'error');
    } finally {
      setBusyFollowId(null);
    }
  };

  const handleChat = async (targetUserId: string) => {
    if (busyChatId) return;
    setBusyChatId(targetUserId);
    try {
      const convId = await getOrCreateDirectConversation(targetUserId);
      onStartChat(convId);
    } catch (err) {
      showToast(translateError(err), 'error');
    } finally {
      setBusyChatId(null);
    }
  };

  const hasQuery = query.trim().length > 0;
  const displayedUsers = users.slice(0, 5);

  return (
    <div className="max-w-3xl mx-auto px-3.5 sm:px-6 py-4 sm:py-7 space-y-5">
      <div>
        <h1 className="text-2xl font-extrabold text-[#141416] dark:text-slate-100">Поиск</h1>
        <p className="text-sm text-neutral-500 dark:text-slate-400 mt-0.5">
          Находите людей по имени или @username и ищите публикации по тексту
        </p>
      </div>

      {/* Поле поиска */}
      <div className="relative">
        <SearchIcon className="w-5 h-5 text-neutral-400 dark:text-slate-500 absolute left-4 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Имя, @username или ключевое слово в посте..."
          className="w-full h-12 pl-12 pr-11 rounded-2xl bg-white dark:bg-slate-900 border border-neutral-200 dark:border-slate-800 text-sm text-[#141416] dark:text-slate-100 placeholder:text-neutral-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-[#FF5238] dark:focus:border-blue-500 focus:ring-2 focus:ring-[#FF5238]/15 dark:focus:ring-blue-500/20"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery('')}
            aria-label="Очистить поиск"
            className="absolute right-3.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg text-neutral-400 hover:text-neutral-700 hover:bg-neutral-100 dark:hover:text-slate-200 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {hasQuery && (
        <div className="inline-flex items-center gap-1 p-1 bg-white dark:bg-slate-900 border border-neutral-200/80 dark:border-slate-800 rounded-xl">
          {(
            [
              { id: 'all', label: `Всё (${users.length + posts.length})` },
              { id: 'users', label: `Люди (${users.length})` },
              { id: 'posts', label: `Публикации (${posts.length})` },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
                tab === item.id
                  ? 'bg-[#FF5238] dark:bg-blue-600 text-white'
                  : 'text-neutral-600 dark:text-slate-300 hover:text-[#141416] dark:hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}

      {!hasQuery ? (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-neutral-200/80 dark:border-slate-800 p-8 sm:p-10 text-center space-y-2.5">
          <div className="w-12 h-12 rounded-2xl bg-[#FFF2EF] dark:bg-blue-500/15 text-[#FF5238] dark:text-blue-400 flex items-center justify-center mx-auto">
            <SearchIcon className="w-6 h-6" />
          </div>
          <h2 className="text-base font-bold text-[#141416] dark:text-slate-100">
            Введите запрос для поиска
          </h2>
          <p className="text-xs sm:text-sm text-neutral-500 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
            Укажите имя, @username или слово из публикации. Показывается до 5 наиболее подходящих людей.
          </p>
        </div>
      ) : loading ? (
        <div className="py-12 flex items-center justify-center gap-2 text-sm text-neutral-500 dark:text-slate-400">
          <Loader2 className="w-5 h-5 animate-spin text-[#FF5238] dark:text-blue-400" />
          <span>Ищем...</span>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Пользователи (максимум 5) */}
          {(tab === 'all' || tab === 'users') && (
            <section className="space-y-3">
              <h2 className="text-sm font-bold text-neutral-600 dark:text-slate-400">
                Пользователи (показано до 5)
              </h2>

              {displayedUsers.length === 0 ? (
                <div className="bg-white dark:bg-slate-900 rounded-2xl border border-neutral-200/80 dark:border-slate-800 p-6 text-center text-sm text-neutral-500 dark:text-slate-400">
                  Пользователи по вашему запросу не найдены
                </div>
              ) : (
                <div className="bg-white dark:bg-slate-900 rounded-2xl border border-neutral-200/80 dark:border-slate-800 divide-y divide-neutral-100 dark:divide-slate-800 overflow-hidden">
                  {displayedUsers.map((person) => (
                    <div
                      key={person.id}
                      className="p-3.5 sm:p-4 flex items-center justify-between gap-3 hover:bg-neutral-50/70 dark:hover:bg-slate-800/50 transition-colors"
                    >
                      <button
                        type="button"
                        onClick={() => onOpenProfile(person.id)}
                        className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                      >
                        <Avatar
                          src={person.avatar_url}
                          name={person.full_name}
                          username={person.username}
                          size="md"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <p className="text-sm font-bold text-[#141416] dark:text-slate-100 truncate">
                              {person.full_name}
                            </p>
                            {person.is_verified && <VerifiedBadge size="xs" />}
                            {person.username && (
                              <span className="text-xs font-mono text-neutral-400 dark:text-slate-500 truncate">
                                @{person.username}
                              </span>
                            )}
                          </div>
                          {person.bio && (
                            <p className="text-xs text-neutral-500 dark:text-slate-400 truncate mt-0.5">
                              {person.bio}
                            </p>
                          )}
                        </div>
                      </button>

                      {user?.id !== person.id && (
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleChat(person.id)}
                            disabled={busyChatId === person.id}
                            aria-label="Написать сообщение"
                            className="w-10 h-10 rounded-xl border border-neutral-200 dark:border-slate-700 text-neutral-600 dark:text-slate-300 hover:text-[#FF5238] dark:hover:text-blue-400 hover:border-[#FF5238]/40 dark:hover:border-blue-500/40 flex items-center justify-center transition-colors cursor-pointer"
                          >
                            {busyChatId === person.id ? (
                              <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                              <MessageCircle className="w-4 h-4" />
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => handleToggleFollow(person)}
                            disabled={busyFollowId === person.id}
                            className={`h-10 px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                              person.is_following
                                ? 'bg-neutral-100 text-neutral-700 hover:bg-neutral-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                                : 'bg-[#FF5238] text-white hover:bg-[#EB3B22] dark:bg-blue-600 dark:hover:bg-blue-500'
                            }`}
                          >
                            {person.is_following ? (
                              <>
                                <UserCheck className="w-3.5 h-3.5" />
                                <span className="hidden sm:inline">Подписка</span>
                              </>
                            ) : (
                              <>
                                <UserPlus className="w-3.5 h-3.5" />
                                <span className="hidden sm:inline">Подписаться</span>
                              </>
                            )}
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* Публикации */}
          {hasQuery && (tab === 'all' || tab === 'posts') && (
            <section className="space-y-3">
              <h2 className="text-sm font-bold text-neutral-600 dark:text-slate-400">Публикации</h2>

              {posts.length === 0 ? (
                <div className="bg-white dark:bg-slate-900 rounded-2xl border border-neutral-200/80 dark:border-slate-800 p-6 text-center text-sm text-neutral-500 dark:text-slate-400">
                  Публикации по вашему запросу не найдены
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
                      onPostUpdated={(updated) =>
                        setPosts((prev) => prev.map((p) => (p.id === updated.id ? updated : p)))
                      }
                      onPostDeleted={(postId) =>
                        setPosts((prev) => prev.filter((p) => p.id !== postId))
                      }
                    />
                  ))}
                </div>
              )}
            </section>
          )}
        </div>
      )}
    </div>
  );
}
