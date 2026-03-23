import { Hono } from 'hono';
import { prisma } from '../lib/prisma';
import { requireAuth, requireRole } from '../middleware/auth';
import { checkQuality } from '../services/quality-checker';
import { hasFeature, FeatureFlag } from '@geo/shared';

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
  if (!content || (user.role !== 'SUPER_ADMIN' && content.topic.product.companyId !== user.companyId)) {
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

  const isSuperAdmin = user.role === 'SUPER_ADMIN';
  const planType: string = user.planType ?? 'FREE';
  const showDetail = isSuperAdmin || hasFeature(planType, FeatureFlag.GEO_SCORE_DETAIL);
  const showBasic = isSuperAdmin || hasFeature(planType, FeatureFlag.GEO_SCORE_BASIC);

  return c.json({
    success: true,
    data: {
      // 旧字段（全套餐保留）
      overallScore: result.overallScore,
      passed: result.passed,
      checks: result.checks,
      // V2 基础字段（BASIC 及以上）
      ...(showBasic && {
        grade: result.grade,
        dimensionScores: result.dimensionScores,
      }),
      // V2 完整字段（PRO 及以上）
      ...(showDetail && {
        deductions: result.deductions,
      }),
    },
  });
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

  if (!report || (user.role !== 'SUPER_ADMIN' && report.content.topic.product.companyId !== user.companyId)) {
    return c.json({ success: false, error: { code: '1002', message: '检查报告不存在' } }, 404);
  }

  const isSuperAdmin = user.role === 'SUPER_ADMIN';
  const planType: string = user.planType ?? 'FREE';
  const showDetail = isSuperAdmin || hasFeature(planType, FeatureFlag.GEO_SCORE_DETAIL);
  const showBasic = isSuperAdmin || hasFeature(planType, FeatureFlag.GEO_SCORE_BASIC);

  const checks = report.checks as any[];
  const deductions = checks.filter((c: any) => c.score < 0);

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
      ...(showBasic && {
        grade: scoreToGrade(report.overallScore),
      }),
      ...(showDetail && {
        deductions,
      }),
    },
  });
});

function scoreToGrade(score: number): 'A' | 'B' | 'C' | 'D' | 'F' {
  if (score >= 90) return 'A';
  if (score >= 75) return 'B';
  if (score >= 60) return 'C';
  if (score >= 45) return 'D';
  return 'F';
}
