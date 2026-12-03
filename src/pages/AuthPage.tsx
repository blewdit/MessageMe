import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  Check,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  MessageSquare,
  Moon,
  Plus,
  Sun,
  Trash2,
  Users,
  Zap,
} from 'lucide-react';
import { requireSupabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { useToast } from '../contexts/ToastContext';
import { BrandLogo } from '../components/BrandLogo';
import { Avatar } from '../components/Avatar';
import { translateError } from '../utils/errors';
import { validateEmail, validatePassword } from '../utils/validators';
import { markTabAccountChosen } from '../utils/accountsVault';
import type { SavedAccount } from '../types';

type AuthMode = 'login' | 'register' | 'reset';

export function AuthPage() {
  const {
    isPasswordRecovery,
    clearPasswordRecovery,
    rememberMe,
    setRememberMe,
    savedAccounts,
    switchAccount,
    removeAccountFromVault,
    pendingLoginEmail,
    clearPendingLoginEmail,
  } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const { showToast } = useToast();

  const [mode, setMode] = useState<AuthMode>('login');
  const [showManualForm, setShowManualForm] = useState<boolean>(
    () => savedAccounts.length === 0 || Boolean(pendingLoginEmail)
  );
  const [email, setEmail] = useState(pendingLoginEmail || '');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [switchingId, setSwitchingId] = useState<string | null>(null);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [infoText, setInfoText] = useState<string | null>(null);

  useEffect(() => {
    if (pendingLoginEmail) {
      setEmail(pendingLoginEmail);
      setShowManualForm(true);
      setMode('login');
      clearPendingLoginEmail();
    }
  }, [pendingLoginEmail, clearPendingLoginEmail]);

  useEffect(() => {
    if (savedAccounts.length === 0) {
      setShowManualForm(true);
    }
  }, [savedAccounts.length]);

  const handleQuickAccountEnter = async (account: SavedAccount) => {
    setErrorText(null);
    setSwitchingId(account.userId);
    const res = await switchAccount(account);
    setSwitchingId(null);
    if (res.ok) {
      showToast(`С возвращением, ${account.fullName}!`, 'success');
    } else if (res.error) {
      setEmail(account.email);
      setShowManualForm(true);
      setMode('login');
      setErrorText(res.error);
    }
  };

  const handleRecoverySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorText(null);

    const passErr = validatePassword(password);
    if (passErr) {
      setErrorText(passErr);
      return;
    }
    if (password !== confirmPassword) {
      setErrorText('Пароли не совпадают');
      return;
    }

    setSubmitting(true);
    try {
      const supabase = requireSupabase();
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      showToast('Пароль успешно обновлён', 'success');
      clearPasswordRecovery();
    } catch (err) {
      setErrorText(translateError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorText(null);
    setInfoText(null);

    const emailErr = validateEmail(email);
    if (emailErr) {
      setErrorText(emailErr);
      return;
    }

    if (mode !== 'reset') {
      const passErr = validatePassword(password);
      if (passErr) {
        setErrorText(passErr);
        return;
      }
    }

    if (mode === 'register' && password !== confirmPassword) {
      setErrorText('Пароли не совпадают');
      return;
    }

    setSubmitting(true);
    try {
      const supabase = requireSupabase();
      const cleanEmail = email.trim();

      if (mode === 'login') {
        setRememberMe(rememberMe);
        const { error } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password,
        });
        if (error) throw error;
        markTabAccountChosen();
        showToast('С возвращением в MessageMe!', 'success');
      } else if (mode === 'register') {
        setRememberMe(rememberMe);
        const { data, error } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
          options: {
            emailRedirectTo: window.location.origin,
          },
        });
        if (error) throw error;

        if (data.session) {
          markTabAccountChosen();
          showToast('Аккаунт создан! Настройте ваш профиль', 'success');
        } else {
          setInfoText(
            'Мы отправили письмо для подтверждения на вашу почту. Перейдите по ссылке из письма, чтобы войти.'
          );
        }
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
          redirectTo: window.location.origin,
        });
        if (error) throw error;
        setInfoText(
          'Инструкция по восстановлению пароля отправлена на указанную электронную почту.'
        );
      }
    } catch (err) {
      setErrorText(translateError(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F6F8] dark:bg-[#070B14] flex flex-col lg:flex-row">
      {/* Левая презентационная панель */}
      <div className="lg:w-[52%] bg-white dark:bg-slate-900 border-b lg:border-b-0 lg:border-r border-neutral-200/80 dark:border-slate-800 p-6 sm:p-12 lg:p-16 flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between gap-4">
            <BrandLogo size="lg" />
            <motion.button
              whileTap={{ scale: 0.94 }}
              type="button"
              onClick={toggleTheme}
              aria-label="Переключить тему"
              className="h-10 px-3 rounded-xl border border-neutral-200 dark:border-slate-700 text-xs font-semibold text-neutral-600 dark:text-slate-300 hover:bg-neutral-50 dark:hover:bg-slate-800 inline-flex items-center gap-2 cursor-pointer"
            >
              {isDark ? <Sun className="w-4 h-4 text-blue-400" /> : <Moon className="w-4 h-4" />}
              <span className="hidden sm:inline">{isDark ? 'Светлая' : 'Тёмно-синяя'}</span>
            </motion.button>
          </div>
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
            className="mt-10 lg:mt-20 max-w-xl"
          >
            <h1 className="text-3xl sm:text-5xl font-extrabold text-[#141416] dark:text-slate-100 tracking-tight leading-[1.12] text-balance">
              Общение, лента и сообщества{' '}
              <span className="text-[#FF5238] dark:text-blue-400">в одном ритме</span>
            </h1>
            <p className="mt-5 text-base sm:text-lg text-neutral-600 dark:text-slate-300 leading-relaxed">
              MessageMe объединяет скорость современного мессенджера, эстетику визуальной ленты и
              живые дискуссии без лишнего шума.
            </p>
          </motion.div>

          <div className="mt-10 lg:mt-14 grid sm:grid-cols-3 gap-6 max-w-2xl">
            <div className="space-y-2">
              <div className="w-10 h-10 rounded-xl bg-[#FFF2EF] dark:bg-blue-500/15 text-[#FF5238] dark:text-blue-400 flex items-center justify-center">
                <MessageSquare className="w-5 h-5" aria-hidden="true" />
              </div>
              <h2 className="text-sm font-bold text-[#141416] dark:text-slate-100">
                Мгновенные чаты
              </h2>
              <p className="text-xs text-neutral-500 dark:text-slate-400 leading-relaxed">
                Личные диалоги, реакции-эмоции, фотографии и MP3 в реальном времени.
              </p>
            </div>
            <div className="space-y-2">
              <div className="w-10 h-10 rounded-xl bg-[#FFF2EF] dark:bg-blue-500/15 text-[#FF5238] dark:text-blue-400 flex items-center justify-center">
                <Zap className="w-5 h-5" aria-hidden="true" />
              </div>
              <h2 className="text-sm font-bold text-[#141416] dark:text-slate-100">Умная лента</h2>
              <p className="text-xs text-neutral-500 dark:text-slate-400 leading-relaxed">
                Общий поток публикаций, репосты и персональная лента ваших подписок.
              </p>
            </div>
            <div className="space-y-2">
              <div className="w-10 h-10 rounded-xl bg-[#FFF2EF] dark:bg-blue-500/15 text-[#FF5238] dark:text-blue-400 flex items-center justify-center">
                <Users className="w-5 h-5" aria-hidden="true" />
              </div>
              <h2 className="text-sm font-bold text-[#141416] dark:text-slate-100">
                Мультиаккаунты
              </h2>
              <p className="text-xs text-neutral-500 dark:text-slate-400 leading-relaxed">
                Храните основной профиль и твинки с мгновенным входом в один клик.
              </p>
            </div>
          </div>
        </div>

        <div className="hidden lg:flex items-center gap-3 text-xs text-neutral-400 dark:text-slate-500 pt-10">
          <span>MessageMe</span>
          <span aria-hidden="true">·</span>
          <span>Защищено Row Level Security</span>
        </div>
      </div>

      {/* Правая панель авторизации */}
      <div className="flex-1 flex items-center justify-center p-5 sm:p-12">
        <motion.div
          initial={{ opacity: 0, y: 14, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ type: 'spring', stiffness: 360, damping: 28 }}
          className="w-full max-w-md bg-white dark:bg-slate-900 rounded-3xl border border-neutral-200/90 dark:border-slate-800 p-6 sm:p-8 shadow-sm"
        >
          {isPasswordRecovery ? (
            <form onSubmit={handleRecoverySubmit} className="space-y-5">
              <div>
                <h2 className="text-2xl font-extrabold text-[#141416] dark:text-slate-100">
                  Новый пароль
                </h2>
                <p className="mt-1.5 text-sm text-neutral-500 dark:text-slate-400">
                  Задайте новый надёжный пароль для вашего аккаунта.
                </p>
              </div>

              {errorText && (
                <div className="rounded-xl bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:text-red-300">
                  {errorText}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-neutral-700 dark:text-slate-300 mb-1.5">
                  Новый пароль
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-neutral-400 dark:text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Минимум 8 символов"
                    className="w-full h-11 pl-10 pr-10 rounded-xl border border-neutral-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-[#141416] dark:text-slate-100 focus:outline-none focus:border-[#FF5238] dark:focus:border-blue-500 focus:ring-2 focus:ring-[#FF5238]/15 dark:focus:ring-blue-500/20"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-700 dark:hover:text-slate-200 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-700 dark:text-slate-300 mb-1.5">
                  Повторите пароль
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-neutral-400 dark:text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Повторите новый пароль"
                    className="w-full h-11 pl-10 pr-4 rounded-xl border border-neutral-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-[#141416] dark:text-slate-100 focus:outline-none focus:border-[#FF5238] dark:focus:border-blue-500 focus:ring-2 focus:ring-[#FF5238]/15 dark:focus:ring-blue-500/20"
                    required
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full h-11 rounded-xl bg-gradient-to-r from-[#FF5238] to-[#FF7A2F] hover:from-[#EB3B22] hover:to-[#FF661A] dark:from-blue-600 dark:to-blue-500 dark:hover:from-blue-500 dark:hover:to-blue-400 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-60"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                Сохранить новый пароль
              </button>
            </form>
          ) : savedAccounts.length > 0 && !showManualForm ? (
            /* Экран выбора сохранённого аккаунта ("На какой аккаунт хотите зайти?") */
            <div className="space-y-5">
              <div>
                <h2 className="text-2xl font-extrabold text-[#141416] dark:text-slate-100">
                  Выберите аккаунт
                </h2>
                <p className="mt-1 text-sm text-neutral-500 dark:text-slate-400">
                  На какой аккаунт вы хотите зайти? Доступен быстрый вход в один клик.
                </p>
              </div>

              {errorText && (
                <div className="rounded-xl bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:text-red-300">
                  {errorText}
                </div>
              )}

              <div className="space-y-2.5">
                {savedAccounts.map((acc, idx) => (
                  <motion.div
                    key={acc.userId}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: idx * 0.05 }}
                    className="flex items-center gap-2 p-2.5 rounded-2xl border border-neutral-200/80 dark:border-slate-800 hover:border-[#FF5238]/40 dark:hover:border-blue-500/40 hover:bg-[#FFF2EF]/40 dark:hover:bg-blue-950/30 transition-all"
                  >
                    <button
                      type="button"
                      onClick={() => handleQuickAccountEnter(acc)}
                      disabled={Boolean(switchingId)}
                      className="flex-1 flex items-center gap-3 min-w-0 text-left cursor-pointer"
                    >
                      <Avatar
                        src={acc.avatarUrl}
                        name={acc.fullName}
                        username={acc.username}
                        size="md"
                      />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-bold text-[#141416] dark:text-slate-100 truncate">
                          {acc.fullName}
                        </p>
                        <p className="text-xs text-neutral-500 dark:text-slate-400 truncate">
                          {acc.username ? `@${acc.username} · ` : ''}
                          {acc.email}
                        </p>
                      </div>
                      {switchingId === acc.userId ? (
                        <Loader2 className="w-4 h-4 animate-spin text-[#FF5238] dark:text-blue-400 shrink-0" />
                      ) : (
                        <ArrowRight className="w-4 h-4 text-[#FF5238] dark:text-blue-400 shrink-0" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => removeAccountFromVault(acc.userId)}
                      aria-label="Забыть аккаунт"
                      title="Забыть аккаунт"
                      className="w-8 h-8 rounded-xl text-neutral-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 flex items-center justify-center cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </motion.div>
                ))}
              </div>

              <button
                type="button"
                onClick={() => {
                  setErrorText(null);
                  setShowManualForm(true);
                }}
                className="w-full h-11 rounded-xl border border-neutral-200 dark:border-slate-700 hover:bg-neutral-50 dark:hover:bg-slate-800 text-xs sm:text-sm font-semibold text-[#141416] dark:text-slate-100 inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <Plus className="w-4 h-4 text-[#FF5238] dark:text-blue-400" />
                <span>Войти в другой аккаунт или создать твинк</span>
              </button>
            </div>
          ) : (
            <>
              {savedAccounts.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setErrorText(null);
                    setShowManualForm(false);
                  }}
                  className="mb-4 text-xs font-semibold text-[#FF5238] dark:text-blue-400 hover:underline inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>Выбрать из сохранённых аккаунтов ({savedAccounts.length})</span>
                </button>
              )}

              {/* Переключатель Вход / Регистрация */}
              <div className="grid grid-cols-2 gap-1 p-1 bg-neutral-100 dark:bg-slate-800 rounded-xl">
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setErrorText(null);
                    setInfoText(null);
                  }}
                  className={`py-2 text-sm font-semibold rounded-lg transition-all cursor-pointer whitespace-nowrap ${
                    mode === 'login'
                      ? 'bg-white dark:bg-slate-900 text-[#141416] dark:text-slate-100 shadow-xs'
                      : 'text-neutral-600 dark:text-slate-400 hover:text-[#141416] dark:hover:text-slate-200'
                  }`}
                >
                  Вход
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('register');
                    setErrorText(null);
                    setInfoText(null);
                  }}
                  className={`py-2 text-sm font-semibold rounded-lg transition-all cursor-pointer whitespace-nowrap ${
                    mode === 'register'
                      ? 'bg-white dark:bg-slate-900 text-[#141416] dark:text-slate-100 shadow-xs'
                      : 'text-neutral-600 dark:text-slate-400 hover:text-[#141416] dark:hover:text-slate-200'
                  }`}
                >
                  Регистрация
                </button>
              </div>

              <AnimatePresence mode="wait">
                <motion.div
                  key={mode}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.16 }}
                  className="mt-6"
                >
                  <h2 className="text-2xl font-extrabold text-[#141416] dark:text-slate-100">
                    {mode === 'login'
                      ? 'С возвращением'
                      : mode === 'register'
                        ? 'Создать аккаунт'
                        : 'Восстановление доступа'}
                  </h2>
                  <p className="mt-1 text-sm text-neutral-500 dark:text-slate-400">
                    {mode === 'login'
                      ? 'Войдите, чтобы продолжить общение'
                      : mode === 'register'
                        ? 'После регистрации вы сможете настроить профиль'
                        : 'Укажите email, привязанный к вашему аккаунту'}
                  </p>
                </motion.div>
              </AnimatePresence>

              <form onSubmit={handleSubmit} className="mt-6 space-y-4">
                {errorText && (
                  <div className="rounded-xl bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:text-red-300">
                    {errorText}
                  </div>
                )}

                {infoText && (
                  <div className="rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 px-3.5 py-2.5 text-xs font-medium text-emerald-800 dark:text-emerald-300">
                    {infoText}
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-neutral-700 dark:text-slate-300 mb-1.5">
                    Электронная почта
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-neutral-400 dark:text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@example.com"
                      autoComplete="email"
                      className="w-full h-11 pl-10 pr-4 rounded-xl border border-neutral-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-[#141416] dark:text-slate-100 placeholder:text-neutral-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-[#FF5238] dark:focus:border-blue-500 focus:ring-2 focus:ring-[#FF5238]/15 dark:focus:ring-blue-500/20"
                      required
                    />
                  </div>
                </div>

                {mode !== 'reset' && (
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-xs font-semibold text-neutral-700 dark:text-slate-300">
                        Пароль
                      </label>
                      {mode === 'login' && (
                        <button
                          type="button"
                          onClick={() => {
                            setMode('reset');
                            setErrorText(null);
                            setInfoText(null);
                          }}
                          className="text-xs font-medium text-[#FF5238] hover:text-[#EB3B22] dark:text-blue-400 dark:hover:text-blue-300 cursor-pointer"
                        >
                          Забыли пароль?
                        </button>
                      )}
                    </div>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-neutral-400 dark:text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Минимум 8 символов"
                        autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                        className="w-full h-11 pl-10 pr-10 rounded-xl border border-neutral-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-[#141416] dark:text-slate-100 placeholder:text-neutral-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-[#FF5238] dark:focus:border-blue-500 focus:ring-2 focus:ring-[#FF5238]/15 dark:focus:ring-blue-500/20"
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? 'Скрыть пароль' : 'Показать пароль'}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-700 dark:hover:text-slate-200 cursor-pointer"
                      >
                        {showPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>
                )}

                {mode === 'register' && (
                  <div>
                    <label className="block text-xs font-semibold text-neutral-700 dark:text-slate-300 mb-1.5">
                      Подтверждение пароля
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-neutral-400 dark:text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Повторите пароль"
                        autoComplete="new-password"
                        className="w-full h-11 pl-10 pr-4 rounded-xl border border-neutral-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-[#141416] dark:text-slate-100 placeholder:text-neutral-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-[#FF5238] dark:focus:border-blue-500 focus:ring-2 focus:ring-[#FF5238]/15 dark:focus:ring-blue-500/20"
                        required
                      />
                    </div>
                  </div>
                )}

                {/* Чекбокс Запомнить меня */}
                {mode !== 'reset' && (
                  <button
                    type="button"
                    onClick={() => setRememberMe(!rememberMe)}
                    className="flex items-center gap-2.5 text-left cursor-pointer group py-0.5"
                  >
                    <span
                      className={`w-5 h-5 rounded-md border flex items-center justify-center transition-colors shrink-0 ${
                        rememberMe
                          ? 'bg-[#FF5238] border-[#FF5238] dark:bg-blue-600 dark:border-blue-600 text-white'
                          : 'border-neutral-300 dark:border-slate-600 bg-white dark:bg-slate-800'
                      }`}
                    >
                      {rememberMe && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
                    </span>
                    <span className="text-xs font-medium text-neutral-600 dark:text-slate-300 group-hover:text-[#141416] dark:group-hover:text-white">
                      Запомнить меня (мгновенный вход при открытии сайта)
                    </span>
                  </button>
                )}

                <motion.button
                  whileTap={{ scale: 0.98 }}
                  type="submit"
                  disabled={submitting}
                  className="w-full h-11 rounded-xl bg-gradient-to-r from-[#FF5238] to-[#FF7A2F] hover:from-[#EB3B22] hover:to-[#FF661A] dark:from-blue-600 dark:to-blue-500 dark:hover:from-blue-500 dark:hover:to-blue-400 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-all shadow-sm shadow-[#FF5238]/20 dark:shadow-blue-600/20 cursor-pointer disabled:opacity-60"
                >
                  {submitting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <>
                      <span>
                        {mode === 'login'
                          ? 'Войти в аккаунт'
                          : mode === 'register'
                            ? 'Зарегистрироваться'
                            : 'Отправить ссылку'}
                      </span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </motion.button>

                {mode === 'reset' && (
                  <button
                    type="button"
                    onClick={() => {
                      setMode('login');
                      setErrorText(null);
                      setInfoText(null);
                    }}
                    className="w-full py-2 text-xs font-medium text-neutral-500 dark:text-slate-400 hover:text-[#141416] dark:hover:text-slate-200 cursor-pointer"
                  >
                    Вернуться ко входу
                  </button>
                )}
              </form>
            </>
          )}
        </motion.div>
      </div>
    </div>
  );
}
