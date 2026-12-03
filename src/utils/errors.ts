export function translateError(error: unknown, fallback = 'Произошла ошибка. Попробуйте ещё раз.'): string {
  if (!error) return fallback;

  const message =
    typeof error === 'string'
      ? error
      : error instanceof Error
        ? error.message
        : typeof error === 'object' && error !== null && 'message' in error
          ? String((error as { message: unknown }).message)
          : '';

  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code: unknown }).code)
      : '';

  const lower = message.toLowerCase();

  if (code === '23505' || lower.includes('duplicate key') || lower.includes('already exists')) {
    if (lower.includes('username')) return 'Это имя пользователя уже занято';
    if (lower.includes('handle') || lower.includes('idx_channels_handle')) {
      return 'Канал с таким адресом уже существует';
    }
    return 'Такая запись уже существует';
  }

  if (lower.includes('invalid login credentials')) {
    return 'Неверный email или пароль';
  }

  if (lower.includes('email not confirmed')) {
    return 'Подтвердите электронную почту по ссылке из письма';
  }

  if (lower.includes('user already registered')) {
    return 'Аккаунт с этим email уже зарегистрирован';
  }

  if (lower.includes('password should be at least')) {
    return 'Пароль должен содержать минимум 6–8 символов';
  }

  if (lower.includes('rate limit') || lower.includes('too many requests')) {
    return 'Слишком много запросов. Подождите немного и попробуйте снова';
  }

  if (lower.includes('failed to fetch') || lower.includes('network')) {
    return 'Не удалось связаться с сервером. Проверьте подключение к интернету';
  }

  if (lower.includes('row-level security')) {
    return 'Недостаточно прав для выполнения этого действия';
  }

  return message || fallback;
}
