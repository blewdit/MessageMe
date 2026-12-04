import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Check,
  Heart,
  Loader2,
  MessageCircle,
  MoreHorizontal,
  Pencil,
  Repeat2,
  Share2,
  Trash2,
  X,
} from 'lucide-react';
import { resolveMediaUrl } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { createPost, deletePost, togglePostLike, updatePost } from '../services/postsService';
import type { Post } from '../types';
import { Avatar } from './Avatar';
import { AudioPlayer } from './AudioPlayer';
import { ConfirmModal } from './ConfirmModal';
import { VerifiedBadge } from './VerifiedBadge';
import { formatFullDateTime, formatRelativeTime } from '../utils/formatters';
import { translateError } from '../utils/errors';
import { isSafeHttpUrl } from '../utils/validators';

interface PostCardProps {
  post: Post;
  onOpenProfile: (userId: string) => void;
  onOpenComments: (post: Post) => void;
  onOpenImage: (url: string) => void;
  onOpenQuoteRepost?: (post: Post) => void;
  onRepostCreated?: (repost: Post) => void;
  onPostUpdated: (post: Post) => void;
  onPostDeleted: (postId: string) => void;
}

export function PostCard({
  post,
  onOpenProfile,
  onOpenComments,
  onOpenImage,
  onOpenQuoteRepost,
  onRepostCreated,
  onPostUpdated,
  onPostDeleted,
}: PostCardProps) {
  const { user, profile } = useAuth();
  const { showToast } = useToast();

  const [menuOpen, setMenuOpen] = useState(false);
  const [repostMenuOpen, setRepostMenuOpen] = useState(false);
  const [reposting, setReposting] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editText, setEditText] = useState(post.content);
  const [savingEdit, setSavingEdit] = useState(false);

  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [likePending, setLikePending] = useState(false);

  const isOwner = user?.id === post.author_id;
  const isAdmin = profile?.role === 'admin';
  const canDelete = isOwner || isAdmin;

  const isEdited =
    new Date(post.updated_at).getTime() - new Date(post.created_at).getTime() > 5000;
  const resolvedImageUrl = resolveMediaUrl(post.image_url);
  const safeImageUrl = isSafeHttpUrl(resolvedImageUrl) ? resolvedImageUrl : null;

  const embeddedImage = resolveMediaUrl(post.repost_of?.image_url);
  const safeEmbeddedImage = isSafeHttpUrl(embeddedImage) ? embeddedImage : null;

  const handleToggleLike = async () => {
    if (!user || likePending) return;
    setLikePending(true);

    const prevLiked = post.liked_by_me;
    const prevCount = post.likes_count;

    onPostUpdated({
      ...post,
      liked_by_me: !prevLiked,
      likes_count: Math.max(0, prevCount + (prevLiked ? -1 : 1)),
    });

    try {
      await togglePostLike(post.id, user.id, prevLiked);
    } catch (err) {
      onPostUpdated({
        ...post,
        liked_by_me: prevLiked,
        likes_count: prevCount,
      });
      showToast(translateError(err), 'error');
    } finally {
      setLikePending(false);
    }
  };

  const handleInstantRepost = async () => {
    if (!user || reposting) return;
    setRepostMenuOpen(false);
    setReposting(true);
    try {
      const rootPostId = post.repost_of?.id || post.id;
      const created = await createPost({
        authorId: user.id,
        content: '',
        repostOfId: rootPostId,
      });
      onPostUpdated({ ...post, reposts_count: post.reposts_count + 1 });
      onRepostCreated?.(created);
      showToast('Репост опубликован в вашей ленте', 'success');
    } catch (err) {
      showToast(translateError(err), 'error');
    } finally {
      setReposting(false);
    }
  };

  const handleSaveEdit = async () => {
    if (!user) return;
    if (!editText.trim()) {
      showToast('Текст публикации не может быть пустым', 'error');
      return;
    }

    setSavingEdit(true);
    try {
      const updated = await updatePost({
        postId: post.id,
        authorId: user.id,
        content: editText,
      });
      onPostUpdated(updated);
      setEditing(false);
      showToast('Публикация обновлена', 'success');
    } catch (err) {
      showToast(translateError(err), 'error');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDelete = async () => {
    if (!user) return;
    setDeleting(true);
    try {
      if (isOwner) {
        await deletePost(post.id, user.id);
      } else {
        // Админ-удаление через RLS
        const { adminDeletePost } = await import('../services/adminService');
        await adminDeletePost(post.id);
      }
      setConfirmDeleteOpen(false);
      onPostDeleted(post.id);
      showToast('Публикация удалена', 'info');
    } catch (err) {
      showToast(translateError(err), 'error');
    } finally {
      setDeleting(false);
    }
  };

  const handleShare = async () => {
    const shareUrl = `${window.location.origin}/?post=${post.id}`;
    try {
      if (navigator.share) {
        await navigator.share({
          title: `${post.author.full_name} в MessageMe`,
          text: post.content.slice(0, 120),
          url: shareUrl,
        });
        return;
      }
      await navigator.clipboard.writeText(shareUrl);
      showToast('Ссылка на публикацию скопирована', 'success');
    } catch {
      try {
        await navigator.clipboard.writeText(shareUrl);
        showToast('Ссылка на публикацию скопирована', 'success');
      } catch {
        showToast('Не удалось скопировать ссылку', 'error');
      }
    }
  };

  return (
    <>
      <motion.article
        initial={{ opacity: 0, y: 14, scale: 0.99 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        whileHover={{ y: -2 }}
        transition={{ type: 'spring', stiffness: 360, damping: 28 }}
        className="bg-white dark:bg-slate-900 rounded-2xl border border-neutral-200/80 dark:border-slate-800/90 p-4 sm:p-5 shadow-2xs hover:shadow-md hover:shadow-black/4 dark:hover:shadow-blue-950/30 hover:border-neutral-300/80 dark:hover:border-slate-700 transition-all"
      >
        {post.repost_of_id && (
          <div className="mb-2.5 flex items-center gap-1.5 text-xs font-medium text-neutral-500 dark:text-slate-400">
            <Repeat2 className="w-3.5 h-3.5 text-[#FF5238] dark:text-blue-400" />
            <span>Репост</span>
          </div>
        )}

        {/* Шапка карточки */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => onOpenProfile(post.author.id)}
              className="cursor-pointer shrink-0"
            >
              <Avatar
                src={post.author.avatar_url}
                name={post.author.full_name}
                username={post.author.username}
                frame={post.author.active_frame}
                size="md"
              />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <button
                  type="button"
                  onClick={() => onOpenProfile(post.author.id)}
                  className="text-sm font-bold text-[#141416] dark:text-slate-100 hover:text-[#FF5238] dark:hover:text-blue-400 transition-colors truncate cursor-pointer"
                >
                  {post.author.full_name}
                </button>
                {post.author.is_verified && <VerifiedBadge size="xs" />}
                {post.author.username && (
                  <span className="text-xs font-mono text-neutral-500 dark:text-slate-400 truncate">
                    @{post.author.username}
                  </span>
                )}
              </div>
              <div
                className="flex items-center gap-1.5 text-xs text-neutral-400 dark:text-slate-500 mt-0.5"
                title={formatFullDateTime(post.created_at)}
              >
                <span>{formatRelativeTime(post.created_at)}</span>
                {isEdited && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>изменено</span>
                  </>
                )}
              </div>
            </div>
          </div>

          {canDelete && (
            <div className="relative">
              <button
                type="button"
                onClick={() => setMenuOpen((v) => !v)}
                aria-label="Действия с публикацией"
                className="w-9 h-9 rounded-xl text-neutral-400 hover:text-[#141416] dark:hover:text-slate-200 hover:bg-neutral-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors cursor-pointer"
              >
                <MoreHorizontal className="w-4 h-4" />
              </button>

              <AnimatePresence>
                {menuOpen && (
                  <>
                    <div className="fixed inset-0 z-10" onClick={() => setMenuOpen(false)} />
                    <motion.div
                      initial={{ opacity: 0, scale: 0.92, y: -4 }}
                      animate={{ opacity: 1, scale: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.92, y: -4 }}
                      transition={{ type: 'spring', stiffness: 460, damping: 32 }}
                      className="absolute right-0 mt-1 w-48 origin-top-right rounded-xl bg-white dark:bg-slate-900 border border-neutral-200 dark:border-slate-700 shadow-lg py-1 z-20"
                    >
                      {isOwner && (
                        <button
                          type="button"
                          onClick={() => {
                            setMenuOpen(false);
                            setEditText(post.content);
                            setEditing(true);
                          }}
                          className="w-full px-3.5 py-2.5 text-left text-xs font-medium text-neutral-700 dark:text-slate-200 hover:bg-neutral-50 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          Редактировать
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          setConfirmDeleteOpen(true);
                        }}
                        className="w-full px-3.5 py-2.5 text-left text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 flex items-center gap-2 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        {isOwner ? 'Удалить' : 'Удалить (модерация)'}
                      </button>
                    </motion.div>
                  </>
                )}
              </AnimatePresence>
            </div>
          )}
        </div>

        {/* Контент или форма редактирования */}
        {editing ? (
          <div className="mt-3.5 space-y-2.5">
            <textarea
              value={editText}
              onChange={(e) => setEditText(e.target.value)}
              maxLength={2000}
              rows={3}
              className="w-full p-3 rounded-xl border border-neutral-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-[#141416] dark:text-slate-100 focus:outline-none focus:border-[#FF5238] dark:focus:border-blue-500 focus:ring-2 focus:ring-[#FF5238]/15 dark:focus:ring-blue-500/20 resize-none"
            />
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditing(false)}
                disabled={savingEdit}
                className="h-9 px-3 rounded-lg text-xs font-medium text-neutral-600 dark:text-slate-300 bg-neutral-100 dark:bg-slate-800 hover:bg-neutral-200 dark:hover:bg-slate-700 inline-flex items-center gap-1 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                Отмена
              </button>
              <button
                type="button"
                onClick={handleSaveEdit}
                disabled={savingEdit || !editText.trim()}
                className="h-9 px-3 rounded-lg text-xs font-semibold text-white bg-[#FF5238] dark:bg-blue-600 hover:opacity-95 inline-flex items-center gap-1 cursor-pointer disabled:opacity-60"
              >
                {savingEdit ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Check className="w-3.5 h-3.5" />
                )}
                Сохранить
              </button>
            </div>
          </div>
        ) : (
          post.content && (
            <p className="mt-3.5 text-[15px] text-[#141416] dark:text-slate-100 whitespace-pre-wrap break-words leading-relaxed">
              {post.content}
            </p>
          )
        )}

        {/* Изображение */}
        {safeImageUrl && (
          <button
            type="button"
            onClick={() => onOpenImage(safeImageUrl)}
            className="mt-3.5 block w-full rounded-xl overflow-hidden border border-neutral-200/80 dark:border-slate-800 bg-neutral-50 dark:bg-slate-800 cursor-zoom-in"
          >
            <img
              src={safeImageUrl}
              alt="Изображение к публикации"
              referrerPolicy="no-referrer"
              loading="lazy"
              className="w-full max-h-[460px] object-cover hover:scale-[1.01] transition-transform duration-200"
            />
          </button>
        )}

        {/* MP3 Аудио */}
        {post.audio_url && (
          <div className="mt-3.5">
            <AudioPlayer src={post.audio_url} title={post.audio_title} />
          </div>
        )}

        {/* Встроенная оригинальная публикация при репосте */}
        {post.repost_of && (
          <div className="mt-3.5 rounded-2xl border border-neutral-200 dark:border-slate-700/80 bg-[#FAFAFB] dark:bg-slate-800/45 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => onOpenProfile(post.repost_of!.author.id)}
                className="flex items-center gap-2 min-w-0 cursor-pointer group"
              >
                <Avatar
                  src={post.repost_of.author.avatar_url}
                  name={post.repost_of.author.full_name}
                  username={post.repost_of.author.username}
                  size="xs"
                />
                <span className="text-xs font-bold text-[#141416] dark:text-slate-100 group-hover:text-[#FF5238] dark:group-hover:text-blue-400 truncate">
                  {post.repost_of.author.full_name}
                </span>
                {post.repost_of.author.username && (
                  <span className="text-xs font-mono text-neutral-400 dark:text-slate-400 truncate">
                    @{post.repost_of.author.username}
                  </span>
                )}
              </button>
              <span className="text-[11px] text-neutral-400 dark:text-slate-500 shrink-0">
                {formatRelativeTime(post.repost_of.created_at)}
              </span>
            </div>

            {post.repost_of.content && (
              <p className="text-sm text-neutral-700 dark:text-slate-200 whitespace-pre-wrap break-words leading-relaxed">
                {post.repost_of.content}
              </p>
            )}

            {safeEmbeddedImage && (
              <button
                type="button"
                onClick={() => onOpenImage(safeEmbeddedImage)}
                className="block w-full rounded-xl overflow-hidden border border-neutral-200/80 dark:border-slate-700 cursor-zoom-in"
              >
                <img
                  src={safeEmbeddedImage}
                  alt="Изображение репоста"
                  referrerPolicy="no-referrer"
                  className="w-full max-h-72 object-cover"
                />
              </button>
            )}

            {post.repost_of.audio_url && (
              <AudioPlayer
                src={post.repost_of.audio_url}
                title={post.repost_of.audio_title}
              />
            )}
          </div>
        )}

        {/* Действия */}
        <div className="mt-4 pt-3 border-t border-neutral-100 dark:border-slate-800 flex items-center justify-between gap-1">
          <div className="flex items-center gap-1 sm:gap-2">
            <motion.button
              whileHover={{ scale: 1.04 }}
              whileTap={{ scale: 0.9 }}
              type="button"
              onClick={handleToggleLike}
              disabled={likePending}
              aria-label={post.liked_by_me ? 'Убрать лайк' : 'Поставить лайк'}
              className={`relative min-h-[40px] px-2.5 sm:px-3 rounded-xl inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium transition-colors cursor-pointer tabular-nums ${
                post.liked_by_me
                  ? 'bg-[#FFF2EF] dark:bg-blue-950/75 text-[#FF5238] dark:text-blue-400 font-semibold'
                  : 'text-neutral-600 dark:text-slate-400 hover:bg-neutral-100 dark:hover:bg-slate-800 hover:text-[#141416] dark:hover:text-slate-100'
              }`}
            >
              <span className="relative inline-flex items-center justify-center">
                <motion.span
                  animate={
                    post.liked_by_me
                      ? { scale: [1, 1.42, 0.9, 1], rotate: [0, -10, 8, 0] }
                      : { scale: 1, rotate: 0 }
                  }
                  transition={{ duration: 0.36, ease: [0.16, 1, 0.3, 1] }}
                  className="inline-flex"
                >
                  <Heart
                    className={`w-4 h-4 ${
                      post.liked_by_me
                        ? 'fill-[#FF5238] text-[#FF5238] dark:fill-blue-400 dark:text-blue-400'
                        : ''
                    }`}
                  />
                </motion.span>
                <AnimatePresence>
                  {post.liked_by_me && (
                    <motion.span
                      key={`ring-${post.likes_count}`}
                      initial={{ scale: 0.5, opacity: 0.85 }}
                      animate={{ scale: 2.1, opacity: 0 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.42, ease: 'easeOut' }}
                      className="pointer-events-none absolute inset-0 rounded-full border-2 border-[#FF5238] dark:border-blue-400"
                    />
                  )}
                </AnimatePresence>
              </span>
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.span
                  key={post.likes_count}
                  initial={{ opacity: 0, y: -5 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 5 }}
                  transition={{ duration: 0.15 }}
                >
                  {post.likes_count}
                </motion.span>
              </AnimatePresence>
            </motion.button>

            <motion.button
              whileHover={{ scale: 1.04 }}
              whileTap={{ scale: 0.92 }}
              type="button"
              onClick={() => onOpenComments(post)}
              className="min-h-[40px] px-2.5 sm:px-3 rounded-xl inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium text-neutral-600 dark:text-slate-400 hover:bg-neutral-100 dark:hover:bg-slate-800 hover:text-[#141416] dark:hover:text-slate-100 transition-colors cursor-pointer tabular-nums"
            >
              <MessageCircle className="w-4 h-4" />
              <span>{post.comments_count}</span>
            </motion.button>

            <div className="relative">
              <motion.button
                whileHover={{ scale: 1.04 }}
                whileTap={{ scale: 0.92 }}
                type="button"
                onClick={() => setRepostMenuOpen((v) => !v)}
                disabled={reposting}
                aria-label="Репост"
                className="min-h-[40px] px-2.5 sm:px-3 rounded-xl inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium text-neutral-600 dark:text-slate-400 hover:bg-neutral-100 dark:hover:bg-slate-800 hover:text-[#141416] dark:hover:text-slate-100 transition-colors cursor-pointer tabular-nums"
              >
                {reposting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <motion.span
                    animate={{ rotate: repostMenuOpen ? 180 : 0 }}
                    transition={{ type: 'spring', stiffness: 360, damping: 24 }}
                    className="inline-flex"
                  >
                    <Repeat2 className="w-4 h-4" />
                  </motion.span>
                )}
                <span>{post.reposts_count}</span>
              </motion.button>

              <AnimatePresence>
                {repostMenuOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-10"
                      onClick={() => setRepostMenuOpen(false)}
                    />
                    <motion.div
                      initial={{ opacity: 0, scale: 0.9, y: 6 }}
                      animate={{ opacity: 1, scale: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.9, y: 6 }}
                      transition={{ type: 'spring', stiffness: 460, damping: 32 }}
                      className="absolute left-0 bottom-11 w-52 origin-bottom-left rounded-xl bg-white dark:bg-slate-900 border border-neutral-200 dark:border-slate-700 shadow-xl py-1 z-20"
                    >
                      <button
                        type="button"
                        onClick={handleInstantRepost}
                        className="w-full px-3.5 py-2.5 text-left text-xs font-semibold text-[#141416] dark:text-slate-100 hover:bg-neutral-50 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
                      >
                        <Repeat2 className="w-3.5 h-3.5 text-[#FF5238] dark:text-blue-400" />
                        Репостнуть в ленту
                      </button>
                      {onOpenQuoteRepost && (
                        <button
                          type="button"
                          onClick={() => {
                            setRepostMenuOpen(false);
                            onOpenQuoteRepost(post);
                          }}
                          className="w-full px-3.5 py-2.5 text-left text-xs font-semibold text-[#141416] dark:text-slate-100 hover:bg-neutral-50 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5 text-[#FF5238] dark:text-blue-400" />
                          С комментарием
                        </button>
                      )}
                    </motion.div>
                  </>
                )}
              </AnimatePresence>
            </div>
          </div>

          <motion.button
            whileTap={{ scale: 0.94 }}
            type="button"
            onClick={handleShare}
            className="min-h-[40px] px-2.5 sm:px-3 rounded-xl inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium text-neutral-500 dark:text-slate-400 hover:bg-neutral-100 dark:hover:bg-slate-800 hover:text-[#141416] dark:hover:text-slate-100 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Share2 className="w-4 h-4" />
            <span className="hidden sm:inline">Поделиться</span>
          </motion.button>
        </div>
      </motion.article>

      <ConfirmModal
        open={confirmDeleteOpen}
        title="Удалить публикацию?"
        description="Запись, её лайки и комментарии будут удалены без возможности восстановления."
        confirmLabel="Удалить"
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setConfirmDeleteOpen(false)}
      />
    </>
  );
}
