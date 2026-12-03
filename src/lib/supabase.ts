import { createClient, type SupabaseClient } from '@supabase/supabase-js';

function normalizeSupabaseUrl(raw: string): string {
  let value = raw.trim();
  try {
    const parsed = new URL(value);
    if (
      (parsed.hostname === 'www.google.com' || parsed.hostname === 'google.com') &&
      parsed.pathname === '/url'
    ) {
      const target = parsed.searchParams.get('q') || parsed.searchParams.get('url');
      if (target) {
        value = target.trim();
      }
    }
  } catch {
    // Оставляем исходное значение, если URL не распарсился
  }
  return value.replace(/\/rest\/v1\/?$/i, '').replace(/\/+$/, '');
}

const rawUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined) || '';
const supabaseUrl = normalizeSupabaseUrl(rawUrl);
const supabaseAnonKey =
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() || '';

export const isSupabaseConfigured = Boolean(
  supabaseUrl &&
    supabaseAnonKey &&
    supabaseUrl.startsWith('https://') &&
    supabaseAnonKey.length > 20
);

const REMEMBER_ME_KEY = 'messageme_remember_me';
const memoryStorage = new Map<string, string>();

export function getRememberMePreference(): boolean {
  try {
    const val = window.localStorage.getItem(REMEMBER_ME_KEY);
    return val === null ? true : val === 'true';
  } catch {
    return true;
  }
}

export function setRememberMePreference(remember: boolean): void {
  try {
    window.localStorage.setItem(REMEMBER_ME_KEY, String(remember));
    if (!remember) {
      // Переносим активный токен в sessionStorage и очищаем из localStorage
      for (let i = window.localStorage.length - 1; i >= 0; i--) {
        const key = window.localStorage.key(i);
        if (key && key.startsWith('sb-') && key.endsWith('-auth-token')) {
          const val = window.localStorage.getItem(key);
          if (val !== null) {
            window.sessionStorage.setItem(key, val);
          }
          window.localStorage.removeItem(key);
        }
      }
    }
  } catch {
    // Игнорируем ограничения приватного режима Edge/Yandex
  }
}

/**
 * Безопасный адаптер хранилища для всех браузеров (включая строгую защиту
 * отслеживания в Microsoft Edge, Яндекс Браузере и режим Инкогнито).
 */
const safeAuthStorage = {
  getItem(key: string): string | null {
    try {
      const remember = getRememberMePreference();
      if (remember) {
        const localVal = window.localStorage.getItem(key);
        if (localVal !== null) return localVal;
      }
      const sessVal = window.sessionStorage.getItem(key);
      if (sessVal !== null) return sessVal;
      if (!remember) {
        return window.localStorage.getItem(key) ?? memoryStorage.get(key) ?? null;
      }
      return memoryStorage.get(key) ?? null;
    } catch {
      return memoryStorage.get(key) ?? null;
    }
  },
  setItem(key: string, value: string): void {
    memoryStorage.set(key, value);
    try {
      if (getRememberMePreference()) {
        window.localStorage.setItem(key, value);
        window.sessionStorage.removeItem(key);
      } else {
        window.sessionStorage.setItem(key, value);
        window.localStorage.removeItem(key);
      }
    } catch {
      // Откат в память если localStorage/sessionStorage заблокированы политикой браузера
    }
  },
  removeItem(key: string): void {
    memoryStorage.delete(key);
    try {
      window.localStorage.removeItem(key);
      window.sessionStorage.removeItem(key);
    } catch {
      // ignore
    }
  },
};

function shouldUseVercelProxy(): boolean {
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname;
  if (!host || host === 'localhost' || host === '127.0.0.1' || host.endsWith('.run.app')) {
    return false;
  }
  return supabaseUrl === 'https://gpkesgvrtwripfllexdh.supabase.co';
}

async function fetchWithTimeout(
  url: RequestInfo | URL,
  init?: RequestInit,
  timeoutMs = 15000
): Promise<Response> {
  if (typeof AbortController === 'undefined') {
    return fetch(url, init);
  }
  const controller = new AbortController();
  const externalSignal = init?.signal;

  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    window.clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }
}

const proxiedFetch: typeof fetch = async (input, init) => {
  if (!shouldUseVercelProxy()) {
    return fetchWithTimeout(input, init);
  }

  const originalUrl =
    typeof input === 'string'
      ? input
      : input instanceof URL
        ? input.toString()
        : input.url;

  if (!originalUrl.startsWith(supabaseUrl)) {
    return fetchWithTimeout(input, init);
  }

  const proxiedUrl = `${window.location.origin}/supabase${originalUrl.slice(supabaseUrl.length)}`;

  // Клонируем Request ДО чтения body, чтобы fallback в catch не упал в Edge с "body already used"
  const backupInput = input instanceof Request ? input.clone() : input;

  try {
    const reqTarget =
      input instanceof Request ? new Request(proxiedUrl, input) : proxiedUrl;
    const res = await fetchWithTimeout(reqTarget, init);

    const contentType = res.headers.get('content-type') || '';
    if (res.status === 404 && contentType.includes('text/html')) {
      return fetchWithTimeout(backupInput, init);
    }
    return res;
  } catch {
    return fetchWithTimeout(backupInput, init);
  }
};

export function resolveMediaUrl(url?: string | null): string | null {
  if (!url) return null;
  if (shouldUseVercelProxy() && url.startsWith(supabaseUrl)) {
    return `${window.location.origin}/supabase${url.slice(supabaseUrl.length)}`;
  }
  return url;
}

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        storage: safeAuthStorage,
        // Отключаем navigator.locks чтобы избежать дедлоков и ребутов в Microsoft Edge / Яндекс Браузере
        lock: async <R,>(_name: string, _acquireTimeout: number, fn: () => Promise<R>): Promise<R> =>
          await fn(),
      },
      global: {
        fetch: proxiedFetch,
      },
      realtime: {
        timeout: 15000,
        heartbeatIntervalMs: 25000,
        reconnectAfterMs: (tries: number) => Math.min(2000 * Math.pow(2, tries), 30000),
        params: {
          eventsPerSecond: 10,
        },
      },
    })
  : null;

export function requireSupabase(): SupabaseClient {
  if (!supabase) {
    throw new Error(
      'Подключение к Supabase не настроено. Укажите VITE_SUPABASE_URL и VITE_SUPABASE_ANON_KEY.'
    );
  }
  return supabase;
}
