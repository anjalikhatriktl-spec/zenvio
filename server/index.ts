import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import fs from 'node:fs';
import path from 'node:path';
import { initSchema, seedDemoWorkspace, UPLOADS_DIR, recordApiLog, recordSystemEvent } from './db.ts';
import { initZenvioSchema, seedZenvioWorkspace } from './zenvio/db/zenvioSchema.ts';
import { connectMongoIfConfigured } from './zenvio/db/mongoConnection.ts';
import { migrateSqliteToMongo } from './zenvio/db/migrateSqliteToMongo.ts';
import { startZenvioScheduler } from './zenvio/services/schedulerService.ts';
import authRoutes from './routes/authRoutes.ts';
import adminRoutes from './routes/adminRoutes.ts';
import supportRoutes from './routes/supportRoutes.ts';
import contentRoutes from './routes/contentRoutes.ts';
import workspaceRoutes from './routes/workspaceRoutes.ts';
import platformRoutes from './routes/platformRoutes.ts';
import zenvioRoutes from './zenvio/routes/zenvioRoutes.ts';

export function createServerApp() {
  initSchema();
  seedDemoWorkspace();
  initZenvioSchema();
  seedZenvioWorkspace();
  startZenvioScheduler();

  if (process.env.VITEST !== 'true') {
    void connectMongoIfConfigured().then(async (res) => {
      if (res.connected) {
        await migrateSqliteToMongo();
        console.log('MongoDB Atlas connected & synced:', res.message);
      }
    });
  }

  const app = express();

  app.use(
    cors({
      origin: process.env.APP_URL || 'http://localhost:5173',
      credentials: true,
    })
  );
  app.use(express.json({ limit: '10mb' }));
  app.use(cookieParser());

  // Serve uploaded media files
  app.use('/uploads', express.static(UPLOADS_DIR));

  // Lightweight API monitoring middleware
  app.use('/api', (req, res, next) => {
    const start = Date.now();
    res.on('finish', () => {
      const latency = Date.now() - start;
      const reqPath = req.path || '';
      if (reqPath === '/health') return;
      const provider = reqPath.includes('/ai/')
        ? 'Gemini API'
        : reqPath.includes('accounts')
          ? 'Instagram API'
          : 'Backend API';
      if (reqPath.includes('/ai/') || res.statusCode >= 500) {
        recordApiLog(
          provider,
          `/api${reqPath}`,
          res.statusCode,
          latency,
          res.statusCode >= 500 ? `HTTP ${res.statusCode} error on /api${reqPath}` : ''
        );
      }
      if (res.statusCode >= 500) {
        recordSystemEvent('Backend API', 'error', `Server error ${res.statusCode} on /api${reqPath}`, {
          method: req.method,
          latencyMs: latency,
        });
      }
    });
    next();
  });

  // Health & API routes
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, app: 'ZENVIO', timestamp: new Date().toISOString() });
  });

  app.use('/api/zenvio', zenvioRoutes);
  app.use('/api/auth', authRoutes);
  app.use('/api/admin', adminRoutes);
  app.use('/api', supportRoutes);
  app.use('/api', contentRoutes);
  app.use('/api', workspaceRoutes);
  app.use('/api', platformRoutes);

  // Serve built Vite SPA in production if dist exists
  const distDir = path.resolve(process.cwd(), 'dist');
  if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  // Centralized error handler
  app.use(
    (
      err: Error,
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction
    ) => {
      console.error('Unhandled server error:', err);
      res.status(400).json({ error: err.message || 'An unexpected server error occurred.' });
    }
  );

  return app;
}

const isDirectRun =
  process.env.VITEST !== 'true' &&
  typeof process.argv[1] === 'string' &&
  path.basename(process.argv[1]).toLowerCase().includes('index');

if (isDirectRun) {
  const PORT = Number(process.env.PORT || 4000);
  const app = createServerApp();
  app.listen(PORT, () => {
    console.log(`SocialFlow AI backend running on http://localhost:${PORT}`);
  });
}
