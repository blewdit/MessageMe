export function formatRelativeTime(dateInput: string): string {
  const date = new Date(dateInput);
  if (Number.isNaN(date.getTime())) return '';

  const now = Date.now();
  const diffSeconds = Math.floor((now - date.getTime()) / 1000);

  if (diffSeconds < 45) return 'только что';
  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) return `${diffMinutes} мин назад`;

  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours} ч назад`;

  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return 'вчера';
  if (diffDays < 7) return `${diffDays} дн назад`;

  return date.toLocaleDateString('ru-RU', {
    day: 'numeric',
    month: 'short',
    year: date.getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined,
  });
}

export function formatFullDateTime(dateInput: string): string {
  const date = new Date(dateInput);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('ru-RU', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatMessageTime(dateInput: string): string {
  const date = new Date(dateInput);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString('ru-RU', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatJoinedDate(dateInput: string): string {
  const date = new Date(dateInput);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('ru-RU', {
    month: 'long',
    year: 'numeric',
  });
}

export function getInitials(name?: string | null, username?: string | null): string {
  const source = (name || username || 'M').trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

export function formatPresenceStatus(
  lastSeenAt?: string | null,
  showLastSeen = true
): { text: string; isOnline: boolean } {
  if (showLastSeen === false) {
    return { text: 'был(а) недавно', isOnline: false };
  }
  if (!lastSeenAt) {
    return { text: 'не в сети', isOnline: false };
  }

  const date = new Date(lastSeenAt);
  if (Number.isNaN(date.getTime())) {
    return { text: 'не в сети', isOnline: false };
  }

  const diffMs = Date.now() - date.getTime();
  if (diffMs < 90_000) {
    return { text: 'в сети', isOnline: true };
  }

  const diffMin = Math.floor(diffMs / 60_000);
  if (diffMin < 60) {
    return { text: `был(а) в сети ${diffMin} мин назад`, isOnline: false };
  }

  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const seenDayStart = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const dayDiff = Math.round((todayStart - seenDayStart) / 86_400_000);
  const timeStr = date.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });

  if (dayDiff === 0) {
    return { text: `был(а) в сети сегодня в ${timeStr}`, isOnline: false };
  }
  if (dayDiff === 1) {
    return { text: `был(а) в сети вчера в ${timeStr}`, isOnline: false };
  }

  const dateStr = date.toLocaleDateString('ru-RU', {
    day: 'numeric',
    month: 'short',
    year: date.getFullYear() !== now.getFullYear() ? 'numeric' : undefined,
  });
  return { text: `был(а) в сети ${dateStr} в ${timeStr}`, isOnline: false };
}
