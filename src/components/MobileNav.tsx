import { AnimatePresence, motion } from 'motion/react';
import {
  Bell,
  Clapperboard,
  Gem,
  Home,
  Megaphone,
  MessageCircle,
  Moon,
  PenSquare,
  Search,
  Settings,
  Shield,
  Sun,
  User,
  Users,
} from 'lucide-react';
import { useTheme } from '../contexts/ThemeContext';
import type { AppRoute } from '../types';
import { BrandLogo } from './BrandLogo';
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

  return (
    <header className="md:hidden sticky top-0 z-30 h-12 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-neutral-200/80 dark:border-slate-800 px-3 flex items-center justify-between gap-1">
      <button
        type="button"
        onClick={() => onNavigate('feed')}
        className="cursor-pointer min-h-[40px] flex items-center shrink-0"
      >
        <BrandLogo size="sm" />
      </button>

      <div className="flex items-center gap-0.5 shrink-0">
        <motion.button
          whileTap={{ scale: 0.94 }}
          type="button"
          onClick={onOpenComposer}
          aria-label="Создать запись"
          className="h-9 px-2.5 mr-0.5 rounded-xl bg-[#FF5238] dark:bg-blue-600 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
        >
          <PenSquare className="w-3.5 h-3.5" />
          <span className="hidden min-[400px]:inline">Пост</span>
        </motion.button>

        <motion.button
          whileTap={{ scale: 0.9 }}
          type="button"
          onClick={() => onNavigate('notifications')}
          aria-label="Уведомления"
          className="relative w-9 h-9 rounded-xl text-neutral-600 dark:text-slate-300 hover:bg-neutral-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
        >
          <Bell className="w-4 h-4" />
          {unreadNotifications > 0 && (
            <span className="absolute top-1 right-1 min-w-[15px] h-[15px] px-1 rounded-full bg-[#FF5238] dark:bg-blue-600 text-white text-[9px] font-bold flex items-center justify-center tabular-nums">
              {unreadNotifications > 9 ? '9+' : unreadNotifications}
            </span>
          )}
        </motion.button>

        <motion.button
          whileTap={{ scale: 0.9 }}
          type="button"
          onClick={() => onNavigate('search')}
          aria-label="Поиск"
          className="w-9 h-9 rounded-xl text-neutral-600 dark:text-slate-300 hover:bg-neutral-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
        >
          <Search className="w-4 h-4" />
        </motion.button>

        <SoundMixerButton placement="topbar" />

        <motion.button
          whileTap={{ scale: 0.9 }}
          type="button"
          onClick={onOpenAccountSwitcher}
          aria-label="Аккаунты и твинки"
          className="relative w-9 h-9 rounded-xl text-neutral-600 dark:text-slate-300 hover:bg-neutral-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
        >
          <Users className="w-4 h-4" />
          {savedAccountsCount > 1 && (
            <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#FF5238] dark:bg-blue-500" />
          )}
        </motion.button>

        <motion.button
          whileTap={{ scale: 0.9 }}
          type="button"
          onClick={() => onNavigate('store')}
          aria-label="Донат и магазин"
          className="w-9 h-9 rounded-xl text-amber-500 dark:text-amber-400 hover:bg-neutral-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
        >
          <Gem className="w-4 h-4" />
        </motion.button>

        {isAdmin && (
          <motion.button
            whileTap={{ scale: 0.9 }}
            type="button"
            onClick={() => onNavigate('admin')}
            aria-label="Админ-панель"
            className="w-9 h-9 rounded-xl text-[#FF5238] dark:text-blue-400 hover:bg-neutral-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
          >
            <Shield className="w-4 h-4" />
          </motion.button>
        )}

        <motion.button
          whileTap={{ scale: 0.9 }}
          type="button"
          onClick={toggleTheme}
          aria-label="Переключить тему"
          className="w-9 h-9 rounded-xl text-neutral-600 dark:text-slate-300 hover:bg-neutral-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
        >
          {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </motion.button>

        <motion.button
          whileTap={{ scale: 0.9 }}
          type="button"
          onClick={() => onNavigate('settings')}
          aria-label="Настройки"
          className="w-9 h-9 rounded-xl text-neutral-600 dark:text-slate-300 hover:bg-neutral-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
        >
          <Settings className="w-4 h-4" />
        </motion.button>
      </div>
    </header>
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
      className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-14 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-neutral-200/90 dark:border-slate-800 grid grid-cols-5 items-center px-1"
    >
      {items.map((item) => {
        const Icon = item.icon;
        const active = currentRoute === item.id;
        return (
          <motion.button
            key={item.id}
            whileTap={{ scale: 0.9 }}
            type="button"
            onClick={() => onNavigate(item.id)}
            className={`relative flex flex-col items-center justify-center min-h-[44px] h-full gap-0.5 cursor-pointer transition-colors ${
              active
                ? 'text-[#FF5238] dark:text-blue-400'
                : 'text-neutral-500 dark:text-slate-400'
            }`}
          >
            {active && (
              <motion.span
                layoutId="mobile-bottom-indicator"
                transition={{ type: 'spring', stiffness: 500, damping: 35 }}
                className="absolute top-0 w-8 h-0.5 rounded-full bg-[#FF5238] dark:bg-blue-400"
              />
            )}
            <div className="relative">
              <Icon className="w-5 h-5" strokeWidth={active ? 2.3 : 1.8} />
              <AnimatePresence>
                {item.badge !== undefined && item.badge > 0 && (
                  <motion.span
                    initial={{ scale: 0.4, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 0.4, opacity: 0 }}
                    transition={{ type: 'spring', stiffness: 500, damping: 24 }}
                    className="absolute -top-1 -right-2 min-w-[16px] h-4 px-1 rounded-full bg-[#FF5238] dark:bg-blue-600 text-white text-[9px] font-bold flex items-center justify-center tabular-nums"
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
