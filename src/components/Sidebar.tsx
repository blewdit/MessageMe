import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeftRight,
  Bell,
  Clapperboard,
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
import { PWAInstallButton } from './PWAInstallButton';
import { SoundMixerButton } from './SoundMixerButton';
import { VerifiedBadge } from './VerifiedBadge';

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

interface NavItem {
  id: AppRoute;
  label: string;
  icon: typeof Home;
  badge?: number;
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

  const sections: Array<{ title: string; items: NavItem[] }> = [
    {
      title: 'Обзор',
      items: [
        { id: 'feed', label: 'Главная', icon: Home },
        { id: 'reels', label: 'Рилсы', icon: Clapperboard },
        { id: 'search', label: 'Поиск', icon: Search },
      ],
    },
    {
      title: 'Общение',
      items: [
        { id: 'messages', label: 'Сообщения', icon: MessageCircle, badge: unreadMessages },
        { id: 'channels', label: 'Каналы', icon: Megaphone },
        { id: 'notifications', label: 'Уведомления', icon: Bell, badge: unreadNotifications },
      ],
    },
    {
      title: 'Профиль и сервис',
      items: [
        { id: 'store', label: 'Магазин', icon: Gem },
        { id: 'profile', label: 'Мой профиль', icon: User },
        { id: 'settings', label: 'Настройки', icon: Settings },
        ...(isAdmin ? [{ id: 'admin' as AppRoute, label: 'Админ-панель', icon: Shield }] : []),
      ],
    },
  ];

