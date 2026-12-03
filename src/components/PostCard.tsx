import { useState } from 'react';
import {
  Check,
  Heart,
  Loader2,
  MessageCircle,
  MoreHorizontal,
  Pencil,
  Share2,
  Trash2,
  X,
} from 'lucide-react';
import { resolveMediaUrl } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { deletePost, togglePostLike, updatePost } from '../services/postsService';
import type { Post } from '../types';
import { Avatar } from './Avatar';
import { ConfirmModal } from './ConfirmModal';
import { formatFullDateTime, formatRelativeTime } from '../utils/formatters';
import { translateError } from '../utils/errors';
import { isSafeHttpUrl } from '../utils/validators';

interface PostCardProps {
  post: Post;
  onOpenProfile: (userId: string) => void;
  onOpenComments: (post: Post) => void;
  onOpenImage: (url: string) => void;
  onPostUpdated: (post: Post) => void;
  onPostDeleted: (postId: string) => void;
}

export function PostCard({
  post,
  onOpenProfile,
  onOpenComments,
  onOpenImage,
  onPostUpdated,
  onPostDeleted,
}: PostCardProps) {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [menuOpen, setMenuOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editText, setEditText] = useState(post.content);
  const [savingEdit, setSavingEdit] = useState(false);

  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [likePending, setLikePending] = useState(false);

  const isOwner = user?.id === post.author_id;
  const isEdited =
    new Date(post.updated_at).getTime() - new Date(post.created_at).getTime() > 5000;
  const resolvedImageUrl = resolveMediaUrl(post.image_url);
  const safeImageUrl = isSafeHttpUrl(resolvedImageUrl) ? resolvedImageUrl : null;

  const handleToggleLike = async () => {
    if (!user || likePending) return;
    setLikePending(true);

    const prevLiked = post.liked_by_me;
    const prevCount = post.likes_count;

    // Оптимистичное обновление счётчика
    onPostUpdated({
      ...post,
      liked_by_me: !prevLiked,
      likes_count: Math.max(0, prevCount + (prevLiked ? -1 : 1)),
    });

    try {
      await togglePostLike(post.id, user.id, prevLiked);
    } catch (err) {
      // Откат при ошибке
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
      await deletePost(post.id, user.id);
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
      <article className="bg-white rounded-2xl border border-neutral-200/80 p-4 sm:p-5 transition-colors hover:border-neutral-300/80">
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
                size="md"
              />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <button
                  type="button"
                  onClick={() => onOpenProfile(post.author.id)}
                  className="text-sm font-bold text-[#141416] hover:text-[#FF5238] transition-colors truncate cursor-pointer"
                >
                  {post.author.full_name}
                </button>
                {post.author.username && (
                  <span className="text-xs font-mono text-neutral-500 truncate">
                    @{post.author.username}
                  </span>
                )}
              </div>
              <div
                className="flex items-center gap-1.5 text-xs text-neutral-400 mt-0.5"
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

          {isOwner && (
            <div className="relative">
              <button
                type="button"
                onClick={() => setMenuOpen((v) => !v)}
                aria-label="Действия с публикацией"
                className="w-8 h-8 rounded-xl text-neutral-400 hover:text-[#141416] hover:bg-neutral-100 flex items-center justify-center transition-colors cursor-pointer"
              >
                <MoreHorizontal className="w-4 h-4" />
              </button>

              {menuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-10"
                    onClick={() => setMenuOpen(false)}
                  />
                  <div className="absolute right-0 mt-1 w-44 rounded-xl bg-white border border-neutral-200 shadow-lg py-1 z-20">
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        setEditText(post.content);
                        setEditing(true);
                      }}
                      className="w-full px-3.5 py-2 text-left text-xs font-medium text-neutral-700 hover:bg-neutral-50 flex items-center gap-2 cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      Редактировать
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        setConfirmDeleteOpen(true);
                      }}
                      className="w-full px-3.5 py-2 text-left text-xs font-medium text-red-600 hover:bg-red-50 flex items-center gap-2 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Удалить
                    </button>
                  </div>
                </>
              )}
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
              className="w-full p-3 rounded-xl border border-neutral-200 text-sm text-[#141416] focus:outline-none focus:border-[#FF5238] focus:ring-2 focus:ring-[#FF5238]/15 resize-none"
            />
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditing(false)}
                disabled={savingEdit}
                className="h-8 px-3 rounded-lg text-xs font-medium text-neutral-600 bg-neutral-100 hover:bg-neutral-200 inline-flex items-center gap-1 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                Отмена
              </button>
              <button
                type="button"
                onClick={handleSaveEdit}
                disabled={savingEdit || !editText.trim()}
                className="h-8 px-3 rounded-lg text-xs font-semibold text-white bg-[#FF5238] hover:bg-[#EB3B22] inline-flex items-center gap-1 cursor-pointer disabled:opacity-60"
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
            <p className="mt-3.5 text-[15px] text-[#141416] whitespace-pre-wrap break-words leading-relaxed">
              {post.content}
            </p>
          )
        )}

        {/* Изображение */}
        {safeImageUrl && (
          <button
            type="button"
            onClick={() => onOpenImage(safeImageUrl)}
            className="mt-3.5 block w-full rounded-xl overflow-hidden border border-neutral-200/80 bg-neutral-50 cursor-zoom-in"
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

        {/* Действия */}
        <div className="mt-4 pt-3 border-t border-neutral-100 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1 sm:gap-2">
            <button
              type="button"
              onClick={handleToggleLike}
              disabled={likePending}
              aria-label={post.liked_by_me ? 'Убрать лайк' : 'Поставить лайк'}
              className={`h-9 px-3 rounded-xl inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium transition-colors cursor-pointer tabular-nums ${
                post.liked_by_me
                  ? 'bg-[#FFF2EF] text-[#FF5238] font-semibold'
                  : 'text-neutral-600 hover:bg-neutral-100 hover:text-[#141416]'
              }`}
            >
              <Heart
                className={`w-4 h-4 transition-transform active:scale-125 ${
                  post.liked_by_me ? 'fill-[#FF5238] text-[#FF5238]' : ''
                }`}
              />
              <span>{post.likes_count}</span>
            </button>

            <button
              type="button"
              onClick={() => onOpenComments(post)}
              className="h-9 px-3 rounded-xl inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium text-neutral-600 hover:bg-neutral-100 hover:text-[#141416] transition-colors cursor-pointer tabular-nums"
            >
              <MessageCircle className="w-4 h-4" />
              <span>{post.comments_count}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={handleShare}
            className="h-9 px-3 rounded-xl inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium text-neutral-500 hover:bg-neutral-100 hover:text-[#141416] transition-colors cursor-pointer whitespace-nowrap"
          >
            <Share2 className="w-4 h-4" />
            <span className="hidden sm:inline">Поделиться</span>
          </button>
        </div>
      </article>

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
