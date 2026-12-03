import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import './index.css';

// Защита от циклической перезагрузки в Microsoft Edge / Яндекс Браузере при обновлении чанков на Vercel
window.addEventListener('vite:preloadError', () => {
  try {
    const key = 'messageme_last_chunk_reload';
    const last = Number(window.sessionStorage.getItem(key) || '0');
    const now = Date.now();
    if (now - last > 30000) {
      window.sessionStorage.setItem(key, String(now));
      window.location.reload();
    }
  } catch {
    // ignore
  }
});

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);
