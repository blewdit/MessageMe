import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Check,
  Loader2,
  LogIn,
  Plus,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { requireSupabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { Avatar } from './Avatar';
import { translateError } from '../utils/errors';
import { validateEmail, validatePassword } from '../utils/validators';
import type { SavedAccount } from '../types';

interface AccountSwitcherModalProps {
  open: boolean;
  isStartupPrompt?: boolean;
  onClose: () => void;
  onSwitched?: () => void;
}

export function AccountSwitcherModal({
  open,
  isStartupPrompt = false,
  onClose,
  onSwitched,
}: AccountSwitcherModalProps) {
  const {
    user,
    savedAccounts,
    switchAccount,
    removeAccountFromVault,
    setRememberMe,
    signOut,
  } = useAuth();
  const { showToast } = useToast();

  const [addingMode, setAddingMode] = useState<'none' | 'login' | 'register'>('none');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  const handleSelectAccount = async (account: SavedAccount) => {
    if (account.userId === user?.id) {
      onClose();
      return;
    }
    setBusyId(account.userId);
    const res = await switchAccount(account);
    setBusyId(null);
    if (res.ok) {
      showToast(`Вы переключились на ${account.fullName}`, 'success');
      onSwitched?.();
      onClose();
    } else if (res.error) {
      showToast(res.error, 'error');
      onClose();
    }
  };

  const handleAddAccountSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorText(null);

    const emailErr = validateEmail(email);
    if (emailErr) {
      setErrorText(emailErr);
      return;
    }
    const passErr = validatePassword(password);
    if (passErr) {
      setErrorText(passErr);
      return;
    }

    setSubmitting(true);
    try {
      const client = requireSupabase();
      const cleanEmail = email.trim();

      setRememberMe(true);

      if (addingMode === 'login') {
        const { error } = await client.auth.signInWithPassword({
          email: cleanEmail,
          password,
        });
        if (error) throw error;
        showToast('Твинк-аккаунт добавлен и активирован!', 'success');
      } else {
        const { data, error } = await client.auth.signUp({
          email: cleanEmail,
          password,
          options: { emailRedirectTo: window.location.origin },
        });
        if (error) throw error;
        if (data.session) {
          showToast('Новый твинк создан! Завершите настройку профиля', 'success');
        } else {
          showToast('Подтвердите почту по ссылке из письма', 'info');
        }
      }

      setEmail('');
      setPassword('');
      setAddingMode('none');
      onSwitched?.();
      onClose();
    } catch (err) {
      setErrorText(translateError(err));
    } finally {
      setSubmitting(false);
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
            transition={{ duration: 0.18 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/50 backdrop-blur-[3px]"
          />

          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.98 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 w-full sm:max-w-md bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden max-h-[88dvh] flex flex-col"
          >
            <div className="sm:hidden w-10 h-1 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mt-2.5" />

            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#FFF2EF] dark:bg-blue-500/15 text-[#FF5238] dark:text-blue-400 flex items-center justify-center">
                  <Users className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                    {isStartupPrompt
                      ? 'На какой аккаунт зайти?'
                      : addingMode === 'none'
                        ? 'Аккаунты и твинки'
                        : addingMode === 'login'
                          ? 'Войти в твинк'
                          : 'Создать новый твинк'}
                  </h2>
                  {isStartupPrompt && (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Выберите профиль для продолжения работы
                    </p>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Закрыть"
                className="w-9 h-9 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 overflow-y-auto thin-scrollbar space-y-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
              {addingMode === 'none' ? (
                <>
                  <div className="space-y-2">
                    {savedAccounts.map((acc, index) => {
                      const isCurrent = acc.userId === user?.id;
                      const isBusy = busyId === acc.userId;

                      return (
                        <motion.div
                          key={acc.userId}
                          initial={{ opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ delay: index * 0.03, duration: 0.16 }}
                          className={`flex items-center gap-2 p-2.5 rounded-2xl border transition-colors ${
                            isCurrent
                              ? 'border-[#FF5238]/40 dark:border-blue-500/50 bg-[#FFF2EF]/60 dark:bg-blue-950/45'
                              : 'border-slate-200/85 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/70'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => handleSelectAccount(acc)}
                            disabled={Boolean(busyId)}
                            className="flex-1 flex items-center gap-3 min-w-0 text-left cursor-pointer"
                          >
                            <Avatar
                              src={acc.avatarUrl}
                              name={acc.fullName}
                              username={acc.username}
                              size="md"
                            />
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                                {acc.fullName}
                              </p>
                              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                                {acc.username ? `@${acc.username} · ` : ''}
                                {acc.email}
                              </p>
                            </div>
                            {isBusy ? (
                              <Loader2 className="w-4 h-4 animate-spin text-[#FF5238] dark:text-blue-400 shrink-0" />
                            ) : isCurrent ? (
                              <span className="w-7 h-7 rounded-full bg-[#FF5238] dark:bg-blue-600 text-white flex items-center justify-center shrink-0">
                                <Check className="w-3.5 h-3.5" />
                              </span>
                            ) : (
                              <span className="text-xs font-semibold text-[#FF5238] dark:text-blue-400 shrink-0 px-2">
                                Войти
                              </span>
                            )}
                          </button>

                          {!isCurrent && (
                            <button
                              type="button"
                              onClick={() => removeAccountFromVault(acc.userId)}
                              aria-label="Убрать аккаунт из списка"
                              title="Забыть аккаунт"
                              className="w-9 h-9 rounded-xl text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 flex items-center justify-center cursor-pointer shrink-0"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </motion.div>
                      );
                    })}
                  </div>

                  <div className="pt-2 grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setErrorText(null);
                        setAddingMode('login');
                      }}
                      className="h-11 px-3.5 rounded-xl bg-[#FFF2EF] dark:bg-blue-500/15 text-[#D93822] dark:text-blue-400 hover:bg-[#FFE6E0] dark:hover:bg-blue-500/25 text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
                    >
                      <LogIn className="w-4 h-4" />
                      <span>Добавить твинк</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setErrorText(null);
                        setAddingMode('register');
                      }}
                      className="h-11 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
                    >
                      <UserPlus className="w-4 h-4" />
                      <span>Создать новый</span>
                    </button>
                  </div>

                  {!isStartupPrompt && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        signOut({ forgetAccount: false });
                      }}
                      className="w-full h-10 rounded-xl text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                    >
                      Выйти на экран выбора входа
                    </button>
                  )}
                </>
              ) : (
                <form onSubmit={handleAddAccountSubmit} className="space-y-3.5">
                  {errorText && (
                    <div className="rounded-xl bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:text-red-300">
                      {errorText}
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      Электронная почта твинка
                    </label>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="twink@example.com"
                      autoFocus
                      required
                      className="w-full h-11 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#FF5238] dark:focus:border-blue-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      Пароль
                    </label>
                    <input
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Минимум 8 символов"
                      required
                      className="w-full h-11 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#FF5238] dark:focus:border-blue-500"
                    />
                  </div>

                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Текущий аккаунт останется в списке для мгновенного переключения в один клик.
                  </p>

                  <div className="flex items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setAddingMode('none')}
                      className="h-10 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-semibold cursor-pointer transition-colors"
                    >
                      Назад
                    </button>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="h-10 px-4 rounded-xl bg-[#FF5238] hover:bg-[#E03521] dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 transition-colors"
                    >
                      {submitting ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Plus className="w-4 h-4" />
                      )}
                      <span>
                        {addingMode === 'login' ? 'Войти в твинк' : 'Создать твинк'}
                      </span>
                    </button>
                  </div>
                </form>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
