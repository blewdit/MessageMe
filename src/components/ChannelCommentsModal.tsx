import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Loader2, Lock, MessageSquare, Send, Trash2, X } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import {
  createChannelComment,
  deleteChannelComment,
  fetchChannelComments,
} from '../services/channelsService';
import type { Channel, ChannelPost, ChannelPostComment } from '../types';
import { Avatar } from './Avatar';
import { ConfirmModal } from './ConfirmModal';
import { translateError } from '../utils/errors';
import { formatRelativeTime } from '../utils/formatters';

interface ChannelCommentsModalProps {
  post: ChannelPost | null;
  channel: Channel | null;
  onClose: () => void;
  onOpenProfile: (userId: string) => void;
  onCommentsCountChange: (postId: string, delta: number) => void;
}

export function ChannelCommentsModal({
  post,
  channel,
  onClose,
  onOpenProfile,
  onCommentsCountChange,
}: ChannelCommentsModalProps) {
  const { user, profile } = useAuth();
  const { showToast } = useToast();

  const [comments, setComments] = useState<ChannelPostComment[]>([]);
  const [loading, setLoading] = useState(false);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [commentToDelete, setCommentToDelete] = useState<ChannelPostComment | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!post) {
      setComments([]);
      return;
    }

    let cancelled = false;
    setLoading(true);
    fetchChannelComments(post.id)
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
    if (!post || !user || !text.trim() || sending) return;

    setSending(true);
    try {
      const created = await createChannelComment(post.id, user.id, text);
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
    if (!commentToDelete || !post || deleting) return;
    setDeleting(true);
    try {
      await deleteChannelComment(commentToDelete.id);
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

  const canComment = channel?.allow_comments !== false;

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
              className="relative z-10 w-full sm:max-w-xl bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col max-h-[88dvh]"
            >
              <div className="sm:hidden w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto mt-2.5 shrink-0" />
              <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                    Обсуждение записи
                  </h3>
                  {channel && (
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-xs sm:max-w-sm">
                      {channel.title}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Закрыть комментарии"
                  className="w-10 h-10 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-200 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto thin-scrollbar p-4 sm:p-5 space-y-4">
                {loading ? (
                  <div className="py-10 flex items-center justify-center text-neutral-400 dark:text-slate-500 gap-2 text-sm">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Загрузка комментариев...</span>
                  </div>
                ) : comments.length === 0 ? (
                  <div className="py-10 text-center">
                    <div className="w-11 h-11 rounded-2xl bg-[#FFF2EF] dark:bg-blue-500/15 text-[#FF5238] dark:text-blue-400 flex items-center justify-center mx-auto mb-3">
                      <MessageSquare className="w-5 h-5" />
                    </div>
                    <p className="text-sm font-semibold text-[#141416] dark:text-slate-100">
                      Комментариев пока нет
                    </p>
                    <p className="text-xs text-neutral-500 dark:text-slate-400 mt-1">
                      {canComment
                        ? 'Оставьте первый комментарий под записью канала.'
                        : 'Автор отключил комментарии в этом канале.'}
                    </p>
                  </div>
                ) : (
                  comments.map((comment) => {
                    const canDelete =
                      user?.id === comment.author_id ||
                      user?.id === channel?.owner_id ||
                      profile?.role === 'admin';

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
                        <div className="flex-1 min-w-0 bg-[#F6F6F8] dark:bg-slate-800/80 rounded-2xl px-3.5 py-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 min-w-0 text-xs">
                              <button
                                type="button"
                                onClick={() => {
                                  onClose();
                                  onOpenProfile(comment.author.id);
                                }}
                                className="font-bold text-[#141416] dark:text-slate-100 hover:text-[#FF5238] dark:hover:text-blue-400 truncate cursor-pointer"
                              >
                                {comment.author.full_name}
                              </button>
                              <span className="text-neutral-400 dark:text-slate-500" aria-hidden="true">
                                ·
                              </span>
                              <span className="text-neutral-400 dark:text-slate-500 whitespace-nowrap">
                                {formatRelativeTime(comment.created_at)}
                              </span>
                            </div>

                            {canDelete && (
                              <button
                                type="button"
                                onClick={() => setCommentToDelete(comment)}
                                aria-label="Удалить комментарий"
                                className="text-neutral-400 dark:text-slate-500 hover:text-red-600 dark:hover:text-red-400 p-1 rounded-lg transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                          <p className="mt-1 text-sm text-[#141416] dark:text-slate-200 whitespace-pre-wrap break-words leading-relaxed">
                            {comment.content}
                          </p>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {profile && canComment ? (
                <form
                  onSubmit={handleAdd}
                  className="p-4 border-t border-neutral-100 dark:border-slate-800 flex items-center gap-2.5 bg-white dark:bg-slate-900 rounded-b-3xl pb-[max(1rem,env(safe-area-inset-bottom))]"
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
                    className="flex-1 h-11 px-4 rounded-xl bg-[#F6F6F8] dark:bg-slate-800 text-sm text-[#141416] dark:text-slate-100 placeholder:text-neutral-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#FF5238]/20 dark:focus:ring-blue-500/25 focus:bg-white dark:focus:bg-slate-900 border border-transparent focus:border-[#FF5238] dark:focus:border-blue-500"
                  />
                  <button
                    type="submit"
                    disabled={sending || !text.trim()}
                    aria-label="Отправить комментарий"
                    className="h-11 px-4 rounded-xl bg-[#FF5238] hover:bg-[#E03521] dark:bg-blue-600 dark:hover:bg-blue-500 text-white font-semibold text-sm flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50 shrink-0"
                  >
                    {sending ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Send className="w-4 h-4" />
                    )}
                  </button>
                </form>
              ) : (
                <div className="px-5 py-3.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-center gap-2 text-xs text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-900/80 pb-[max(0.875rem,env(safe-area-inset-bottom))]">
                  <Lock className="w-3.5 h-3.5" />
                  <span>Автор канала отключил комментарии к публикациям</span>
                </div>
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
