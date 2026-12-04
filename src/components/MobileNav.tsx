import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Bell,
  ChevronRight,
  Clapperboard,
  Gem,
  Home,
  Megaphone,
  Menu,
  MessageCircle,
  Moon,
  PenSquare,
  Search,
  Settings,
  Shield,
  Sun,
  User,
  Users,
  X,
} from 'lucide-react';
import { useTheme } from '../contexts/ThemeContext';
import type { AppRoute } from '../types';
import { BrandLogo } from './BrandLogo';
import { PWAInstallButton } from './PWAInstallButton';
import { SoundMixerButton } from './SoundMixerButton';

interface MobileNavProps {
  currentRoute: AppRoute;
  unreadNotifications: number;
  unreadMessages: number;
  onNavigate: (route: AppRoute) => void;
  onOpenComposer: () => void;
}

export function MobileTopBar({
  isAdmin,
  savedAccountsCount,
  unreadNotifications,
  onNavigate,
  onOpenComposer,
  onOpenAccountSwitcher,
}: {
  isAdmin: boolean;
  savedAccountsCount: number;
  unreadNotifications: number;
  onNavigate: (route: AppRoute) => void;
  onOpenComposer: () => void;
  onOpenAccountSwitcher: () => void;
}) {
  const { isDark, toggleTheme } = useTheme();
  const [menuOpen, setMenuOpen] = useState(false);

  const navigateFromMenu = (route: AppRoute) => {
    setMenuOpen(false);
    onNavigate(route);
  };

  return (
    <>
      <header className="md:hidden sticky top-0 z-30 h-12 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800 px-3 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => onNavigate('feed')}
          className="cursor-pointer min-h-[44px] flex items-center shrink-0"
        >
          <BrandLogo size="sm" />
        </button>

        <div className="flex items-center gap-0.5 shrink-0">
          <motion.button
            whileTap={{ scale: 0.95 }}
            type="button"
            onClick={onOpenComposer}
            aria-label="Создать запись"
            className="h-10 min-h-[40px] px-3 rounded-xl bg-[#FF5238] hover:bg-[#E03521] dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <PenSquare className="w-3.5 h-3.5" />
            <span>Пост</span>
          </motion.button>

          <motion.button
            whileTap={{ scale: 0.92 }}
            type="button"
            onClick={() => onNavigate('search')}
            aria-label="Поиск"
            className="w-11 h-11 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
          >
            <Search className="w-[18px] h-[18px]" />
          </motion.button>

          <motion.button
            whileTap={{ scale: 0.92 }}
            type="button"
            onClick={() => onNavigate('notifications')}
            aria-label="Уведомления"
            className="relative w-11 h-11 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
          >
            <Bell className="w-[18px] h-[18px]" />
            {unreadNotifications > 0 && (
              <span className="absolute top-1.5 right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-[#FF5238] dark:bg-blue-600 text-white text-[9px] font-bold flex items-center justify-center tabular-nums">
                {unreadNotifications > 9 ? '9+' : unreadNotifications}
              </span>
            )}
          </motion.button>

          <motion.button
            whileTap={{ scale: 0.92 }}
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            aria-label="Дополнительное меню"
            aria-expanded={menuOpen}
            className={`w-11 h-11 rounded-xl flex items-center justify-center cursor-pointer transition-colors ${
              menuOpen
                ? 'bg-[#FFF2EF] dark:bg-blue-950/70 text-[#FF5238] dark:text-blue-400'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            {menuOpen ? <X className="w-[18px] h-[18px]" /> : <Menu className="w-[18px] h-[18px]" />}
          </motion.button>
        </div>
      </header>

      {/* Выдвижной мобильный лист быстрых инструментов */}
      <AnimatePresence>
        {menuOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="md:hidden fixed inset-0 z-40 bg-black/45 backdrop-blur-xs flex items-end"
            onClick={() => setMenuOpen(false)}
          >
            <motion.div
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', stiffness: 420, damping: 36 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full bg-white dark:bg-slate-900 rounded-t-3xl border-t border-slate-200 dark:border-slate-800 px-4 pt-2.5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] space-y-3 max-h-[82dvh] overflow-y-auto shadow-2xl"
            >
              <div className="w-10 h-1 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto" />

              <div className="flex items-center justify-between pt-1">
                <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                  Меню и инструменты
                </h2>
                <button
                  type="button"
                  onClick={() => setMenuOpen(false)}
                  aria-label="Закрыть меню"
                  className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-1.5">
                <button
                  type="button"
                  onClick={() => navigateFromMenu('store')}
                  className="w-full min-h-[46px] px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-between gap-3 cursor-pointer"
                >
                  <span className="flex items-center gap-3 text-sm font-semibold text-slate-900 dark:text-slate-100">
                    <Gem className="w-4 h-4 text-amber-500" />
                    Донат и магазин
                  </span>
                  <ChevronRight className="w-4 h-4 text-slate-400" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenAccountSwitcher();
                  }}
                  className="w-full min-h-[46px] px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-between gap-3 cursor-pointer"
                >
                  <span className="flex items-center gap-3 text-sm font-semibold text-slate-900 dark:text-slate-100">
                    <Users className="w-4 h-4 text-[#FF5238] dark:text-blue-400" />
                    Аккаунты и твинки
                  </span>
                  <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                    {savedAccountsCount > 1 ? `${savedAccountsCount} сохр.` : 'Сменить'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={toggleTheme}
                  className="w-full min-h-[46px] px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-between gap-3 cursor-pointer"
                >
                  <span className="flex items-center gap-3 text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {isDark ? (
                      <Sun className="w-4 h-4 text-amber-400" />
                    ) : (
                      <Moon className="w-4 h-4 text-indigo-500" />
                    )}
                    Оформление
                  </span>
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    {isDark ? 'Тёмно-синяя' : 'Светлая'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => navigateFromMenu('settings')}
                  className="w-full min-h-[46px] px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-between gap-3 cursor-pointer"
                >
                  <span className="flex items-center gap-3 text-sm font-semibold text-slate-900 dark:text-slate-100">
                    <Settings className="w-4 h-4 text-slate-500 dark:text-slate-300" />
                    Настройки
                  </span>
                  <ChevronRight className="w-4 h-4 text-slate-400" />
                </button>

                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => navigateFromMenu('admin')}
                    className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#FFF2EF] dark:bg-blue-950/60 flex items-center justify-between gap-3 cursor-pointer"
                  >
                    <span className="flex items-center gap-3 text-sm font-semibold text-[#D93822] dark:text-blue-300">
                      <Shield className="w-4 h-4" />
                      Админ-панель
                    </span>
                    <ChevronRight className="w-4 h-4 text-[#FF5238] dark:text-blue-400" />
                  </button>
                )}

                <PWAInstallButton
                  variant="mobile-menu"
                  onActionTaken={() => setMenuOpen(false)}
                />
              </div>

              <SoundMixerButton placement="inline" />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

export function MobileBottomNav({
  currentRoute,
  unreadMessages,
  onNavigate,
}: MobileNavProps) {
  const items: Array<{
    id: AppRoute;
    label: string;
    icon: typeof Home;
    badge?: number;
  }> = [
    { id: 'feed', label: 'Лента', icon: Home },
    { id: 'reels', label: 'Рилсы', icon: Clapperboard },
    { id: 'messages', label: 'Чаты', icon: MessageCircle, badge: unreadMessages },
    { id: 'channels', label: 'Каналы', icon: Megaphone },
    { id: 'profile', label: 'Профиль', icon: User },
  ];

  return (
    <nav
      aria-label="Мобильная навигация"
      className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-[calc(3.25rem+env(safe-area-inset-bottom))] pb-[env(safe-area-inset-bottom)] bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200/85 dark:border-slate-800 grid grid-cols-5 items-center px-1"
    >
      {items.map((item) => {
        const Icon = item.icon;
        const active = currentRoute === item.id;
        return (
          <motion.button
            key={item.id}
            whileTap={{ scale: 0.92 }}
            type="button"
            onClick={() => onNavigate(item.id)}
            className={`relative flex flex-col items-center justify-center min-h-[44px] h-full gap-0.5 cursor-pointer transition-colors ${
              active
                ? 'text-[#FF5238] dark:text-blue-400'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            {active && (
              <motion.span
                layoutId="mobile-bottom-indicator"
                transition={{ type: 'spring', stiffness: 500, damping: 35 }}
                className="absolute top-0 w-7 h-0.5 rounded-full bg-[#FF5238] dark:bg-blue-400"
              />
            )}
            <div className="relative">
              <Icon className="w-[19px] h-[19px]" strokeWidth={active ? 2.25 : 1.85} />
              <AnimatePresence>
                {item.badge !== undefined && item.badge > 0 && (
                  <motion.span
                    initial={{ scale: 0.4, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 0.4, opacity: 0 }}
                    transition={{ duration: 0.14 }}
                    className="absolute -top-1 -right-2 min-w-[15px] h-[15px] px-1 rounded-full bg-[#FF5238] dark:bg-blue-600 text-white text-[9px] font-bold flex items-center justify-center tabular-nums"
                  >
                    {item.badge > 9 ? '9+' : item.badge}
                  </motion.span>
                )}
              </AnimatePresence>
            </div>
            <span className="text-[10px] font-medium leading-none">{item.label}</span>
          </motion.button>
        );
      })}
    </nav>
  );
}
