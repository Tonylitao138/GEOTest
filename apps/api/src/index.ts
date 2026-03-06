import 'dotenv/config';
import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { Hono } from 'hono';
import { app } from './app';
import { startWorker } from './lib/worker';
import { ensureCollection } from './lib/qdrant';
import * as path from 'path';

const port = Number(process.env.PORT) || 3001;

const root = new Hono();
root.use('/uploads/*', serveStatic({ root: path.resolve(__dirname, '..') }));
root.route('/', app);

console.log(`GEO API starting on port ${port}...`);

serve({ fetch: root.fetch, port }, (info) => {
  console.log(`GEO API running at http://localhost:${info.port}`);
  startWorker();
  ensureCollection().catch((err) => {
    console.warn('[Qdrant] Init collection failed (will retry on first use):', err.message);
  });
});
