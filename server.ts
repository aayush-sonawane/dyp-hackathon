import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { openDatabase } from './src/server/db.ts';
import { createApiRouter } from './src/server/routes.ts';
import { seedDemoDatabase } from './src/server/seed.ts';

async function startServer() {
  const db = openDatabase();
  seedDemoDatabase(db, false);

  const app = express();
  app.use(express.json({ limit: '2mb' }));

  const apiRouter = createApiRouter(db);
  app.use('/v1', apiRouter);

  const isProd = process.env.NODE_ENV === 'production';
  const distDir = path.resolve(process.cwd(), 'dist');

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`GovCT server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start GovCT server:', err);
  process.exit(1);
});
