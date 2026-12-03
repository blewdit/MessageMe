import { LogOut, ShieldAlert } from 'lucide-react';
import { BrandLogo } from './BrandLogo';

interface BannedViewProps {
  reason: string | null;
  onSignOut: () => void;
}

export function BannedView({ reason, onSignOut }: BannedViewProps) {
  return (
    <div className="min-h-screen bg-[#F6F6F8] dark:bg-[#070B14] flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-3xl border border-neutral-200 dark:border-slate-800 p-7 text-center shadow-sm">
        <div className="flex justify-center mb-6">
          <BrandLogo size="md" />
        </div>

        <div className="w-14 h-14 rounded-2xl bg-red-50 dark:bg-red-950/60 text-red-600 dark:text-red-400 flex items-center justify-center mx-auto">
          <ShieldAlert className="w-7 h-7" />
        </div>

        <h1 className="mt-5 text-xl font-extrabold text-[#141416] dark:text-slate-100">
          Аккаунт заблокирован
        </h1>
        <p className="mt-2 text-sm text-neutral-600 dark:text-slate-400 leading-relaxed">
          Доступ к публикациям, сообщениям и комментариям ограничен администратором платформы.
        </p>

        {reason && (
          <div className="mt-4 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 px-4 py-3 text-xs text-red-700 dark:text-red-300 text-left">
            <span className="font-semibold">Причина: </span>
            {reason}
          </div>
        )}

        <button
          type="button"
          onClick={onSignOut}
          className="mt-6 w-full h-11 rounded-xl bg-[#141416] dark:bg-slate-800 hover:opacity-90 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          <span>Выйти из аккаунта</span>
        </button>
      </div>
    </div>
  );
}
