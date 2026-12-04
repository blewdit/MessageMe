import { useEffect, useState } from 'react';
import { WifiOff } from 'lucide-react';

export function OfflineBanner() {
  const [isOffline, setIsOffline] = useState(
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );

  useEffect(() => {
    const handleOffline = () => setIsOffline(true);
    const handleOnline = () => setIsOffline(false);

    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);

    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
    };
  }, []);

  if (!isOffline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="bg-[#141416] dark:bg-slate-900 dark:border-b dark:border-slate-800 text-white px-4 py-2 text-xs font-medium flex items-center justify-center gap-2 z-50 text-center"
    >
      <WifiOff className="w-3.5 h-3.5 text-[#FF7A2F] dark:text-blue-400 shrink-0" aria-hidden="true" />
      <span>Нет сети — интерфейс загружен из кэша, отправка и лента возобновятся при подключении.</span>
    </div>
  );
}
