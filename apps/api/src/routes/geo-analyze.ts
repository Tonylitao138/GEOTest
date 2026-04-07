import { Hono } from 'hono';
import { requireAuth, requireRole } from '../middleware/auth';
import { featureGuard } from '../middleware/feature-guard';
import { FeatureFlag, hasFeature } from '@geo/shared';
import { fetchFromUrl, extractHeadingsFromMarkdown } from '../services/content-fetcher';
import { analyzeContent } from '../services/quality-checker';
import { recordUsage, checkQuota } from '../lib/quota';

/**
 * 从文本中提取高频中文词组作为推断关键词（无 topic 时的降级方案）。
 * 提取 2-6 字高频中文短语，按出现次数排序取 Top 3。
 */
function inferTopicKeywords(text: string, title: string): { keywords: { main: string[] } } {
  const combined = title + ' ' + text.slice(0, 2000);
  const phrases = combined.match(/[\u4e00-\u9fa5]{2,6}/g) || [];
  const freq = new Map<string, number>();
  for (const p of phrases) {
    if (p.length < 2) continue;
    freq.set(p, (freq.get(p) || 0) + 1);
  }
  const stopWords = new Set(['我们', '他们', '可以', '没有', '这个', '那个', '因为', '所以', '但是', '如果', '已经', '需要', '进行', '通过', '使用', '包括', '以及', '或者', '其中', '目前', '同时', '不同', '相关', '对于']);
  const sorted = [...freq.entries()]
    .filter(([w]) => !stopWords.has(w) && w.length >= 2)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([w]) => w);
  return { keywords: { main: sorted } };
}

export const geoAnalyzeRoutes = new Hono();

geoAnalyzeRoutes.use('*', requireAuth);

/**
 * POST /geo-analyze
 * Body: { url?: string; text?: string; title?: string }
 *
 * 套餐限制：
 *   PRO         → 10 次/月（GEO_ANALYZE quota）
 *   ULTIMATE    → 不限（quota 为 -1 特殊处理）
 *   其他        → featureGuard 拦截（403）
 */
geoAnalyzeRoutes.post(
  '/',
  requireRole('OWNER', 'OPERATOR'),
  featureGuard(FeatureFlag.GEO_ANALYZE_URL_TEXT),
  async (c) => {
    const user = c.get('user');
    const planType: string = user.planType ?? 'FREE';
    const ownerId: string = user.parentId || user.userId;

    const body = await c.req.json<{ url?: string; text?: string; title?: string }>();

    if (!body.url && !body.text) {
      return c.json({ success: false, error: { code: '1001', message: '请提供 url 或 text 参数' } }, 400);
    }

    // 旗舰版不限次数，其他付费版 10 次/月
    const isUnlimited = planType === 'ULTIMATE' || planType === 'SPECIAL';
    if (!isUnlimited) {
      const quota = await checkQuota(ownerId, planType as any, 'GEO_ANALYZE', 1);
      if (!quota.allowed) {
        return c.json({
          success: false,
          error: {
            code: '4003',
            message: `GEO 分析次数已用完（${quota.used}/${quota.limit}），请升级套餐`,
            details: { used: quota.used, limit: quota.limit, remaining: quota.remaining },
          },
        }, 429);
      }
    }

    let text: string;
    let title: string;
    let headings: any[] = [];
    let sourceUrl: string | undefined;
    let schemaOrg: any = null;

    if (body.url) {
      try {
        const fetched = await fetchFromUrl(body.url);
        text = fetched.text;
        title = body.title || fetched.title;
        headings = fetched.headings;
        sourceUrl = body.url;
        schemaOrg = fetched.schemaOrg || null;
      } catch (err: any) {
        return c.json({
          success: false,
          error: { code: '2001', message: `URL 抓取失败：${err.message}` },
        }, 422);
      }
    } else {
      text = body.text!;
      title = body.title || '';
      headings = extractHeadingsFromMarkdown(text);
    }

    const inferredTopic = inferTopicKeywords(text, title);
    const result = analyzeContent(text, title, inferredTopic, schemaOrg);

    // 按套餐决定返回字段
    const showDetail = hasFeature(planType, FeatureFlag.GEO_SCORE_DETAIL);
    const showBasic  = hasFeature(planType, FeatureFlag.GEO_SCORE_BASIC);

    // 记录用量（非旗舰版）
    if (!isUnlimited) {
      await recordUsage(ownerId, planType as any, 'GEO_ANALYZE', 1);
    }

    return c.json({
      success: true,
      data: {
        title,
        sourceUrl,
        overallScore: result.overallScore,
        passed: result.passed,
        checks: result.checks,
        headings,
        ...(showBasic && {
          grade: result.grade,
          dimensionScores: result.dimensionScores,
        }),
        ...(showDetail && {
          deductions: result.deductions,
        }),
      },
    });
  },
);

/**
 * GET /geo-analyze/usage
 * 返回当月分析次数用量
 */
geoAnalyzeRoutes.get('/usage', async (c) => {
  const user = c.get('user');
  const planType: string = user.planType ?? 'FREE';
  const ownerId: string = user.parentId || user.userId;

  const isUnlimited = planType === 'ULTIMATE' || planType === 'SPECIAL';
  if (isUnlimited) {
    return c.json({ success: true, data: { used: 0, limit: -1, unlimited: true } });
  }

  const hasPerm = hasFeature(planType, FeatureFlag.GEO_ANALYZE_URL_TEXT);
  if (!hasPerm) {
    return c.json({ success: true, data: { used: 0, limit: 0, unlimited: false } });
  }

  const quota = await checkQuota(ownerId, planType as any, 'GEO_ANALYZE', 0);
  return c.json({ success: true, data: { used: quota.used, limit: quota.limit, unlimited: false } });
});
