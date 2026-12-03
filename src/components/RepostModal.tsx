import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Loader2, Repeat2, X } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { createPost } from '../services/postsService';
import type { Post } from '../types';
import { Avatar } from './Avatar';
import { translateError } from '../utils/errors';

interface RepostModalProps {
  post: Post | null;
  onClose: () => void;
  onCreated: (repost: Post) => void;
}

export function RepostModal({ post, onClose, onCreated }: RepostModalProps) {
  const { user, profile } = useAuth();
  const { showToast } = useToast();

  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!post || !user) return;
    setSubmitting(true);
    try {
      const rootPostId = post.repost_of?.id || post.id;
      const created = await createPost({
        authorId: user.id,
        content: comment,
        repostOfId: rootPostId,
      });
      setComment('');
      onCreated(created);
      showToast('Публикация репостнута в вашу ленту', 'success');
      onClose();
    } catch (err) {
      showToast(translateError(err), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const targetAuthor = post?.repost_of?.author || post?.author;
  const targetContent = post?.repost_of?.content ?? post?.content ?? '';

  return (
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
            className="fixed inset-0 bg-black/50 backdrop-blur-[2px]"
          />

          <motion.div
            initial={{ opacity: 0, y: 16, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.98 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 w-full sm:max-w-lg bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-3xl border border-neutral-200 dark:border-slate-800 shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-neutral-100 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Repeat2 className="w-4 h-4 text-[#FF5238] dark:text-blue-400" />
                <h2 className="text-base font-bold text-[#141416] dark:text-slate-100">
                  Репост публикации
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Закрыть"
                className="w-9 h-9 rounded-xl text-neutral-400 hover:text-neutral-700 dark:hover:text-slate-200 hover:bg-neutral-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-5 space-y-4">
              {profile && (
                <div className="flex items-start gap-3">
                  <Avatar
                    src={profile.avatar_url}
                    name={profile.full_name}
                    username={profile.username}
                    size="sm"
                  />
                  <textarea
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    placeholder="Добавьте свой комментарий (необязательно)..."
                    maxLength={2000}
                    rows={3}
                    autoFocus
                    className="flex-1 text-sm text-[#141416] dark:text-slate-100 placeholder:text-neutral-400 dark:placeholder:text-slate-500 bg-transparent resize-none focus:outline-none leading-relaxed"
                  />
                </div>
              )}

              {targetAuthor && (
                <div className="rounded-2xl border border-neutral-200 dark:border-slate-800 bg-[#FAFAFB] dark:bg-slate-800/50 p-3.5">
                  <div className="flex items-center gap-2">
                    <Avatar
                      src={targetAuthor.avatar_url}
                      name={targetAuthor.full_name}
                      username={targetAuthor.username}
                      size="xs"
                    />
                    <span className="text-xs font-bold text-[#141416] dark:text-slate-100 truncate">
                      {targetAuthor.full_name}
                    </span>
                    {targetAuthor.username && (
                      <span className="text-xs font-mono text-neutral-400 dark:text-slate-400 truncate">
                        @{targetAuthor.username}
                      </span>
                    )}
                  </div>
                  {targetContent && (
                    <p className="mt-2 text-xs text-neutral-600 dark:text-slate-300 line-clamp-3 whitespace-pre-wrap">
                      {targetContent}
                    </p>
                  )}
                </div>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="h-10 px-4 rounded-xl text-sm font-medium text-neutral-700 dark:text-slate-300 bg-neutral-100 dark:bg-slate-800 hover:bg-neutral-200 dark:hover:bg-slate-700 cursor-pointer"
                >
                  Отмена
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="h-10 px-5 rounded-xl bg-gradient-to-r from-[#FF5238] to-[#FF7A2F] dark:from-blue-600 dark:to-blue-500 hover:opacity-95 text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  {submitting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Repeat2 className="w-4 h-4" />
                  )}
                  <span>Репостнуть</span>
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
