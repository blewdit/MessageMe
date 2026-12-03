import React, { useState } from 'react';
import { Bell, Check, KeyRound, Loader2, LogOut, Mail, Shield, User } from 'lucide-react';
import { requireSupabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { updateNotificationPreferences } from '../services/profilesService';
import { EditProfileModal } from '../components/EditProfileModal';
import { ConfirmModal } from '../components/ConfirmModal';
import { translateError } from '../utils/errors';
import { validatePassword } from '../utils/validators';

export function SettingsPage() {
  const { user, profile, setProfileState, signOut } = useAuth();
  const { showToast } = useToast();

  const [editProfileOpen, setEditProfileOpen] = useState(false);
  const [confirmSignOut, setConfirmSignOut] = useState(false);

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);
  const [savingPrefs, setSavingPrefs] = useState(false);

  if (!user || !profile) return null;

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    const err = validatePassword(newPassword);
    if (err) {
      showToast(err, 'error');
      return;
    }
    if (newPassword !== confirmPassword) {
      showToast('Пароли не совпадают', 'error');
      return;
    }

    setSavingPassword(true);
    try {
      const supabase = requireSupabase();
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;
      setNewPassword('');
      setConfirmPassword('');
      showToast('Пароль успешно изменён', 'success');
    } catch (e2) {
      showToast(translateError(e2), 'error');
    } finally {
      setSavingPassword(false);
    }
  };

  const handleTogglePref = async (
    key: 'notify_likes' | 'notify_comments' | 'notify_follows' | 'notify_messages'
  ) => {
    if (savingPrefs) return;
    const nextPrefs = {
      notify_likes: profile.notify_likes,
      notify_comments: profile.notify_comments,
      notify_follows: profile.notify_follows,
      notify_messages: profile.notify_messages,
      [key]: !profile[key],
    };

    setProfileState({ ...profile, ...nextPrefs });
    setSavingPrefs(true);
    try {
      const updated = await updateNotificationPreferences(user.id, nextPrefs);
      setProfileState(updated);
      showToast('Настройки уведомлений сохранены', 'success');
    } catch (err) {
      setProfileState(profile);
      showToast(translateError(err), 'error');
    } finally {
      setSavingPrefs(false);
    }
  };

  const notificationItems: Array<{
    key: 'notify_likes' | 'notify_comments' | 'notify_follows' | 'notify_messages';
    title: string;
    subtitle: string;
  }> = [
    {
      key: 'notify_likes',
      title: 'Лайки публикаций',
      subtitle: 'Уведомлять, когда кто-то оценивает вашу запись',
    },
    {
      key: 'notify_comments',
      title: 'Комментарии',
      subtitle: 'Уведомлять о новых комментариях под вашими публикациями',
    },
    {
      key: 'notify_follows',
      title: 'Новые подписчики',
      subtitle: 'Уведомлять, когда на вас подписываются',
    },
    {
      key: 'notify_messages',
      title: 'Личные сообщения',
      subtitle: 'Добавлять уведомление о новых входящих сообщениях',
    },
  ];

  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 py-5 sm:py-7 space-y-5">
      <div>
        <h1 className="text-2xl font-extrabold text-[#141416]">Настройки</h1>
        <p className="text-sm text-neutral-500 mt-0.5">
          Управление профилем, безопасностью и уведомлениями
        </p>
      </div>

      {/* Профиль и аккаунт */}
      <section className="bg-white rounded-2xl border border-neutral-200/80 p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2.5 text-sm font-bold text-[#141416]">
          <User className="w-4 h-4 text-[#FF5238]" />
          <span>Аккаунт</span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 py-2 border-b border-neutral-100">
          <div>
            <p className="text-xs text-neutral-500 flex items-center gap-1.5">
              <Mail className="w-3.5 h-3.5" />
              Электронная почта
            </p>
            <p className="text-sm font-semibold text-[#141416] mt-0.5">{user.email}</p>
          </div>
          <button
            type="button"
            onClick={() => setEditProfileOpen(true)}
            className="h-9 px-3.5 rounded-xl border border-neutral-200 text-xs font-semibold text-[#141416] hover:bg-neutral-50 cursor-pointer"
          >
            Редактировать профиль
          </button>
        </div>

        {/* Смена пароля */}
        <form onSubmit={handleChangePassword} className="space-y-3 pt-1">
          <div className="flex items-center gap-2 text-xs font-semibold text-neutral-700">
            <KeyRound className="w-3.5 h-3.5 text-[#FF5238]" />
            <span>Смена пароля</span>
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Новый пароль (мин. 8 симв.)"
              className="h-10 px-3.5 rounded-xl border border-neutral-200 text-sm focus:outline-none focus:border-[#FF5238]"
            />
            <input
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Повторите пароль"
              className="h-10 px-3.5 rounded-xl border border-neutral-200 text-sm focus:outline-none focus:border-[#FF5238]"
            />
          </div>
          <button
            type="submit"
            disabled={savingPassword || !newPassword}
            className="h-9 px-4 rounded-xl bg-[#141416] hover:bg-neutral-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            {savingPassword ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Check className="w-3.5 h-3.5" />
            )}
            Обновить пароль
          </button>
        </form>
      </section>

      {/* Уведомления */}
      <section className="bg-white rounded-2xl border border-neutral-200/80 p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2.5 text-sm font-bold text-[#141416]">
          <Bell className="w-4 h-4 text-[#FF5238]" />
          <span>Уведомления</span>
        </div>

        <div className="divide-y divide-neutral-100">
          {notificationItems.map((item) => {
            const enabled = profile[item.key];
            return (
              <div key={item.key} className="py-3 flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-semibold text-[#141416]">{item.title}</p>
                  <p className="text-xs text-neutral-500 mt-0.5">{item.subtitle}</p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={enabled}
                  onClick={() => handleTogglePref(item.key)}
                  className={`relative w-11 h-6 rounded-full transition-colors cursor-pointer shrink-0 ${
                    enabled ? 'bg-[#FF5238]' : 'bg-neutral-300'
                  }`}
                >
                  <span
                    className={`block w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                      enabled ? 'translate-x-5.5' : 'translate-x-0.5'
                    }`}
                  />
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Безопасность и выход */}
      <section className="bg-white rounded-2xl border border-neutral-200/80 p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl bg-[#FFF2EF] text-[#FF5238] flex items-center justify-center shrink-0">
            <Shield className="w-4 h-4" />
          </div>
          <div>
            <p className="text-sm font-bold text-[#141416]">Выход из сессии</p>
            <p className="text-xs text-neutral-500 mt-0.5">
              Завершить текущий сеанс работы в браузере
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setConfirmSignOut(true)}
          className="h-10 px-4 rounded-xl bg-red-50 hover:bg-red-100 text-red-700 text-xs font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          <span>Выйти из аккаунта</span>
        </button>
      </section>

      <EditProfileModal
        open={editProfileOpen}
        profile={profile}
        onClose={() => setEditProfileOpen(false)}
        onUpdated={setProfileState}
      />

      <ConfirmModal
        open={confirmSignOut}
        title="Выйти из аккаунта?"
        description="Вы всегда сможете снова войти по электронной почте и паролю."
        confirmLabel="Выйти"
        danger={false}
        onConfirm={signOut}
        onCancel={() => setConfirmSignOut(false)}
      />
    </div>
  );
}
