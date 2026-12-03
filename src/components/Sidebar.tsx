import {
  Bell,
  Home,
  LogOut,
  MessageCircle,
  PenSquare,
  Search,
  Settings,
  User,
} from 'lucide-react';
import type { AppRoute, Profile } from '../types';
import { BrandLogo } from './BrandLogo';
import { Avatar } from './Avatar';

interface SidebarProps {
  currentRoute: AppRoute;
  profile: Profile;
  unreadNotifications: number;
  unreadMessages: number;
  onNavigate: (route: AppRoute) => void;
  onOpenComposer: () => void;
  onSignOut: () => void;
}

export function Sidebar({
  currentRoute,
  profile,
  unreadNotifications,
  unreadMessages,
  onNavigate,
  onOpenComposer,
  onSignOut,
}: SidebarProps) {
  const navItems: Array<{
    id: AppRoute;
    label: string;
    icon: typeof Home;
    badge?: number;
  }> = [
    { id: 'feed', label: 'Главная', icon: Home },
    { id: 'messages', label: 'Сообщения', icon: MessageCircle, badge: unreadMessages },
    { id: 'search', label: 'Поиск', icon: Search },
    { id: 'notifications', label: 'Уведомления', icon: Bell, badge: unreadNotifications },
    { id: 'profile', label: 'Мой профиль', icon: User },
    { id: 'settings', label: 'Настройки', icon: Settings },
  ];

  return (
    <aside className="hidden md:flex md:w-20 xl:w-[260px] shrink-0 flex-col justify-between sticky top-0 h-screen bg-white border-r border-neutral-200/80 px-3 xl:px-5 py-6">
      <div>
        <div className="px-2 xl:px-2 mb-7 flex items-center justify-center xl:justify-start">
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
        </div>

        <nav className="space-y-1" aria-label="Основная навигация">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = currentRoute === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                title={item.label}
                className={`w-full flex items-center justify-center xl:justify-between gap-3 px-3 xl:px-3.5 h-11 rounded-xl text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[#FFF2EF] text-[#E03521] font-semibold'
                    : 'text-neutral-600 hover:bg-neutral-100/80 hover:text-[#141416]'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon
                    className={`w-5 h-5 shrink-0 ${active ? 'text-[#FF5238]' : ''}`}
                    strokeWidth={active ? 2.25 : 1.9}
                  />
                  <span className="hidden xl:inline truncate">{item.label}</span>
                </span>

                {item.badge !== undefined && item.badge > 0 && (
                  <span className="hidden xl:inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-[#FF5238] text-white text-[11px] font-bold tabular-nums">
                    {item.badge > 99 ? '99+' : item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="mt-5">
          <button
            type="button"
            onClick={onOpenComposer}
            className="w-full h-11 rounded-xl bg-gradient-to-r from-[#FF5238] to-[#FF7A2F] hover:from-[#EB3B22] hover:to-[#FF661A] text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-sm shadow-[#FF5238]/20 transition-all cursor-pointer whitespace-nowrap"
          >
            <PenSquare className="w-4 h-4 shrink-0" />
            <span className="hidden xl:inline">Новая запись</span>
          </button>
        </div>
      </div>

      {/* Нижний блок профиля */}
      <div className="pt-4 border-t border-neutral-100 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => onNavigate('profile')}
          className="flex items-center gap-2.5 min-w-0 flex-1 p-1.5 rounded-xl hover:bg-neutral-100/70 transition-colors cursor-pointer text-left"
        >
          <Avatar
            src={profile.avatar_url}
            name={profile.full_name}
            username={profile.username}
            size="sm"
          />
          <div className="hidden xl:block min-w-0 flex-1">
            <p className="text-sm font-semibold text-[#141416] truncate">{profile.full_name}</p>
            <p className="text-xs text-neutral-500 font-mono truncate">@{profile.username}</p>
          </div>
        </button>

        <button
          type="button"
          onClick={onSignOut}
          title="Выйти из аккаунта"
          aria-label="Выйти из аккаунта"
          className="hidden xl:flex w-9 h-9 rounded-xl items-center justify-center text-neutral-400 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer shrink-0"
        >
          <LogOut className="w-4 h-4" />
        </button>
      </div>
    </aside>
  );
}
