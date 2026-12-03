const USERNAME_REGEX = /^[a-zA-Z0-9_]{3,24}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const ALLOWED_IMAGE_TYPES = new Set([
  'image/jpeg',
  'image/pjpeg',
  'image/png',
  'image/webp',
  'image/gif',
]);

export const ALLOWED_AUDIO_TYPES = new Set([
  'audio/mpeg',
  'audio/mp3',
  'audio/mpeg3',
  'audio/x-mpeg',
  'audio/x-mp3',
  'audio/mpg',
]);

export function validateEmail(email: string): string | null {
  const trimmed = email.trim();
  if (!trimmed) return 'Введите адрес электронной почты';
  if (!EMAIL_REGEX.test(trimmed)) return 'Введите корректный адрес электронной почты';
  return null;
}

export function validatePassword(password: string): string | null {
  if (!password) return 'Введите пароль';
  if (password.length < 8) return 'Пароль должен содержать минимум 8 символов';
  return null;
}

export function validateUsername(username: string): string | null {
  const trimmed = username.trim().replace(/^@/, '');
  if (!trimmed) return 'Укажите имя пользователя';
  if (!USERNAME_REGEX.test(trimmed)) {
    return 'Имя пользователя: 3–24 символа, только латинские буквы, цифры и _';
  }
  return null;
}

export function normalizeUsername(username: string): string {
  return username.trim().replace(/^@/, '').toLowerCase();
}

export function validateFullName(name: string): string | null {
  const trimmed = name.trim();
  if (!trimmed) return 'Введите отображаемое имя';
  if (trimmed.length < 2) return 'Имя должно содержать минимум 2 символа';
  if (trimmed.length > 80) return 'Имя не должно превышать 80 символов';
  return null;
}

const IMAGE_EXT_REGEX = /\.(jpe?g|png|webp|gif)$/i;

export function validateImageFile(file: File, maxSizeMb = 5): string | null {
  const hasAllowedMime = ALLOWED_IMAGE_TYPES.has(file.type);
  const hasAllowedExt = !file.type && IMAGE_EXT_REGEX.test(file.name);
  if (!hasAllowedMime && !hasAllowedExt) {
    return 'Допустимы только изображения в форматах JPEG, PNG, WebP или GIF';
  }
  if (file.size > maxSizeMb * 1024 * 1024) {
    return `Размер файла не должен превышать ${maxSizeMb} МБ`;
  }
  return null;
}

export function validateAudioFile(file: File, maxSizeMb = 15): string | null {
  const isMp3Name = file.name.toLowerCase().endsWith('.mp3');
  const isMp3Mime = ALLOWED_AUDIO_TYPES.has(file.type);
  if (!isMp3Mime && !isMp3Name) {
    return 'Допустимы только аудиофайлы в формате MP3 (.mp3)';
  }
  if (file.size > maxSizeMb * 1024 * 1024) {
    return `Размер MP3-файла не должен превышать ${maxSizeMb} МБ`;
  }
  return null;
}

export function isSafeHttpUrl(url?: string | null): url is string {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

const CHANNEL_HANDLE_REGEX = /^[a-zA-Z0-9_]{3,30}$/;

export function normalizeChannelHandle(handle: string): string {
  return handle.trim().replace(/^@+/, '').toLowerCase();
}

export function validateChannelTitle(title: string): string | null {
  const trimmed = title.trim();
  if (!trimmed) return 'Введите название канала';
  if (trimmed.length < 2) return 'Название канала должно содержать минимум 2 символа';
  if (trimmed.length > 80) return 'Название канала не должно превышать 80 символов';
  return null;
}

export function validateChannelHandle(handle: string): string | null {
  const normalized = normalizeChannelHandle(handle);
  if (!normalized) return 'Укажите короткий адрес канала';
  if (!CHANNEL_HANDLE_REGEX.test(normalized)) {
    return 'Адрес канала: 3–30 символов, только латинские буквы, цифры и _';
  }
  return null;
}
