import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeftRight,
  Bell,
  Gem,
  Home,
  LogOut,
  Megaphone,
  MessageCircle,
  Moon,
  PenSquare,
  Search,
  Settings,
  Shield,
  Sun,
  User,
} from 'lucide-react';
import { useTheme } from '../contexts/ThemeContext';
import type { AppRoute, Profile } from '../types';
import { BrandLogo } from './BrandLogo';
import { Avatar } from './Avatar';
import { SoundMixerButton } from './SoundMixerButton';

interface SidebarProps {
  currentRoute: AppRoute;
  profile: Profile;
  unreadNotifications: number;
  unreadMessages: number;
  savedAccountsCount: number;
  onNavigate: (route: AppRoute) => void;
  onOpenComposer: () => void;
  onOpenAccountSwitcher: () => void;
  onSignOut: () => void;
}

export function Sidebar({
  currentRoute,
  profile,
  unreadNotifications,
  unreadMessages,
  savedAccountsCount,
  onNavigate,
  onOpenComposer,
  onOpenAccountSwitcher,
  onSignOut,
}: SidebarProps) {
  const { isDark, toggleTheme } = useTheme();
  const isAdmin = profile.role === 'admin';

  const navItems: Array<{
    id: AppRoute;
    label: string;
    icon: typeof Home;
    badge?: number;
  }> = [
    { id: 'feed', label: 'Главная', icon: Home },
    { id: 'messages', label: 'Сообщения', icon: MessageCircle, badge: unreadMessages },
    { id: 'channels', label: 'Каналы', icon: Megaphone },
    { id: 'search', label: 'Поиск', icon: Search },
    { id: 'notifications', label: 'Уведомления', icon: Bell, badge: unreadNotifications },
    { id: 'store', label: 'Донат и PRO', icon: Gem },
    { id: 'profile', label: 'Мой профиль', icon: User },
    { id: 'settings', label: 'Настройки', icon: Settings },
    ...(isAdmin ? [{ id: 'admin' as AppRoute, label: 'Админ-панель', icon: Shield }] : []),
  ];

  return (
    <aside className="hidden md:flex md:w-20 xl:w-[260px] shrink-0 flex-col justify-between sticky top-0 h-screen bg-white dark:bg-slate-900 border-r border-neutral-200/80 dark:border-slate-800 px-3 xl:px-5 py-6">
      <div>
        <div className="px-2 mb-7 flex items-center justify-center xl:justify-between gap-2">
          <button
            type="button"
            onClick={() => onNavigate('feed')}
            className="cursor-pointer focus-visible:outline-none"
          >
            <span className="xl:hidden">
              <BrandLogo size="md" showWordmark={false} />
            </span>
            <span className="hidden xl:inline-flex">
              <BrandLogo size="md" showWordmark />
            </span>
          </button>

          <motion.button
            whileHover={{ rotate: 12, scale: 1.06 }}
            whileTap={{ scale: 0.9 }}
            type="button"
            onClick={toggleTheme}
            title={isDark ? 'Светлая тема' : 'Тёмно-синяя тема'}
            aria-label="Переключить тему оформления"
            className="hidden xl:flex w-9 h-9 rounded-xl items-center justify-center text-neutral-500 dark:text-slate-400 hover:bg-neutral-100 dark:hover:bg-slate-800 hover:text-[#FF5238] dark:hover:text-blue-400 transition-colors cursor-pointer shrink-0"
          >
            <AnimatePresence mode="wait" initial={false}>
              <motion.span
                key={isDark ? 'sun' : 'moon'}
                initial={{ rotate: -45, scale: 0.5, opacity: 0 }}
                animate={{ rotate: 0, scale: 1, opacity: 1 }}
                exit={{ rotate: 45, scale: 0.5, opacity: 0 }}
                transition={{ duration: 0.18 }}
                className="inline-flex"
              >
                {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </motion.span>
            </AnimatePresence>
          </motion.button>
        </div>

        <nav className="space-y-1" aria-label="Основная навигация">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = currentRoute === item.id;
            return (
              <motion.button
                key={item.id}
                whileTap={{ scale: 0.97 }}
                type="button"
                onClick={() => onNavigate(item.id)}
                title={item.label}
                className={`relative w-full flex items-center justify-center xl:justify-between gap-3 px-3 xl:px-3.5 h-11 rounded-xl text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'text-[#E03521] dark:text-blue-300 font-semibold'
                    : 'text-neutral-600 dark:text-slate-300 hover:bg-neutral-100/80 dark:hover:bg-slate-800/70 hover:text-[#141416] dark:hover:text-white'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="sidebar-active-pill"
                    transition={{ type: 'spring', stiffness: 450, damping: 34 }}
                    className="absolute inset-0 rounded-xl bg-[#FFF2EF] dark:bg-blue-950/70"
                  />
                )}

                <span className="relative z-10 flex items-center gap-3 min-w-0">
                  <Icon
                    className={`w-5 h-5 shrink-0 ${
                      active ? 'text-[#FF5238] dark:text-blue-400' : ''
                    }`}
                    strokeWidth={active ? 2.25 : 1.9}
                  />
                  <span className="hidden xl:inline truncate">{item.label}</span>
                </span>

                <AnimatePresence>
                  {item.badge !== undefined && item.badge > 0 && (
                    <motion.span
                      initial={{ scale: 0.5, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      exit={{ scale: 0.5, opacity: 0 }}
                      transition={{ type: 'spring', stiffness: 500, damping: 24 }}
                      className="relative z-10 hidden xl:inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-[#FF5238] dark:bg-blue-600 text-white text-[11px] font-bold tabular-nums"
                    >
                      {item.badge > 99 ? '99+' : item.badge}
                    </motion.span>
                  )}
                </AnimatePresence>
              </motion.button>
            );
          })}
        </nav>

        <div className="mt-5 space-y-2">
          <motion.button
            whileHover={{ y: -1 }}
            whileTap={{ scale: 0.97 }}
            type="button"
            onClick={onOpenComposer}
            className="w-full h-11 rounded-xl bg-gradient-to-r from-[#FF5238] to-[#FF7A2F] dark:from-blue-600 dark:to-blue-500 hover:opacity-95 text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-sm shadow-[#FF5238]/20 dark:shadow-blue-600/25 transition-all cursor-pointer whitespace-nowrap"
          >
            <PenSquare className="w-4 h-4 shrink-0" />
            <span className="hidden xl:inline">Новая запись</span>
          </motion.button>

          <motion.button
            whileTap={{ scale: 0.97 }}
            type="button"
            onClick={onOpenAccountSwitcher}
            title="Сменить аккаунт (твинки)"
            className="w-full h-10 rounded-xl border border-neutral-200 dark:border-slate-800 text-neutral-600 dark:text-slate-300 hover:bg-neutral-50 dark:hover:bg-slate-800/70 text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
          >
            <ArrowLeftRight className="w-3.5 h-3.5 text-[#FF5238] dark:text-blue-400 shrink-0" />
            <span className="hidden xl:inline">
              Твинки {savedAccountsCount > 1 ? `(${savedAccountsCount})` : ''}
            </span>
          </motion.button>

          <SoundMixerButton placement="sidebar" />

          <motion.button
            whileTap={{ scale: 0.95 }}
            type="button"
            onClick={toggleTheme}
            aria-label="Переключить тему"
            className="xl:hidden w-full h-10 rounded-xl border border-neutral-200 dark:border-slate-800 text-neutral-500 dark:text-slate-300 flex items-center justify-center cursor-pointer"
          >
            {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </motion.button>
        </div>
      </div>

      {/* Нижний блок профиля */}
      <div className="pt-4 border-t border-neutral-100 dark:border-slate-800 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => onNavigate('profile')}
          className="flex items-center gap-2.5 min-w-0 flex-1 p-1.5 rounded-xl hover:bg-neutral-100/70 dark:hover:bg-slate-800/70 transition-colors cursor-pointer text-left"
        >
          <Avatar
            src={profile.avatar_url}
            name={profile.full_name}
            username={profile.username}
            frame={profile.active_frame}
            size="sm"
          />
          <div className="hidden xl:block min-w-0 flex-1">
            <div className="flex items-center gap-1.5 min-w-0">
              <p className="text-sm font-semibold text-[#141416] dark:text-slate-100 truncate">
                {profile.full_name}
              </p>
              {profile.is_pro && (
                <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-300 text-[9px] font-extrabold shrink-0">
                  PRO
                </span>
              )}
            </div>
            <p className="text-xs text-neutral-500 dark:text-slate-400 font-mono truncate">
              @{profile.username}
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={onSignOut}
          title="Выйти из аккаунта"
          aria-label="Выйти из аккаунта"
          className="hidden xl:flex w-9 h-9 rounded-xl items-center justify-center text-neutral-400 dark:text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 transition-colors cursor-pointer shrink-0"
        >
          <LogOut className="w-4 h-4" />
        </button>
      </div>
    </aside>
  );
}
