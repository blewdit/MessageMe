import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import express, { type NextFunction, type Request, type Response } from 'express';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PRODUCTION = process.env.NODE_ENV === 'production';

interface RateBucket {
  count: number;
  resetAt: number;
}

const apiBuckets = new Map<string, RateBucket>();
const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQUESTS = 120;

function apiRateLimiter(req: Request, res: Response, next: NextFunction): void {
  const now = Date.now();
  const key = req.ip || 'unknown';
  const bucket = apiBuckets.get(key);

  if (!bucket || bucket.resetAt <= now) {
    apiBuckets.set(key, { count: 1, resetAt: now + RATE_WINDOW_MS });
    if (apiBuckets.size > 5000) {
      for (const [k, v] of apiBuckets.entries()) {
        if (v.resetAt <= now) apiBuckets.delete(k);
      }
    }
    next();
    return;
  }

  bucket.count += 1;
  if (bucket.count > RATE_MAX_REQUESTS) {
    const retrySec = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));
    res.setHeader('Retry-After', String(retrySec));
    res.status(429).json({
      error: 'Слишком много запросов. Повторите попытку через минуту.',
    });
    return;
  }

  next();
}

async function startServer(): Promise<void> {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use(express.json({ limit: '1mb' }));

  // Базовые заголовки безопасности (без X-Frame-Options, чтобы корректно работать в предпросмотре iframe)
  app.use((req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(self), microphone=(self), geolocation=()');

    if (
      req.path === '/sw.js' ||
      req.path === '/registerSW.js' ||
      req.path === '/manifest.webmanifest'
    ) {
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    }
    next();
  });

  app.use('/api', apiRateLimiter);

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      service: 'messageme',
      mode: IS_PRODUCTION ? 'production' : 'development',
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/api/app-info', (_req: Request, res: Response) => {
    const supabaseConfigured = Boolean(
      process.env.VITE_SUPABASE_URL?.trim() && process.env.VITE_SUPABASE_ANON_KEY?.trim()
    );
    res.json({
      name: 'MessageMe',
      pwa: true,
      supabaseConfigured,
    });
  });

  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API маршрут не найден' });
  });

  if (!IS_PRODUCTION) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(
      express.static(distDir, {
        maxAge: '1y',
        immutable: true,
        setHeaders(res, filePath) {
          if (
            filePath.endsWith('index.html') ||
            filePath.endsWith('sw.js') ||
            filePath.endsWith('manifest.webmanifest')
          ) {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          }
        },
      })
    );

    app.get('*', (_req: Request, res: Response) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Сборка приложения не найдена. Выполните npm run build.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`MessageMe server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start MessageMe server:', err);
  process.exit(1);
});
