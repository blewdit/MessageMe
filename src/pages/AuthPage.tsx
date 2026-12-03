import React, { useState } from 'react';
import { ArrowRight, Eye, EyeOff, Loader2, Lock, Mail, MessageSquare, Users, Zap } from 'lucide-react';
import { requireSupabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { BrandLogo } from '../components/BrandLogo';
import { translateError } from '../utils/errors';
import { validateEmail, validatePassword } from '../utils/validators';

type AuthMode = 'login' | 'register' | 'reset';

export function AuthPage() {
  const { isPasswordRecovery, clearPasswordRecovery } = useAuth();
  const { showToast } = useToast();

  const [mode, setMode] = useState<AuthMode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [infoText, setInfoText] = useState<string | null>(null);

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
        const { error } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password,
        });
        if (error) throw error;
        showToast('С возвращением в MessageMe!', 'success');
      } else if (mode === 'register') {
        const { data, error } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
          options: {
            emailRedirectTo: window.location.origin,
          },
        });
        if (error) throw error;

        if (data.session) {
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
    <div className="min-h-screen bg-[#F6F6F8] flex flex-col lg:flex-row">
      {/* Левая презентационная панель */}
      <div className="lg:w-[52%] bg-white border-b lg:border-b-0 lg:border-r border-neutral-200/80 p-6 sm:p-12 lg:p-16 flex flex-col justify-between">
        <div>
          <BrandLogo size="lg" />
          <div className="mt-12 lg:mt-20 max-w-xl">
            <h1 className="text-3xl sm:text-5xl font-extrabold text-[#141416] tracking-tight leading-[1.12] text-balance">
              Общение, лента и сообщества{' '}
              <span className="text-[#FF5238]">в одном ритме</span>
            </h1>
            <p className="mt-5 text-base sm:text-lg text-neutral-600 leading-relaxed">
              MessageMe объединяет скорость современного мессенджера, эстетику визуальной ленты и
              живые дискуссии без лишнего шума.
            </p>
          </div>

          <div className="mt-10 lg:mt-14 grid sm:grid-cols-3 gap-6 max-w-2xl">
            <div className="space-y-2">
              <div className="w-10 h-10 rounded-xl bg-[#FFF2EF] text-[#FF5238] flex items-center justify-center">
                <MessageSquare className="w-5 h-5" aria-hidden="true" />
              </div>
              <h2 className="text-sm font-bold text-[#141416]">Мгновенные чаты</h2>
              <p className="text-xs text-neutral-500 leading-relaxed">
                Личные диалоги и обмен фотографиями в реальном времени.
              </p>
            </div>
            <div className="space-y-2">
              <div className="w-10 h-10 rounded-xl bg-[#FFF2EF] text-[#FF5238] flex items-center justify-center">
                <Zap className="w-5 h-5" aria-hidden="true" />
              </div>
              <h2 className="text-sm font-bold text-[#141416]">Умная лента</h2>
              <p className="text-xs text-neutral-500 leading-relaxed">
                Общий поток публикаций и персональная лента ваших подписок.
              </p>
            </div>
            <div className="space-y-2">
              <div className="w-10 h-10 rounded-xl bg-[#FFF2EF] text-[#FF5238] flex items-center justify-center">
                <Users className="w-5 h-5" aria-hidden="true" />
              </div>
              <h2 className="text-sm font-bold text-[#141416]">Живые профили</h2>
              <p className="text-xs text-neutral-500 leading-relaxed">
                Обложки, уникальные @username, подписки и уведомления о событиях.
              </p>
            </div>
          </div>
        </div>

        <div className="hidden lg:flex items-center gap-3 text-xs text-neutral-400 pt-10">
          <span>MessageMe</span>
          <span aria-hidden="true">·</span>
          <span>Защищено Row Level Security</span>
        </div>
      </div>

      {/* Правая панель авторизации */}
      <div className="flex-1 flex items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-md bg-white rounded-3xl border border-neutral-200/90 p-6 sm:p-8 shadow-sm">
          {isPasswordRecovery ? (
            <form onSubmit={handleRecoverySubmit} className="space-y-5">
              <div>
                <h2 className="text-2xl font-extrabold text-[#141416]">Новый пароль</h2>
                <p className="mt-1.5 text-sm text-neutral-500">
                  Задайте новый надёжный пароль для вашего аккаунта.
                </p>
              </div>

              {errorText && (
                <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-medium text-red-700">
                  {errorText}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                  Новый пароль
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Минимум 8 символов"
                    className="w-full h-11 pl-10 pr-10 rounded-xl border border-neutral-200 text-sm focus:outline-none focus:border-[#FF5238] focus:ring-2 focus:ring-[#FF5238]/15"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-700 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                  Повторите пароль
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Повторите новый пароль"
                    className="w-full h-11 pl-10 pr-4 rounded-xl border border-neutral-200 text-sm focus:outline-none focus:border-[#FF5238] focus:ring-2 focus:ring-[#FF5238]/15"
                    required
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full h-11 rounded-xl bg-gradient-to-r from-[#FF5238] to-[#FF7A2F] hover:from-[#EB3B22] hover:to-[#FF661A] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-60"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                Сохранить новый пароль
              </button>
            </form>
          ) : (
            <>
              {/* Переключатель Вход / Регистрация */}
              <div className="grid grid-cols-2 gap-1 p-1 bg-neutral-100 rounded-xl">
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setErrorText(null);
                    setInfoText(null);
                  }}
                  className={`py-2 text-sm font-semibold rounded-lg transition-all cursor-pointer whitespace-nowrap ${
                    mode === 'login'
                      ? 'bg-white text-[#141416] shadow-xs'
                      : 'text-neutral-600 hover:text-[#141416]'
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
                      ? 'bg-white text-[#141416] shadow-xs'
                      : 'text-neutral-600 hover:text-[#141416]'
                  }`}
                >
                  Регистрация
                </button>
              </div>

              <div className="mt-6">
                <h2 className="text-2xl font-extrabold text-[#141416]">
                  {mode === 'login'
                    ? 'С возвращением'
                    : mode === 'register'
                      ? 'Создать аккаунт'
                      : 'Восстановление доступа'}
                </h2>
                <p className="mt-1 text-sm text-neutral-500">
                  {mode === 'login'
                    ? 'Войдите, чтобы продолжить общение'
                    : mode === 'register'
                      ? 'После регистрации вы сможете настроить профиль'
                      : 'Укажите email, привязанный к вашему аккаунту'}
                </p>
              </div>

              <form onSubmit={handleSubmit} className="mt-6 space-y-4">
                {errorText && (
                  <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-medium text-red-700">
                    {errorText}
                  </div>
                )}

                {infoText && (
                  <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs font-medium text-emerald-800">
                    {infoText}
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                    Электронная почта
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@example.com"
                      autoComplete="email"
                      className="w-full h-11 pl-10 pr-4 rounded-xl border border-neutral-200 text-sm focus:outline-none focus:border-[#FF5238] focus:ring-2 focus:ring-[#FF5238]/15"
                      required
                    />
                  </div>
                </div>

                {mode !== 'reset' && (
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-xs font-semibold text-neutral-700">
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
                          className="text-xs font-medium text-[#FF5238] hover:text-[#EB3B22] cursor-pointer"
                        >
                          Забыли пароль?
                        </button>
                      )}
                    </div>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Минимум 8 символов"
                        autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                        className="w-full h-11 pl-10 pr-10 rounded-xl border border-neutral-200 text-sm focus:outline-none focus:border-[#FF5238] focus:ring-2 focus:ring-[#FF5238]/15"
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? 'Скрыть пароль' : 'Показать пароль'}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-700 cursor-pointer"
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
                    <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                      Подтверждение пароля
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Повторите пароль"
                        autoComplete="new-password"
                        className="w-full h-11 pl-10 pr-4 rounded-xl border border-neutral-200 text-sm focus:outline-none focus:border-[#FF5238] focus:ring-2 focus:ring-[#FF5238]/15"
                        required
                      />
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full h-11 rounded-xl bg-gradient-to-r from-[#FF5238] to-[#FF7A2F] hover:from-[#EB3B22] hover:to-[#FF661A] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-all shadow-sm shadow-[#FF5238]/20 cursor-pointer disabled:opacity-60"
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
                </button>

                {mode === 'reset' && (
                  <button
                    type="button"
                    onClick={() => {
                      setMode('login');
                      setErrorText(null);
                      setInfoText(null);
                    }}
                    className="w-full py-2 text-xs font-medium text-neutral-500 hover:text-[#141416] cursor-pointer"
                  >
                    Вернуться ко входу
                  </button>
                )}
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
