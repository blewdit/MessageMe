import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Loader2, UserCheck, UserPlus, Users, X } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { fetchFollowList, toggleFollowUser } from '../services/followsService';
import type { FollowUser } from '../types';
import { Avatar } from './Avatar';
import { translateError } from '../utils/errors';

interface FollowListModalProps {
  open: boolean;
  targetUserId: string;
  mode: 'followers' | 'following';
  onClose: () => void;
  onOpenProfile: (userId: string) => void;
  onFollowChanged?: () => void;
}

export function FollowListModal({
  open,
  targetUserId,
  mode,
  onClose,
  onOpenProfile,
  onFollowChanged,
}: FollowListModalProps) {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [items, setItems] = useState<FollowUser[]>([]);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !user) return;
    let cancelled = false;
    setLoading(true);
    fetchFollowList(targetUserId, user.id, mode)
      .then((list) => {
        if (!cancelled) setItems(list);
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
  }, [open, targetUserId, user, mode, showToast]);

  const handleToggle = async (target: FollowUser) => {
    if (!user || busyId) return;
    setBusyId(target.id);
    try {
      const next = await toggleFollowUser(user.id, target.id, target.is_following);
      setItems((prev) =>
        prev.map((u) => (u.id === target.id ? { ...u, is_following: next } : u))
      );
      onFollowChanged?.();
    } catch (err) {
      showToast(translateError(err), 'error');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <AnimatePresence>
      {open && (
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
            initial={{ opacity: 0, y: 16, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.98 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 w-full sm:max-w-md bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-3xl border border-slate-200/80 dark:border-slate-800 shadow-2xl max-h-[82dvh] flex flex-col"
          >
            <div className="sm:hidden w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto mt-2.5 shrink-0" />
            <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                {mode === 'followers' ? 'Подписчики' : 'Подписки'}
              </h2>
              <button
                type="button"
                onClick={onClose}
                aria-label="Закрыть"
                className="w-10 h-10 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-200 dark:hover:bg-slate-800 flex items-center justify-center transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto thin-scrollbar p-3 sm:p-4 space-y-1.5 pb-[max(1rem,env(safe-area-inset-bottom))]">
              {loading ? (
                <div className="py-10 flex items-center justify-center gap-2 text-sm text-slate-400 dark:text-slate-500">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Загрузка списка...</span>
                </div>
              ) : items.length === 0 ? (
                <div className="py-10 text-center">
                  <div className="w-11 h-11 rounded-2xl bg-[#FFF2EF] dark:bg-blue-500/15 text-[#FF5238] dark:text-blue-400 flex items-center justify-center mx-auto mb-3">
                    <Users className="w-5 h-5" />
                  </div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {mode === 'followers' ? 'Подписчиков пока нет' : 'Подписок пока нет'}
                  </p>
                </div>
              ) : (
                items.map((person) => (
                  <div
                    key={person.id}
                    className="flex items-center justify-between gap-3 p-2.5 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors min-h-[56px]"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenProfile(person.id);
                      }}
                      className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <Avatar
                        src={person.avatar_url}
                        name={person.full_name}
                        username={person.username}
                        size="md"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                          {person.full_name}
                        </p>
                        {person.username && (
                          <p className="text-xs font-mono text-slate-500 dark:text-slate-400 truncate">
                            @{person.username}
                          </p>
                        )}
                      </div>
                    </button>

                    {user?.id !== person.id && (
                      <button
                        type="button"
                        onClick={() => handleToggle(person)}
                        disabled={busyId === person.id}
                        className={`h-9 px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 whitespace-nowrap ${
                          person.is_following
                            ? 'bg-slate-100 text-slate-700 hover:bg-slate-200/80 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                            : 'bg-[#FF5238] text-white hover:bg-[#E03521] dark:bg-blue-600 dark:hover:bg-blue-500'
                        }`}
                      >
                        {person.is_following ? (
                          <>
                            <UserCheck className="w-3.5 h-3.5" />
                            <span>Подписка</span>
                          </>
                        ) : (
                          <>
                            <UserPlus className="w-3.5 h-3.5" />
                            <span>Подписаться</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
