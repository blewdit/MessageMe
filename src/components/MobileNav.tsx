import { Bell, Home, MessageCircle, PenSquare, Search, Settings, User } from 'lucide-react';
import type { AppRoute } from '../types';
import { BrandLogo } from './BrandLogo';

interface MobileNavProps {
  currentRoute: AppRoute;
  unreadNotifications: number;
  unreadMessages: number;
  onNavigate: (route: AppRoute) => void;
  onOpenComposer: () => void;
}

export function MobileTopBar({
  onNavigate,
  onOpenComposer,
}: {
  onNavigate: (route: AppRoute) => void;
  onOpenComposer: () => void;
}) {
  return (
    <header className="md:hidden sticky top-0 z-30 h-12 bg-white/95 backdrop-blur-md border-b border-neutral-200/80 px-4 flex items-center justify-between">
      <button
        type="button"
        onClick={() => onNavigate('feed')}
        className="cursor-pointer"
      >
        <BrandLogo size="sm" />
      </button>

      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={onOpenComposer}
          aria-label="Создать запись"
          className="h-9 px-3 rounded-xl bg-[#FF5238] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
        >
          <PenSquare className="w-3.5 h-3.5" />
          <span>Пост</span>
        </button>
        <button
          type="button"
          onClick={() => onNavigate('settings')}
          aria-label="Настройки"
          className="w-9 h-9 rounded-xl text-neutral-600 hover:bg-neutral-100 flex items-center justify-center cursor-pointer"
        >
          <Settings className="w-4 h-4" />
        </button>
      </div>
    </header>
  );
}

export function MobileBottomNav({
  currentRoute,
  unreadNotifications,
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
    { id: 'search', label: 'Поиск', icon: Search },
    { id: 'messages', label: 'Чаты', icon: MessageCircle, badge: unreadMessages },
    { id: 'notifications', label: 'События', icon: Bell, badge: unreadNotifications },
    { id: 'profile', label: 'Профиль', icon: User },
  ];

  return (
    <nav
      aria-label="Мобильная навигация"
      className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-14 bg-white/95 backdrop-blur-md border-t border-neutral-200/90 grid grid-cols-5 items-center px-1"
    >
      {items.map((item) => {
        const Icon = item.icon;
        const active = currentRoute === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onNavigate(item.id)}
            className={`relative flex flex-col items-center justify-center h-full gap-0.5 cursor-pointer transition-colors ${
              active ? 'text-[#FF5238]' : 'text-neutral-500'
            }`}
          >
            <div className="relative">
              <Icon className="w-5 h-5" strokeWidth={active ? 2.3 : 1.8} />
              {item.badge !== undefined && item.badge > 0 && (
                <span className="absolute -top-1 -right-2 min-w-[16px] h-4 px-1 rounded-full bg-[#FF5238] text-white text-[9px] font-bold flex items-center justify-center tabular-nums">
                  {item.badge > 9 ? '9+' : item.badge}
                </span>
              )}
            </div>
            <span className="text-[10px] font-medium leading-none">{item.label}</span>
          </button>
        );
      })}
    </nav>
  );
}
