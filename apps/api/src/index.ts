import * as path from 'path';
import { config } from 'dotenv';
// 本地开发（turbo 从根目录运行）：读 apps/api/.env，override 覆盖系统旧值
// 云部署（Docker）：环境变量由 compose 注入，dotenv 读不到文件但无影响
config({ path: path.resolve(process.cwd(), 'apps/api/.env'), override: true });
import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { Hono } from 'hono';
import { app } from './app';
import { startWorker } from './lib/worker';
import { ensureCollection } from './lib/qdrant';
import { processPending72hJobs } from './services/publication-monitor-scheduler';
import { processScheduledCitationChecks } from './services/citation-scheduler';

const port = Number(process.env.PORT) || 4620;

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
  // 每 30 分钟检查一次 72h 到期监测任务
  setInterval(() => {
    processPending72hJobs().catch((err) => {
      console.warn('[72hMonitor] Scheduler error:', err.message);
    });
  }, 30 * 60 * 1000);
  // 每 60 分钟扫描一次按套餐频率的引用监测（最短间隔 2h，60min 精度足够）
  setInterval(() => {
    processScheduledCitationChecks().catch((err) => {
      console.warn('[CitationScheduler] error:', err.message);
    });
  }, 60 * 60 * 1000);
});
