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

function shouldUseVercelProxy(): boolean {
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname;
  if (!host || host === 'localhost' || host === '127.0.0.1' || host.endsWith('.run.app')) {
    return false;
  }
  return supabaseUrl === 'https://gpkesgvrtwripfllexdh.supabase.co';
}

const proxiedFetch: typeof fetch = async (input, init) => {
  if (!shouldUseVercelProxy()) {
    return fetch(input, init);
  }

  const originalUrl =
    typeof input === 'string'
      ? input
      : input instanceof URL
        ? input.toString()
        : input.url;
  if (!originalUrl.startsWith(supabaseUrl)) {
    return fetch(input, init);
  }

  const proxiedUrl = `${window.location.origin}/supabase${originalUrl.slice(supabaseUrl.length)}`;

  try {
    const res =
      input instanceof Request
        ? await fetch(new Request(proxiedUrl, input), init)
        : await fetch(proxiedUrl, init);

    // Если хост не поддерживает /supabase rewrite (вернул HTML 404), пробуем прямой адрес
    const contentType = res.headers.get('content-type') || '';
    if (res.status === 404 && contentType.includes('text/html')) {
      return fetch(input, init);
    }
    return res;
  } catch {
    return fetch(input, init);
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
      },
      global: {
        fetch: proxiedFetch,
      },
      realtime: {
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
