import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { requireAuth, requireRole } from '../middleware/auth';
import { runCitationCheck, runAdvancedAnalysis } from '../services/citation-monitor';

export const citationRoutes = new Hono();

citationRoutes.use('*', requireAuth);

// GET /citations/models — 可用 AI 模型列表
citationRoutes.get('/models', (c) => {
  const models = AVAILABLE_MODELS.map((id) => ({
    id,
    label: ({
      deepseek: 'DeepSeek', qwen: '通义千问', doubao: '豆包',
      wenxin: '文心一言', kimi: 'Kimi', zhipu: '智谱清言', spark: '讯飞星火', hunyuan: '腾讯混元',
    } as Record<string, string>)[id] || id,
  }));
  return c.json({ success: true, data: models });
});

// GET /citations — 引用列表
citationRoutes.get('/', async (c) => {
  const user = c.get('user');
  const page = parseInt(c.req.query('page') || '1');
  const pageSize = parseInt(c.req.query('pageSize') || '20');
  const model = c.req.query('model');

  const where: any = {
    publication: {
      content: { topic: { product: { companyId: user.companyId } } },
    },
  };
  if (model) where.aiModel = model;

  const [citations, total] = await Promise.all([
    prisma.citation.findMany({
      where,
      orderBy: { detectedAt: 'desc' },
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: {
        publication: {
          select: {
            url: true,
            platform: true,
            content: { select: { title: true } },
          },
        },
      },
    }),
    prisma.citation.count({ where }),
  ]);

  return c.json({
    success: true,
    data: {
      items: citations.map(({ publication, ...cit }) => ({
        ...cit,
        contentTitle: publication.content.title,
        publicationUrl: publication.url,
        platform: publication.platform,
      })),
      total,
      page,
      pageSize,
    },
  });
});

// GET /citations/stats — 引用统计
citationRoutes.get('/stats', async (c) => {
  const user = c.get('user');
  const startDate = c.req.query('startDate');
  const endDate = c.req.query('endDate');

  const where: any = {
    publication: {
      content: { topic: { product: { companyId: user.companyId } } },
    },
  };
  if (startDate || endDate) {
    where.detectedAt = {};
    if (startDate) where.detectedAt.gte = new Date(startDate);
    if (endDate) where.detectedAt.lte = new Date(endDate);
  }

  const citations = await prisma.citation.findMany({
    where,
    include: {
      publication: {
        select: {
          content: { select: { id: true, title: true } },
        },
      },
    },
  });

  const byModel: Record<string, number> = {};
  const byContent: Record<string, { contentId: string; title: string; citations: number }> = {};

  for (const cit of citations) {
    byModel[cit.aiModel] = (byModel[cit.aiModel] || 0) + 1;
    const cid = cit.publication.content.id;
    if (!byContent[cid]) {
      byContent[cid] = { contentId: cid, title: cit.publication.content.title, citations: 0 };
    }
    byContent[cid].citations++;
  }

  const totalPublished = await prisma.publication.count({
    where: {
      status: 'SUCCESS',
      content: { topic: { product: { companyId: user.companyId! } } },
    },
  });

  const citedPublicationIds = new Set(citations.map((c) => c.publicationId));
  const citationRate = totalPublished > 0 ? Math.round((citedPublicationIds.size / totalPublished) * 100) : 0;

  return c.json({
    success: true,
    data: {
      totalCitations: citations.length,
      citedArticles: citedPublicationIds.size,
      totalPublished,
      citationRate,
      byModel,
      byContent: Object.values(byContent).sort((a, b) => b.citations - a.citations).slice(0, 10),
    },
  });
});

// GET /citations/trend — 引用趋势
citationRoutes.get('/trend', async (c) => {
  const user = c.get('user');
  const days = parseInt(c.req.query('days') || '30');

  const startDate = new Date();
  startDate.setDate(startDate.getDate() - days);

  const citations = await prisma.citation.findMany({
    where: {
      detectedAt: { gte: startDate },
      publication: {
        content: { topic: { product: { companyId: user.companyId! } } },
      },
    },
    orderBy: { detectedAt: 'asc' },
  });

  const points: Record<string, { total: number; byModel: Record<string, number> }> = {};
  for (let i = 0; i <= days; i++) {
    const d = new Date(startDate);
    d.setDate(d.getDate() + i);
    const key = d.toISOString().split('T')[0];
    points[key] = { total: 0, byModel: {} };
  }

  for (const cit of citations) {
    const date = cit.detectedAt.toISOString().split('T')[0];
    if (points[date]) {
      points[date].total++;
      points[date].byModel[cit.aiModel] = (points[date].byModel[cit.aiModel] || 0) + 1;
    }
  }

  return c.json({
    success: true,
    data: {
      days,
      points: Object.entries(points).map(([date, data]) => ({ date, ...data })),
    },
  });
});

const AVAILABLE_MODELS = ['deepseek', 'qwen', 'doubao', 'wenxin', 'kimi', 'zhipu', 'spark', 'hunyuan'] as const;

const runCheckSchema = z.object({
  publicationIds: z.array(z.string()).optional(),
  keywords: z.array(z.string()).optional(),
  models: z.array(z.enum(AVAILABLE_MODELS)).min(1).optional(),
});

// POST /citations/check — 手动触发引用监测
citationRoutes.post('/check', requireRole('OWNER'), zValidator('json', runCheckSchema), async (c) => {
  const user = c.get('user');

  if (!user.companyId) {
    return c.json({ success: false, error: { code: '1002', message: '请先设置转化目标' } }, 400);
  }

  const body = c.req.valid('json');

  try {
    const result = await runCitationCheck(user.companyId, user.userId, {
      publicationIds: body.publicationIds,
      keywords: body.keywords,
      models: body.models,
    });

    return c.json({
      success: true,
      data: {
        checked: result.checked,
        found: result.found,
        results: result.results,
      },
    });
  } catch (err: any) {
    return c.json({ success: false, error: { code: '5001', message: err.message || '监测失败' } }, 500);
  }
});

// GET /citations/analysis — 高级引用分析
citationRoutes.get('/analysis', async (c) => {
  const user = c.get('user');

  if (!user.companyId) {
    return c.json({ success: false, error: { code: '1002', message: '请先设置转化目标' } }, 400);
  }

  try {
    const result = await runAdvancedAnalysis(user.companyId);
    return c.json({ success: true, data: result });
  } catch (err: any) {
    return c.json({ success: false, error: { code: '5001', message: err.message || '分析失败' } }, 500);
  }
});
