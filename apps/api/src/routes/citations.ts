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

// GET /citations — 引用列表（支持 strength 过滤）
citationRoutes.get('/', async (c) => {
  const user = c.get('user');
  const page = parseInt(c.req.query('page') || '1');
  const pageSize = parseInt(c.req.query('pageSize') || '20');
  const model = c.req.query('model');
  const strength = c.req.query('strength'); // 'strong' | 'medium' | 'weak'

  const where: any = {};
  if (user.role !== 'SUPER_ADMIN') {
    where.publication = { content: { topic: { product: { companyId: user.companyId } } } };
  }
  if (model) where.aiModel = model;
  if (strength) where.strength = strength;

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

  const where: any = {};
  if (user.role !== 'SUPER_ADMIN') {
    where.publication = { content: { topic: { product: { companyId: user.companyId } } } };
  }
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

  const pubWhere: any = { status: 'SUCCESS' };
  if (user.role !== 'SUPER_ADMIN') {
    pubWhere.content = { topic: { product: { companyId: user.companyId } } };
  }
  const totalPublished = await prisma.publication.count({ where: pubWhere });

  const citedPublicationIds = new Set(citations.map((c) => c.publicationId));
  const citationRate = totalPublished > 0 ? Math.round((citedPublicationIds.size / totalPublished) * 100) : 0;

  // 引用分级统计
  const byStrength: Record<string, number> = { strong: 0, medium: 0, weak: 0, unknown: 0 };
  for (const cit of citations) {
    const s = (cit as any).strength;
    if (s === 'strong' || s === 'medium' || s === 'weak') byStrength[s]++;
    else byStrength.unknown++;
  }

  return c.json({
    success: true,
    data: {
      totalCitations: citations.length,
      citedArticles: citedPublicationIds.size,
      totalPublished,
      citationRate,
      byModel,
      byStrength,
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

  const trendWhere: any = { detectedAt: { gte: startDate } };
  if (user.role !== 'SUPER_ADMIN') {
    trendWhere.publication = { content: { topic: { product: { companyId: user.companyId } } } };
  }
  const citations = await prisma.citation.findMany({
    where: trendWhere,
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

// POST /citations/check — 手动触发引用监测（后台异步执行，立即返回）
citationRoutes.post('/check', requireRole('OWNER'), zValidator('json', runCheckSchema), async (c) => {
  const user = c.get('user');

  if (!user.companyId) {
    return c.json({ success: false, error: { code: '1002', message: '请先设置转化目标' } }, 400);
  }

  const body = c.req.valid('json');
  const companyId = user.companyId;
  const userId = user.userId;

  // 后台异步执行，避免 HTTP 超时
  (async () => {
    try {
      await runCitationCheck(companyId, userId, {
        publicationIds: body.publicationIds,
        keywords: body.keywords,
        models: body.models,
      });
    } catch (err: any) {
      console.error('[CitationCheck] 后台执行失败:', err.message);
    }
  })();

  return c.json({
    success: true,
    data: {
      message: '引用监测已在后台启动，通常需要 1-3 分钟完成，请稍后刷新查看结果',
    },
  });
});

// GET /citations/unified — 收录+引用一体化（按发布记录汇总）
citationRoutes.get('/unified', async (c) => {
  const user = c.get('user');
  const limit = parseInt(c.req.query('limit') || '20');

  const unifiedPubWhere: any = { status: 'SUCCESS' };
  if (user.role !== 'SUPER_ADMIN') {
    unifiedPubWhere.content = { topic: { product: { companyId: user.companyId } } };
  }
  const publications = await prisma.publication.findMany({
    where: unifiedPubWhere,
    orderBy: { publishedAt: 'desc' },
    take: limit,
    include: {
      content: { select: { id: true, title: true } },
      citations: {
        orderBy: { detectedAt: 'desc' },
        take: 20,
        select: { id: true, aiModel: true, strength: true, detectedAt: true, citationPosition: true },
      },
      indexingResults: {
        orderBy: { verifiedAt: 'desc' },
        take: 6,
        select: { id: true, aiModel: true, indexed: true, verifiedAt: true },
      },
    },
  });

  const data = publications.map((pub) => {
    const strengthCounts = { strong: 0, medium: 0, weak: 0 };
    for (const cit of pub.citations) {
      const s = cit.strength as string | null;
      if (s === 'strong') strengthCounts.strong++;
      else if (s === 'medium') strengthCounts.medium++;
      else if (s === 'weak') strengthCounts.weak++;
    }

    const indexedModels = pub.indexingResults.filter((r) => r.indexed).map((r) => r.aiModel);
    const notIndexedModels = pub.indexingResults.filter((r) => !r.indexed).map((r) => r.aiModel);

    return {
      publicationId: pub.id,
      contentId: pub.content.id,
      contentTitle: pub.content.title,
      platform: pub.platform,
      url: pub.url,
      publishedAt: pub.publishedAt,
      totalCitations: pub.citations.length,
      strengthCounts,
      indexedModels,
      notIndexedModels,
      hasIndexingData: pub.indexingResults.length > 0,
      latestCitationAt: pub.citations[0]?.detectedAt ?? null,
    };
  });

  return c.json({ success: true, data });
});

// GET /citations/attribution/:publicationId — 效果归因时间轴
citationRoutes.get('/attribution/:publicationId', async (c) => {
  const user = c.get('user');
  const { publicationId } = c.req.param();

  const attrPubWhere: any = { id: publicationId };
  if (user.role !== 'SUPER_ADMIN') {
    attrPubWhere.content = { topic: { product: { companyId: user.companyId } } };
  }
  const pub = await prisma.publication.findFirst({
    where: attrPubWhere,
    include: {
      content: { select: { title: true } },
      citations: {
        orderBy: { detectedAt: 'asc' },
        select: { id: true, aiModel: true, strength: true, detectedAt: true, citationPosition: true },
      },
      indexingResults: {
        orderBy: { verifiedAt: 'asc' },
        select: { id: true, aiModel: true, indexed: true, verifiedAt: true },
      },
    },
  });

  if (!pub) {
    return c.json({ success: false, error: { code: '1002', message: '发布记录不存在' } }, 404);
  }

  // 构建时间轴事件（以 publishedAt 为 t=0）
  const baseTime = pub.publishedAt?.getTime() ?? pub.createdAt.getTime();

  const events: Array<{
    type: 'publish' | 'citation' | 'indexing';
    hoursAfter: number;
    model?: string;
    strength?: string | null;
    indexed?: boolean;
    label: string;
  }> = [
    { type: 'publish', hoursAfter: 0, label: '文章发布' },
  ];

  for (const cit of pub.citations) {
    const h = Math.round((cit.detectedAt.getTime() - baseTime) / 3600000);
    const strengthLabel = cit.strength === 'strong' ? '强' : cit.strength === 'medium' ? '中' : cit.strength === 'weak' ? '弱' : '';
    events.push({
      type: 'citation',
      hoursAfter: Math.max(0, h),
      model: cit.aiModel,
      strength: cit.strength,
      label: `${cit.aiModel} 引用${strengthLabel ? `（${strengthLabel}命中）` : ''}`,
    });
  }

  for (const idx of pub.indexingResults) {
    const h = Math.round((idx.verifiedAt.getTime() - baseTime) / 3600000);
    events.push({
      type: 'indexing',
      hoursAfter: Math.max(0, h),
      model: idx.aiModel,
      indexed: idx.indexed,
      label: `${idx.aiModel} ${idx.indexed ? '已收录' : '未收录'}`,
    });
  }

  events.sort((a, b) => a.hoursAfter - b.hoursAfter);

  // 按小时累积引用数（用于折线图）
  const maxHours = events.length > 1 ? events[events.length - 1].hoursAfter : 72;
  const milestones = [0, 6, 12, 24, 48, 72, 120, 168].filter((h) => h <= maxHours + 24);
  const cumulative = milestones.map((h) => ({
    hour: h,
    citations: pub.citations.filter((c) => {
      const diff = (c.detectedAt.getTime() - baseTime) / 3600000;
      return diff <= h;
    }).length,
  }));

  return c.json({
    success: true,
    data: {
      publicationId: pub.id,
      contentTitle: pub.content.title,
      publishedAt: pub.publishedAt,
      totalCitations: pub.citations.length,
      events,
      cumulativeTrend: cumulative,
    },
  });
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
