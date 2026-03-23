import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { errorHandler } from './middleware/error-handler';
import { rateLimiter } from './middleware/rate-limiter';
import { requestLogger } from './middleware/request-logger';
import { authRoutes } from './routes/auth';
import { accountRoutes } from './routes/accounts';
import { healthRoutes } from './routes/health';
import { companyRoutes } from './routes/company';
import { knowledgeRoutes } from './routes/knowledge';
import { keywordRoutes } from './routes/keywords';
import { jobRoutes } from './routes/jobs';
import { topicRoutes } from './routes/topics';
import { contentRoutes } from './routes/content';
import { qualityRoutes } from './routes/quality';
import { publishRoutes } from './routes/publish';
import { personaRoutes } from './routes/personas';
import { indexingRoutes } from './routes/indexing';
import { citationRoutes } from './routes/citations';
import { pipelineRoutes } from './routes/pipeline';
import { billingRoutes } from './routes/billing';
import { llmMetricsRoutes } from './routes/llm-metrics';
import { llmConfigRoutes } from './routes/llm-config';
import { galleryRoutes } from './routes/gallery';
import { extensionRoutes } from './routes/extension';
import { dashboardRoutes } from './routes/dashboard';
import { subscriptionRoutes } from './routes/subscription';
import { paymentRoutes } from './routes/payment';
import { adminRoutes } from './routes/admin';
import { geoAnalyzeRoutes } from './routes/geo-analyze';
import { notificationRoutes } from './routes/notifications';
import { serveStatic } from 'hono/serve-static';

const app = new Hono().basePath('/api/v1');

app.use('*', requestLogger);
const ALLOWED_ORIGINS = process.env.NODE_ENV === 'production'
  ? (process.env.WEB_URL ? [process.env.WEB_URL] : [])
  : ['*'];

app.use('*', cors({
  origin: ALLOWED_ORIGINS.includes('*') ? '*' : (origin) => {
    return ALLOWED_ORIGINS.includes(origin) ? origin : '';
  },
  allowMethods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
  allowHeaders: ['Content-Type', 'Authorization', 'X-Extension-Token'],
}));
app.use('*', rateLimiter);
app.onError(errorHandler);

app.route('/health', healthRoutes);
app.route('/auth', authRoutes);
app.route('/accounts', accountRoutes);
app.route('/company', companyRoutes);
app.route('/knowledge', knowledgeRoutes);
app.route('/keywords', keywordRoutes);
app.route('/jobs', jobRoutes);
app.route('/topics', topicRoutes);
app.route('/content', contentRoutes);
app.route('/quality', qualityRoutes);
app.route('/publish', publishRoutes);
app.route('/personas', personaRoutes);
app.route('/indexing', indexingRoutes);
app.route('/citations', citationRoutes);
app.route('/pipeline', pipelineRoutes);
app.route('/billing', billingRoutes);
app.route('/llm-metrics', llmMetricsRoutes);
app.route('/llm-config', llmConfigRoutes);
app.route('/gallery', galleryRoutes);
app.route('/extension', extensionRoutes);
app.route('/dashboard', dashboardRoutes);
app.route('/subscription', subscriptionRoutes);
app.route('/payment', paymentRoutes);
app.route('/admin', adminRoutes);
app.route('/geo-analyze', geoAnalyzeRoutes);
app.route('/notifications', notificationRoutes);

export { app };
