import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import './index.css';

if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  try {
    registerSW({
      immediate: true,
      onRegisterError() {
        // Игнорируем ошибку регистрации SW в ограниченных iframe-окружениях
      },
    });
  } catch {
    // ignore
  }
}

const RELOAD_STORAGE_KEY = 'messageme_last_chunk_reload';
const RELOAD_NAME_PREFIX = 'messageme_reload:';

function getLastReloadTimestamp(): number {
  let last = 0;
  try {
    last = Math.max(last, Number(window.sessionStorage.getItem(RELOAD_STORAGE_KEY) || '0'));
  } catch {
    // sessionStorage может быть недоступен в строгом режиме Edge / Яндекс Браузера
  }
  try {
    if (typeof window.name === 'string' && window.name.startsWith(RELOAD_NAME_PREFIX)) {
      const parsed = Number(window.name.slice(RELOAD_NAME_PREFIX.length));
      if (Number.isFinite(parsed)) {
        last = Math.max(last, parsed);
      }
    }
  } catch {
    // ignore
  }
  return Number.isFinite(last) ? last : 0;
}

function recordReloadTimestamp(ts: number): void {
  try {
    window.sessionStorage.setItem(RELOAD_STORAGE_KEY, String(ts));
  } catch {
    // ignore
  }
  try {
    window.name = `${RELOAD_NAME_PREFIX}${ts}`;
  } catch {
    // ignore
  }
}

// Защита от циклической перезагрузки в Microsoft Edge / Яндекс Браузере при обновлении чанков на Vercel
window.addEventListener('vite:preloadError', (event) => {
  event.preventDefault();
  const now = Date.now();
  const last = getLastReloadTimestamp();
  if (now - last > 120000) {
    recordReloadTimestamp(now);
    window.location.reload();
  }
});

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);
