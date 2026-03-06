import { Hono } from 'hono';
import { prisma } from '../lib/prisma';
import { requireAuth, requireRole } from '../middleware/auth';
import { checkQuality } from '../services/quality-checker';

export const qualityRoutes = new Hono();

qualityRoutes.use('*', requireAuth);

// POST /quality/check
qualityRoutes.post('/check', requireRole('OWNER', 'OPERATOR'), async (c) => {
  const { contentId, version } = await c.req.json<{ contentId: string; version?: number }>();
  if (!contentId) {
    return c.json({ success: false, error: { code: '1001', message: '请提供内容 ID' } }, 400);
  }

  const user = c.get('user');
  const content = await prisma.content.findFirst({
    where: { id: contentId },
    include: { topic: { select: { product: { select: { companyId: true } } } } },
  });
  if (!content || content.topic.product.companyId !== user.companyId) {
    return c.json({ success: false, error: { code: '1002', message: '内容不存在' } }, 404);
  }

  let overrideText: string | undefined;
  let overrideTitle: string | undefined;

  if (version != null) {
    const ver = await prisma.contentVersion.findUnique({
      where: { contentId_version: { contentId, version } },
    });
    if (ver) {
      overrideText = ver.content;
      overrideTitle = ver.title;
    }
  }

  const result = await checkQuality(contentId, overrideText, overrideTitle);

  return c.json({ success: true, data: result });
});

// GET /quality/report/:contentId
qualityRoutes.get('/report/:contentId', async (c) => {
  const user = c.get('user');
  const { contentId } = c.req.param();

  const report = await prisma.qualityReport.findFirst({
    where: { contentId },
    orderBy: { createdAt: 'desc' },
    include: { content: { select: { topic: { select: { product: { select: { companyId: true } } } } } } },
  });

  if (!report || report.content.topic.product.companyId !== user.companyId) {
    return c.json({ success: false, error: { code: '1002', message: '检查报告不存在' } }, 404);
  }

  return c.json({
    success: true,
    data: {
      contentId: report.contentId,
      overallScore: report.overallScore,
      passed: report.passed,
      checks: report.checks,
      originalityScore: report.originalityScore,
      sensitiveWords: report.sensitiveWords,
      checkedAt: report.createdAt,
    },
  });
});