  return (
    <aside className="hidden md:flex md:w-20 xl:w-[264px] shrink-0 flex-col justify-between sticky top-0 h-screen bg-white dark:bg-slate-900 border-r border-slate-200/85 dark:border-slate-800/90 px-3 xl:px-4 py-5 overflow-y-auto thin-scrollbar">
      <div className="space-y-5">
        {/* Бренд и тема */}
        <div className="px-1.5 flex items-center justify-center xl:justify-between gap-2">
          <button
            type="button"
            onClick={() => onNavigate('feed')}
            className="cursor-pointer rounded-xl py-1 focus-visible:outline-none"
          >
            <span className="xl:hidden">
              <BrandLogo size="md" showWordmark={false} />
            </span>
            <span className="hidden xl:inline-flex">
              <BrandLogo size="md" showWordmark />
            </span>
          </button>

          <motion.button
            whileTap={{ scale: 0.92 }}
            type="button"
            onClick={toggleTheme}
            title={isDark ? 'Светлая тема' : 'Тёмно-синяя тема'}
            aria-label="Переключить тему оформления"
            className="hidden xl:flex w-9 h-9 rounded-xl items-center justify-center text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-[#FF5238] dark:hover:text-blue-400 transition-colors cursor-pointer shrink-0"
          >
            <AnimatePresence mode="wait" initial={false}>
              <motion.span
                key={isDark ? 'sun' : 'moon'}
                initial={{ rotate: -30, scale: 0.7, opacity: 0 }}
                animate={{ rotate: 0, scale: 1, opacity: 1 }}
                exit={{ rotate: 30, scale: 0.7, opacity: 0 }}
                transition={{ duration: 0.15 }}
                className="inline-flex"
              >
                {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </motion.span>
            </AnimatePresence>
          </motion.button>
        </div>

        {/* Группированная навигация */}
        <nav className="space-y-4" aria-label="Основная навигация">
          {sections.map((section) => (
            <div key={section.title} className="space-y-0.5">
              <p className="hidden xl:block px-3 pb-1 text-[11px] font-medium text-slate-400 dark:text-slate-500">
                {section.title}
              </p>
              {section.items.map((item) => {
                const Icon = item.icon;
                const active = currentRoute === item.id;
                return (
                  <motion.button
                    key={item.id}
                    whileTap={{ scale: 0.98 }}
                    type="button"
                    onClick={() => onNavigate(item.id)}
                    title={item.label}
                    className={`relative w-full flex items-center justify-center xl:justify-between gap-3 px-3 h-10 rounded-xl text-[14px] transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'text-[#D93822] dark:text-blue-300 font-semibold'
                        : 'text-slate-600 dark:text-slate-300 font-medium hover:bg-slate-100/80 dark:hover:bg-slate-800/65 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="sidebar-active-pill"
                        transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                        className="absolute inset-0 rounded-xl bg-[#FFF2EF] dark:bg-blue-950/65"
                      />
                    )}

                    <span className="relative z-10 flex items-center gap-3 min-w-0">
                      <Icon
                        className={`w-[18px] h-[18px] shrink-0 ${
                          active ? 'text-[#FF5238] dark:text-blue-400' : ''
                        }`}
                        strokeWidth={active ? 2.2 : 1.85}
                      />
                      <span className="hidden xl:inline truncate">{item.label}</span>
                    </span>

                    <AnimatePresence>
                      {item.badge !== undefined && item.badge > 0 && (
                        <motion.span
                          initial={{ scale: 0.6, opacity: 0 }}
                          animate={{ scale: 1, opacity: 1 }}
                          exit={{ scale: 0.6, opacity: 0 }}
                          transition={{ duration: 0.15 }}
                          className="relative z-10 hidden xl:inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-[#FF5238] dark:bg-blue-600 text-white text-[11px] font-bold tabular-nums"
                        >
                          {item.badge > 99 ? '99+' : item.badge}
                        </motion.span>
                      )}
                    </AnimatePresence>

                    {item.badge !== undefined && item.badge > 0 && (
                      <span className="xl:hidden absolute top-2 right-2 w-2 h-2 rounded-full bg-[#FF5238] dark:bg-blue-500 ring-2 ring-white dark:ring-slate-900" />
                    )}
                  </motion.button>
                );
              })}
            </div>
          ))}
        </nav>

        {/* Действия */}
        <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80 space-y-2">
          <motion.button
            whileTap={{ scale: 0.98 }}
            type="button"
            onClick={onOpenComposer}
            className="w-full h-10 rounded-xl bg-[#FF5238] hover:bg-[#E03521] dark:bg-blue-600 dark:hover:bg-blue-500 text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-[0_2px_8px_rgba(255,82,56,0.2)] dark:shadow-[0_2px_8px_rgba(37,99,235,0.25)] transition-colors cursor-pointer whitespace-nowrap"
          >
            <PenSquare className="w-4 h-4 shrink-0" />
            <span className="hidden xl:inline">Новая запись</span>
          </motion.button>

          <div className="grid grid-cols-1 gap-1.5">
            <motion.button
              whileTap={{ scale: 0.98 }}
              type="button"
              onClick={onOpenAccountSwitcher}
              title="Сменить аккаунт (твинки)"
              className="w-full h-10 rounded-xl border border-slate-200/90 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/70 text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
            >
              <ArrowLeftRight className="w-3.5 h-3.5 text-[#FF5238] dark:text-blue-400 shrink-0" />
              <span className="hidden xl:inline tabular-nums">
                Твинки {savedAccountsCount > 1 ? `(${savedAccountsCount})` : ''}
              </span>
            </motion.button>

            <SoundMixerButton placement="sidebar" />

            <PWAInstallButton variant="sidebar" />

            <motion.button
              whileTap={{ scale: 0.96 }}
              type="button"
              onClick={toggleTheme}
              aria-label="Переключить тему"
              className="xl:hidden w-full h-10 rounded-xl border border-slate-200/90 dark:border-slate-800 text-slate-500 dark:text-slate-300 flex items-center justify-center cursor-pointer"
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </motion.button>
          </div>
        </div>
      </div>

      {/* Нижний блок профиля */}
      <div className="pt-4 mt-4 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => onNavigate('profile')}
          className="flex items-center gap-2.5 min-w-0 flex-1 p-1.5 rounded-xl hover:bg-slate-100/75 dark:hover:bg-slate-800/70 transition-colors cursor-pointer text-left"
        >
          <Avatar
            src={profile.avatar_url}
            name={profile.full_name}
            username={profile.username}
            frame={profile.active_frame}
            size="sm"
          />
          <div className="hidden xl:block min-w-0 flex-1">
            <div className="flex items-center gap-1 min-w-0">
              <p className="text-[13px] font-semibold text-slate-900 dark:text-slate-100 truncate">
                {profile.full_name}
              </p>
              {profile.is_verified && <VerifiedBadge size="xs" />}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-mono truncate">
              @{profile.username}
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={onSignOut}
          title="Выйти из аккаунта"
          aria-label="Выйти из аккаунта"
          className="hidden xl:flex w-9 h-9 rounded-xl items-center justify-center text-slate-400 dark:text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 transition-colors cursor-pointer shrink-0"
        >
          <LogOut className="w-4 h-4" />
        </button>
      </div>
    </aside>
  );
}
