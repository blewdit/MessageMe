import { useState } from 'react';
import { resolveMediaUrl } from '../lib/supabase';
import type { AvatarFrameId } from '../types';
import { getInitials } from '../utils/formatters';
import { isSafeHttpUrl } from '../utils/validators';

interface AvatarProps {
  src?: string | null;
  name?: string | null;
  username?: string | null;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  frame?: AvatarFrameId | null;
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<AvatarProps['size']>, string> = {
  xs: 'w-7 h-7 text-[11px]',
  sm: 'w-9 h-9 text-xs',
  md: 'w-11 h-11 text-sm',
  lg: 'w-16 h-16 text-lg',
  xl: 'w-24 h-24 text-2xl',
};

const FRAME_CLASSES: Record<AvatarFrameId, string> = {
  gold: 'ring-2 ring-amber-400 ring-offset-2 ring-offset-white dark:ring-offset-slate-900 shadow-[0_0_12px_rgba(251,191,36,0.45)]',
  neon: 'ring-2 ring-cyan-400 ring-offset-2 ring-offset-white dark:ring-offset-slate-900 shadow-[0_0_14px_rgba(34,211,238,0.5)]',
  emerald:
    'ring-2 ring-emerald-400 ring-offset-2 ring-offset-white dark:ring-offset-slate-900 shadow-[0_0_12px_rgba(52,211,153,0.45)]',
  fire: 'ring-2 ring-[#FF5238] ring-offset-2 ring-offset-white dark:ring-offset-slate-900 shadow-[0_0_14px_rgba(255,82,56,0.5)]',
};

export function Avatar({
  src,
  name,
  username,
  size = 'md',
  frame,
  className = '',
}: AvatarProps) {
  const [failed, setFailed] = useState(false);
  const resolved = resolveMediaUrl(src);
  const validSrc = isSafeHttpUrl(resolved) && !failed ? resolved : null;
  const initials = getInitials(name, username);
  const frameClass = frame && FRAME_CLASSES[frame] ? FRAME_CLASSES[frame] : '';

  return (
    <div
      className={`relative shrink-0 rounded-full overflow-hidden bg-gradient-to-br from-[#FF7A2F]/15 to-[#FF5238]/20 dark:from-blue-500/20 dark:to-indigo-500/25 text-[#C72B16] dark:text-blue-300 font-display font-bold flex items-center justify-center border border-[#FF5238]/15 dark:border-blue-500/25 select-none ${SIZE_CLASSES[size]} ${frameClass} ${className}`}
    >
      {validSrc ? (
        <img
          src={validSrc}
          alt={name || username || 'Аватар пользователя'}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="w-full h-full object-cover"
        />
      ) : (
        <span>{initials}</span>
      )}
    </div>
  );
}
