import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Loader2, MessageSquare, Send, Trash2, X } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { createComment, deleteComment, fetchComments } from '../services/postsService';
import type { Comment, Post } from '../types';
import { Avatar } from './Avatar';
import { ConfirmModal } from './ConfirmModal';
import { formatRelativeTime } from '../utils/formatters';
import { translateError } from '../utils/errors';

interface CommentsModalProps {
  post: Post | null;
  onClose: () => void;
  onOpenProfile: (userId: string) => void;
  onCommentsCountChange: (postId: string, delta: number) => void;
}

export function CommentsModal({
  post,
  onClose,
  onOpenProfile,
  onCommentsCountChange,
}: CommentsModalProps) {
  const { user, profile } = useAuth();
  const { showToast } = useToast();

  const [comments, setComments] = useState<Comment[]>([]);
  const [loading, setLoading] = useState(false);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [commentToDelete, setCommentToDelete] = useState<Comment | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!post) {
      setComments([]);
      return;
    }

    let cancelled = false;
    setLoading(true);
    fetchComments(post.id)
      .then((list) => {
        if (!cancelled) setComments(list);
      })
      .catch((err) => {
        if (!cancelled) showToast(translateError(err), 'error');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [post, showToast]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!post || !user || !text.trim()) return;

    setSending(true);
    try {
      const created = await createComment(post.id, user.id, text);
      setComments((prev) => [...prev, created]);
      setText('');
      onCommentsCountChange(post.id, 1);
    } catch (err) {
      showToast(translateError(err), 'error');
    } finally {
      setSending(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!commentToDelete || !user || !post) return;
    setDeleting(true);
    try {
      await deleteComment(commentToDelete.id, user.id);
      setComments((prev) => prev.filter((c) => c.id !== commentToDelete.id));
      onCommentsCountChange(post.id, -1);
      setCommentToDelete(null);
      showToast('Комментарий удалён', 'info');
    } catch (err) {
      showToast(translateError(err), 'error');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <>
      <AnimatePresence>
        {post && (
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
              className="relative z-10 w-full sm:max-w-xl bg-white rounded-t-3xl sm:rounded-3xl border border-neutral-200 shadow-2xl flex flex-col max-h-[88vh]"
            >
              {/* Заголовок */}
              <div className="px-5 py-4 border-b border-neutral-100 flex items-center justify-between">
                <div>
                  <h3 className="text-base font-bold text-[#141416]">Комментарии</h3>
                  <p className="text-xs text-neutral-500 truncate max-w-xs sm:max-w-sm">
                    Публикация {post.author.full_name}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Закрыть комментарии"
                  className="w-9 h-9 rounded-xl text-neutral-400 hover:text-neutral-700 hover:bg-neutral-100 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Список комментариев */}
              <div className="flex-1 overflow-y-auto thin-scrollbar p-5 space-y-4">
                {loading ? (
                  <div className="py-10 flex items-center justify-center text-neutral-400 gap-2 text-sm">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Загрузка комментариев...</span>
                  </div>
                ) : comments.length === 0 ? (
                  <div className="py-10 text-center">
                    <div className="w-11 h-11 rounded-2xl bg-[#FFF2EF] text-[#FF5238] flex items-center justify-center mx-auto mb-3">
                      <MessageSquare className="w-5 h-5" />
                    </div>
                    <p className="text-sm font-semibold text-[#141416]">Комментариев пока нет</p>
                    <p className="text-xs text-neutral-500 mt-1">
                      Будьте первым, кто оставит отклик на эту запись.
                    </p>
                  </div>
                ) : (
                  comments.map((comment) => {
                    const isMine = user?.id === comment.author_id;
                    return (
                      <div key={comment.id} className="flex items-start gap-3 group">
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onOpenProfile(comment.author.id);
                          }}
                          className="cursor-pointer shrink-0"
                        >
                          <Avatar
                            src={comment.author.avatar_url}
                            name={comment.author.full_name}
                            username={comment.author.username}
                            size="sm"
                          />
                        </button>
                        <div className="flex-1 min-w-0 bg-[#F6F6F8] rounded-2xl px-3.5 py-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 min-w-0 text-xs">
                              <button
                                type="button"
                                onClick={() => {
                                  onClose();
                                  onOpenProfile(comment.author.id);
                                }}
                                className="font-bold text-[#141416] hover:text-[#FF5238] truncate cursor-pointer"
                              >
                                {comment.author.full_name}
                              </button>
                              <span className="text-neutral-400" aria-hidden="true">
                                ·
                              </span>
                              <span className="text-neutral-400 whitespace-nowrap">
                                {formatRelativeTime(comment.created_at)}
                              </span>
                            </div>

                            {isMine && (
                              <button
                                type="button"
                                onClick={() => setCommentToDelete(comment)}
                                aria-label="Удалить комментарий"
                                className="text-neutral-400 hover:text-red-600 p-1 rounded-lg transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                          <p className="mt-1 text-sm text-[#141416] whitespace-pre-wrap break-words leading-relaxed">
                            {comment.content}
                          </p>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Поле ввода комментария */}
              {profile && (
                <form
                  onSubmit={handleAdd}
                  className="p-4 border-t border-neutral-100 flex items-center gap-2.5 bg-white rounded-b-3xl"
                >
                  <Avatar
                    src={profile.avatar_url}
                    name={profile.full_name}
                    username={profile.username}
                    size="sm"
                  />
                  <input
                    type="text"
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    placeholder="Напишите комментарий..."
                    maxLength={1000}
                    className="flex-1 h-10 px-4 rounded-xl bg-[#F6F6F8] text-sm text-[#141416] placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-[#FF5238]/20 focus:bg-white border border-transparent focus:border-[#FF5238]"
                  />
                  <button
                    type="submit"
                    disabled={sending || !text.trim()}
                    aria-label="Отправить комментарий"
                    className="h-10 px-3.5 rounded-xl bg-[#FF5238] hover:bg-[#EB3B22] text-white font-semibold text-sm flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50 shrink-0"
                  >
                    {sending ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Send className="w-4 h-4" />
                    )}
                  </button>
                </form>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <ConfirmModal
        open={Boolean(commentToDelete)}
        title="Удалить комментарий?"
        description="Комментарий будет удалён без возможности восстановления."
        confirmLabel="Удалить"
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setCommentToDelete(null)}
      />
    </>
  );
}
