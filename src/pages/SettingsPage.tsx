import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  Bell,
  Check,
  KeyRound,
  Loader2,
  LogOut,
  Mail,
  Moon,
  Music,
  Palette,
  Shield,
  Sun,
  User,
  Users,
  Volume2,
} from 'lucide-react';
import { requireSupabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { useToast } from '../contexts/ToastContext';
import {
  updateLastSeenVisibility,
  updateNotificationPreferences,
} from '../services/profilesService';
import { EditProfileModal } from '../components/EditProfileModal';
import { ConfirmModal } from '../components/ConfirmModal';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { VolumeSlider } from '../components/VolumeSlider';
import { translateError } from '../utils/errors';
import { validatePassword } from '../utils/validators';
import {
  getMediaVolume,
  getSoundVolume,
  isSoundEnabled,
  playNotificationSound,
  setMediaVolume,
  setSoundEnabled,
  setSoundVolume,
  subscribeVolumeChange,
} from '../utils/sound';

interface SettingsPageProps {
  onOpenAccountSwitcher: () => void;
}

export function SettingsPage({ onOpenAccountSwitcher }: SettingsPageProps) {
  const {
    user,
    profile,
    rememberMe,
    savedAccounts,
    askAccountOnStart,
    setRememberMe,
    setAskAccountOnStart,
    setProfileState,
    signOut,
  } = useAuth();
  const { theme, setTheme } = useTheme();
  const { showToast, showLiveNotification } = useToast();

  const [editProfileOpen, setEditProfileOpen] = useState(false);
  const [confirmSignOut, setConfirmSignOut] = useState(false);

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);
  const [savingPrefs, setSavingPrefs] = useState(false);

  const [soundsOn, setSoundsOn] = useState(() => isSoundEnabled());
  const [notifVolume, setNotifVolume] = useState(() => getSoundVolume());
  const [playerVolume, setPlayerVolume] = useState(() => getMediaVolume());

  useEffect(() => {
    return subscribeVolumeChange(() => {
      setSoundsOn(isSoundEnabled());
      setNotifVolume(getSoundVolume());
      setPlayerVolume(getMediaVolume());
    });
  }, []);

  if (!user || !profile) return null;

  const handleToggleSound = () => {
    const next = !soundsOn;
    setSoundsOn(next);
    setSoundEnabled(next);
    if (next) {
      const targetVol = notifVolume > 0 ? notifVolume : 0.75;
      if (notifVolume === 0) {
        setNotifVolume(targetVol);
        setSoundVolume(targetVol);
      }
      playNotificationSound(true, targetVol);
      showToast('Звуковые уведомления включены', 'success');
    } else {
      showToast('Звуковые уведомления выключены', 'info');
    }
  };

  const handleNotifVolumeChange = (next: number) => {
    setNotifVolume(next);
    setSoundVolume(next);
    if (next === 0) {
      setSoundsOn(false);
      setSoundEnabled(false);
    } else if (!soundsOn) {
      setSoundsOn(true);
      setSoundEnabled(true);
    }
  };

  const handlePlayerVolumeChange = (next: number) => {
    setPlayerVolume(next);
    setMediaVolume(next);
  };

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
    <div className="max-w-2xl mx-auto px-3.5 sm:px-6 py-4 sm:py-6 space-y-5">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          Настройки
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
          Оформление, громкость, твинк-аккаунты и уведомления
        </p>
      </div>

      {/* Оформление */}
      <section className="mm-card p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2.5 text-sm font-bold text-slate-900 dark:text-slate-100">
          <Palette className="w-4 h-4 text-[#FF5238] dark:text-blue-400" />
          <span>Оформление интерфейса</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <motion.button
            whileTap={{ scale: 0.99 }}
            type="button"
            onClick={() => setTheme('light')}
            className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer flex items-center gap-3 ${
              theme === 'light'
                ? 'border-[#FF5238] bg-[#FFF5F2] ring-2 ring-[#FF5238]/15'
                : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/70'
            }`}
          >
            <div className="w-10 h-10 rounded-xl bg-[#FF5238] text-white flex items-center justify-center shrink-0">
              <Sun className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Светлая тема
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Чистый светлый фон и коралловый акцент
              </p>
            </div>
          </motion.button>

          <motion.button
            whileTap={{ scale: 0.99 }}
            type="button"
            onClick={() => setTheme('dark')}
            className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer flex items-center gap-3 ${
              theme === 'dark'
                ? 'border-blue-500 bg-blue-950/45 ring-2 ring-blue-500/25'
                : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/70'
            }`}
          >
            <div className="w-10 h-10 rounded-xl bg-slate-900 text-blue-300 flex items-center justify-center shrink-0 border border-blue-500/30">
              <Moon className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Тёмно-синяя тема
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Глубокий тёмный фон с синим акцентом
              </p>
            </div>
          </motion.button>
        </div>
      </section>

      {/* Установка PWA на устройство */}
      <PWAInstallButton variant="settings" />

      {/* Мультиаккаунт (Твинки) и сессия */}
      <section className="mm-card p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-sm font-bold text-slate-900 dark:text-slate-100">
            <Users className="w-4 h-4 text-[#FF5238] dark:text-blue-400" />
            <span className="tabular-nums">Аккаунты и твинки ({savedAccounts.length})</span>
          </div>

          <motion.button
            whileTap={{ scale: 0.97 }}
            type="button"
            onClick={onOpenAccountSwitcher}
            className="h-9 px-3.5 rounded-xl bg-[#FFF2EF] dark:bg-blue-500/15 text-[#FF5238] dark:text-blue-400 hover:bg-[#FFE6E0] dark:hover:bg-blue-500/25 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
          >
            Переключить / Добавить твинк
          </motion.button>
        </div>

        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          <div className="py-3 flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Запомнить меня
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Сохранять вход в этот аккаунт после закрытия сайта для быстрого доступа
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={rememberMe}
              onClick={() => {
                const next = !rememberMe;
                setRememberMe(next);
                showToast(
                  next ? 'Аккаунт сохранён для быстрого входа' : 'Сессия только на текущий визит',
                  'info'
                );
              }}
              className={`relative w-11 h-6 rounded-full transition-colors cursor-pointer shrink-0 ${
                rememberMe
                  ? 'bg-[#FF5238] dark:bg-blue-600'
                  : 'bg-slate-300 dark:bg-slate-700'
              }`}
            >
              <span
                className={`block w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                  rememberMe ? 'translate-x-5.5' : 'translate-x-0.5'
                }`}
              />
            </button>
          </div>

          <div className="py-3 flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Спрашивать выбор аккаунта при входе
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Если добавлено 2 и более аккаунта, уточнять профиль при открытии сайта
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={askAccountOnStart}
              onClick={() => setAskAccountOnStart(!askAccountOnStart)}
              className={`relative w-11 h-6 rounded-full transition-colors cursor-pointer shrink-0 ${
                askAccountOnStart
                  ? 'bg-[#FF5238] dark:bg-blue-600'
                  : 'bg-slate-300 dark:bg-slate-700'
              }`}
            >
              <span
                className={`block w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                  askAccountOnStart ? 'translate-x-5.5' : 'translate-x-0.5'
                }`}
              />
            </button>
          </div>
        </div>
      </section>

      {/* Уведомления, звуки и громкость */}
      <section className="mm-card p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-sm font-bold text-slate-900 dark:text-slate-100">
            <Bell className="w-4 h-4 text-[#FF5238] dark:text-blue-400" />
            <span>Уведомления и громкость</span>
          </div>

          <motion.button
            whileTap={{ scale: 0.97 }}
            type="button"
            onClick={() => {
              playNotificationSound(true, notifVolume);
              showLiveNotification({
                id: `test-banner-${Date.now()}`,
                type: 'message',
                actorId: user.id,
                actorName: profile.full_name,
                actorAvatar: profile.avatar_url,
                actorUsername: profile.username,
                title: profile.full_name || 'MessageMe',
                body: 'Так выглядят живые визуальные уведомления о сообщениях и событиях!',
              });
            }}
            className="h-9 px-3 rounded-xl bg-[#FFF2EF] dark:bg-blue-500/15 text-[#FF5238] dark:text-blue-400 hover:bg-[#FFE6E0] dark:hover:bg-blue-500/25 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Volume2 className="w-3.5 h-3.5" />
            <span>Тест уведомления</span>
          </motion.button>
        </div>

        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          <div className="py-3 flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Звуковые сигналы
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Воспроизводить звук при новых уведомлениях и сообщениях
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={soundsOn}
              onClick={handleToggleSound}
              className={`relative w-11 h-6 rounded-full transition-colors cursor-pointer shrink-0 ${
                soundsOn
                  ? 'bg-[#FF5238] dark:bg-blue-600'
                  : 'bg-slate-300 dark:bg-slate-700'
              }`}
            >
              <span
                className={`block w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                  soundsOn ? 'translate-x-5.5' : 'translate-x-0.5'
                }`}
              />
            </button>
          </div>

          {/* Регулятор громкости уведомлений */}
          <div className="py-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                <Volume2 className="w-4 h-4 text-[#FF5238] dark:text-blue-400" />
                <span>Громкость уведомлений</span>
              </div>
              <div className="flex items-center gap-1">
                {[
                  { label: 'Выкл', val: 0 },
                  { label: '35%', val: 0.35 },
                  { label: '70%', val: 0.7 },
                  { label: '100%', val: 1 },
                ].map((preset) => {
                  const current = soundsOn ? notifVolume : 0;
                  const active = Math.abs(current - preset.val) < 0.03;
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => {
                        handleNotifVolumeChange(preset.val);
                        if (preset.val > 0) playNotificationSound(true, preset.val);
                      }}
                      className={`px-2 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer tabular-nums ${
                        active
                          ? 'bg-[#FF5238] dark:bg-blue-600 text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            </div>
            <VolumeSlider
              value={soundsOn ? notifVolume : 0}
              onChange={handleNotifVolumeChange}
              onCommit={(v) => {
                if (v > 0) playNotificationSound(true, v);
              }}
              label="Громкость уведомлений"
            />
          </div>

          {/* Регулятор громкости MP3 плеера */}
          <div className="py-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                <Music className="w-4 h-4 text-[#FF5238] dark:text-blue-400" />
                <span>Громкость MP3-плеера</span>
              </div>
              <div className="flex items-center gap-1">
                {[
                  { label: 'Выкл', val: 0 },
                  { label: '50%', val: 0.5 },
                  { label: '85%', val: 0.85 },
                  { label: '100%', val: 1 },
                ].map((preset) => {
                  const active = Math.abs(playerVolume - preset.val) < 0.03;
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => handlePlayerVolumeChange(preset.val)}
                      className={`px-2 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer tabular-nums ${
                        active
                          ? 'bg-[#FF5238] dark:bg-blue-600 text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            </div>
            <VolumeSlider
              value={playerVolume}
              onChange={handlePlayerVolumeChange}
              label="Громкость MP3-плеера"
            />
          </div>

          {notificationItems.map((item) => {
            const enabled = profile[item.key];
            return (
              <div key={item.key} className="py-3 flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {item.title}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {item.subtitle}
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={enabled}
                  onClick={() => handleTogglePref(item.key)}
                  className={`relative w-11 h-6 rounded-full transition-colors cursor-pointer shrink-0 ${
                    enabled
                      ? 'bg-[#FF5238] dark:bg-blue-600'
                      : 'bg-slate-300 dark:bg-slate-700'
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

          <div className="py-3 flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Видимость статуса «в сети»
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Показывать другим, когда вы онлайн и во сколько были в сети
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={profile.show_last_seen !== false}
              onClick={async () => {
                if (savingPrefs) return;
                const nextVal = profile.show_last_seen === false;
                setProfileState({ ...profile, show_last_seen: nextVal });
                setSavingPrefs(true);
                try {
                  const updated = await updateLastSeenVisibility(user.id, nextVal);
                  setProfileState(updated);
                  showToast(
                    nextVal ? 'Время визита видно всем' : 'Время визита скрыто («был(а) недавно»)',
                    'info'
                  );
                } catch (err) {
                  setProfileState(profile);
                  showToast(translateError(err), 'error');
                } finally {
                  setSavingPrefs(false);
                }
              }}
              className={`relative w-11 h-6 rounded-full transition-colors cursor-pointer shrink-0 ${
                profile.show_last_seen !== false
                  ? 'bg-[#FF5238] dark:bg-blue-600'
                  : 'bg-slate-300 dark:bg-slate-700'
              }`}
            >
              <span
                className={`block w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                  profile.show_last_seen !== false ? 'translate-x-5.5' : 'translate-x-0.5'
                }`}
              />
            </button>
          </div>
        </div>
      </section>

      {/* Профиль и аккаунт */}
      <section className="mm-card p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2.5 text-sm font-bold text-slate-900 dark:text-slate-100">
          <User className="w-4 h-4 text-[#FF5238] dark:text-blue-400" />
          <span>Профиль и пароль</span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 py-2 border-b border-slate-100 dark:border-slate-800">
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <Mail className="w-3.5 h-3.5" />
              Электронная почта
            </p>
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
              {user.email}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setEditProfileOpen(true)}
            className="h-10 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
          >
            Редактировать профиль
          </button>
        </div>

        {/* Смена пароля */}
        <form onSubmit={handleChangePassword} className="space-y-3 pt-1">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
            <KeyRound className="w-3.5 h-3.5 text-[#FF5238] dark:text-blue-400" />
            <span>Смена пароля</span>
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Новый пароль (мин. 8 симв.)"
              className="h-11 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:bg-white dark:focus:bg-slate-800 focus:outline-none focus:border-[#FF5238] dark:focus:border-blue-500"
            />
            <input
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Повторите пароль"
              className="h-11 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:bg-white dark:focus:bg-slate-800 focus:outline-none focus:border-[#FF5238] dark:focus:border-blue-500"
            />
          </div>
          <button
            type="submit"
            disabled={savingPassword || !newPassword}
            className="h-10 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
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

      {/* Безопасность и выход */}
      <section className="mm-card p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl bg-[#FFF2EF] dark:bg-blue-500/15 text-[#FF5238] dark:text-blue-400 flex items-center justify-center shrink-0">
            <Shield className="w-4 h-4" />
          </div>
          <div>
            <p className="text-sm font-bold text-slate-900 dark:text-slate-100">Выход из сессии</p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Завершить текущий сеанс (вы можете сохранить быстрый вход)
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setConfirmSignOut(true)}
          className="h-10 px-4 rounded-xl bg-red-50 hover:bg-red-100 dark:bg-red-500/15 dark:hover:bg-red-500/25 text-red-700 dark:text-red-300 text-xs font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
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
        description={
          rememberMe
            ? 'Ваш аккаунт останется в списке быстрого входа — вы сможете вернуться в один клик.'
            : 'Сеанс работы на этом устройстве будет завершён.'
        }
        confirmLabel="Выйти"
        danger={false}
        onConfirm={() => signOut({ forgetAccount: !rememberMe })}
        onCancel={() => setConfirmSignOut(false)}
      />
    </div>
  );
}
