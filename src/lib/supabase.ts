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
let inMemoryRememberMe = true;

export function getRememberMePreference(): boolean {
  try {
    const val = window.localStorage.getItem(REMEMBER_ME_KEY);
    if (val === null) return inMemoryRememberMe;
    inMemoryRememberMe = val === 'true';
    return inMemoryRememberMe;
  } catch {
    return inMemoryRememberMe;
  }
}

export function setRememberMePreference(remember: boolean): void {
  inMemoryRememberMe = remember;
  try {
    window.localStorage.setItem(REMEMBER_ME_KEY, String(remember));
    if (!remember) {
      // Переносим активный токен в sessionStorage и очищаем из localStorage
      for (let i = window.localStorage.length - 1; i >= 0; i--) {
        const key = window.localStorage.key(i);
        if (key && key.startsWith('sb-') && key.endsWith('-auth-token')) {
          const val = window.localStorage.getItem(key);
          if (val !== null) {
            memoryStorage.set(key, val);
            try {
              window.sessionStorage.setItem(key, val);
            } catch {
              // ignore
            }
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

/**
 * Внутривкладочный Promise-мьютекс для Supabase Auth.
 * Исключает дедлоки navigator.locks в Microsoft Edge и Яндекс Браузере,
 * и одновременно предотвращает параллельную отправку одного и того же
 * одноразового refresh_token (из-за чего Supabase сбрасывает сессию и выкидывает из аккаунта).
 */
const authLockQueues = new Map<string, Promise<void>>();

async function inTabAuthLock<R>(
  name: string,
  acquireTimeout: number,
  fn: () => Promise<R>
): Promise<R> {
  const prev = authLockQueues.get(name) ?? Promise.resolve();
  let release!: () => void;
  const current = new Promise<void>((resolve) => {
    release = resolve;
  });
  const tail = prev.then(
    () => current,
    () => current
  );
  authLockQueues.set(name, tail);

  try {
    if (acquireTimeout > 0) {
      await Promise.race([
        prev.catch(() => {}),
        new Promise<void>((resolve) =>
          window.setTimeout(resolve, Math.min(acquireTimeout, 8000))
        ),
      ]);
    } else {
      await prev.catch(() => {});
    }
    return await fn();
  } finally {
    release();
    if (authLockQueues.get(name) === tail) {
      authLockQueues.delete(name);
    }
  }
}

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
  timeoutMs = 12000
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

async function extractReusableInit(
  input: RequestInfo | URL,
  init?: RequestInit
): Promise<RequestInit | undefined> {
  if (!(input instanceof Request)) {
    return init;
  }
  const headers = new Headers(input.headers);
  if (init?.headers) {
    new Headers(init.headers).forEach((v, k) => headers.set(k, v));
  }
  let body: BodyInit | null | undefined = init?.body;
  if (body === undefined && input.method !== 'GET' && input.method !== 'HEAD') {
    try {
      body = await input.clone().arrayBuffer();
    } catch {
      body = undefined;
    }
  }
  return {
    method: init?.method ?? input.method,
    headers,
    body,
    credentials: init?.credentials ?? input.credentials,
    cache: init?.cache ?? input.cache,
    redirect: init?.redirect ?? input.redirect,
    referrerPolicy: init?.referrerPolicy ?? input.referrerPolicy,
    signal: init?.signal ?? input.signal,
  };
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
  const reusableInit = await extractReusableInit(input, init);

  try {
    const res = await fetchWithTimeout(proxiedUrl, reusableInit, 9000);
    const contentType = res.headers.get('content-type') || '';
    // Если прокси вернул HTML (SPA fallback / заглушку) или ошибку шлюза — переключаемся на прямой URL
    if (
      contentType.includes('text/html') ||
      res.status === 502 ||
      res.status === 503 ||
      res.status === 504
    ) {
      return fetchWithTimeout(originalUrl, reusableInit, 12000);
    }
    return res;
  } catch (err) {
    if (reusableInit?.signal?.aborted) {
      throw err;
    }
    return fetchWithTimeout(originalUrl, reusableInit, 12000);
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
        lock: inTabAuthLock,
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
