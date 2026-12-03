import { useState } from 'react';
import { Check, Copy, Database, KeyRound, ShieldCheck } from 'lucide-react';
import { BrandLogo } from './BrandLogo';

const ENV_SNIPPET = `VITE_SUPABASE_URL=https://ваш-проект.supabase.co
VITE_SUPABASE_ANON_KEY=ваш_публичный_anon_или_publishable_ключ`;

export function SupabaseSetupView() {
  const [copiedEnv, setCopiedEnv] = useState(false);

  const handleCopyEnv = async () => {
    try {
      await navigator.clipboard.writeText(ENV_SNIPPET);
      setCopiedEnv(true);
      window.setTimeout(() => setCopiedEnv(false), 2000);
    } catch {
      // Игнорируем отказ буфера обмена
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F6F8] dark:bg-[#070B14] flex items-center justify-center p-4 sm:p-8">
      <div className="w-full max-w-2xl bg-white dark:bg-slate-900 rounded-3xl border border-neutral-200/90 dark:border-slate-800 shadow-sm p-6 sm:p-10">
        <div className="flex items-center justify-between gap-4 pb-6 border-b border-neutral-100 dark:border-slate-800">
          <BrandLogo size="lg" />
          <span className="text-xs font-medium text-neutral-500 dark:text-slate-400">
            Подключение базы данных
          </span>
        </div>

        <h1 className="mt-6 text-2xl sm:text-3xl font-extrabold text-[#141416] dark:text-slate-100 tracking-tight">
          Подключите проект Supabase для запуска MessageMe
        </h1>
        <p className="mt-3 text-sm sm:text-base text-neutral-600 dark:text-slate-300 leading-relaxed">
          Приложение полностью готово к работе с реальной авторизацией, лентой публикаций,
          профилями, мессенджером и уведомлениями в реальном времени. Чтобы активировать серверную
          часть, добавьте публичные переменные окружения вашего проекта Supabase.
        </p>

        <div className="mt-8 space-y-5">
          <div className="rounded-2xl border border-neutral-200 dark:border-slate-800 p-5 bg-[#FAFAFB] dark:bg-slate-800/50">
            <div className="flex items-start gap-3.5">
              <div className="w-9 h-9 rounded-xl bg-[#FFF2EF] dark:bg-blue-500/15 text-[#FF5238] dark:text-blue-400 flex items-center justify-center shrink-0">
                <KeyRound className="w-4 h-4" aria-hidden="true" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-[#141416] dark:text-slate-100">
                    1. Задайте переменные окружения
                  </h2>
                  <button
                    type="button"
                    onClick={handleCopyEnv}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#FF5238] hover:text-[#EB3B22] dark:text-blue-400 dark:hover:text-blue-300 cursor-pointer whitespace-nowrap"
                  >
                    {copiedEnv ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        Скопировано
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        Копировать
                      </>
                    )}
                  </button>
                </div>
                <p className="mt-1 text-xs text-neutral-500 dark:text-slate-400">
                  Укажите URL и публичный anon/publishable key в настройках окружения (Secrets / .env):
                </p>
                <pre className="mt-3 rounded-xl bg-[#141416] dark:bg-slate-950 text-neutral-100 p-3.5 text-xs font-mono overflow-x-auto leading-relaxed">
                  {ENV_SNIPPET}
                </pre>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-neutral-200 dark:border-slate-800 p-5 bg-[#FAFAFB] dark:bg-slate-800/50">
            <div className="flex items-start gap-3.5">
              <div className="w-9 h-9 rounded-xl bg-[#FFF2EF] dark:bg-blue-500/15 text-[#FF5238] dark:text-blue-400 flex items-center justify-center shrink-0">
                <Database className="w-4 h-4" aria-hidden="true" />
              </div>
              <div className="flex-1 min-w-0">
                <h2 className="text-sm font-bold text-[#141416] dark:text-slate-100">
                  2. Примените SQL-схему базы данных
                </h2>
                <p className="mt-1 text-xs text-neutral-600 dark:text-slate-300 leading-relaxed">
                  Откройте <strong>SQL Editor</strong> в панели Supabase и выполните содержимое
                  файла{' '}
                  <code className="font-mono bg-neutral-200/70 dark:bg-slate-700 px-1.5 py-0.5 rounded">
                    supabase/schema.sql
                  </code>
                  . Скрипт создаст таблицы, индексы, триггеры, RLS-политики, бакеты Storage и
                  подключит Realtime.
                </p>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-neutral-200 dark:border-slate-800 p-5 bg-[#FAFAFB] dark:bg-slate-800/50">
            <div className="flex items-start gap-3.5">
              <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                <ShieldCheck className="w-4 h-4" aria-hidden="true" />
              </div>
              <div className="flex-1 min-w-0">
                <h2 className="text-sm font-bold text-[#141416] dark:text-slate-100">
                  Безопасность
                </h2>
                <p className="mt-1 text-xs text-neutral-600 dark:text-slate-300 leading-relaxed">
                  На клиенте используется только публичный anon/publishable ключ. Service Role Key
                  никогда не передаётся в браузер, а доступ к данным защищён Row Level Security.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
