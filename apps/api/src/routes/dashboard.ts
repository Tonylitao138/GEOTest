import { Hono } from 'hono';
import { prisma } from '../lib/prisma';
import { requireAuth } from '../middleware/auth';
import { getUsageSummary } from '../lib/quota';

export const dashboardRoutes = new Hono();

dashboardRoutes.use('*', requireAuth);

// GET /dashboard/overview
dashboardRoutes.get('/overview', async (c) => {
  const user = c.get('user');
  const companyId = user.companyId;
  const days = parseInt(c.req.query('days') || '30', 10);

  const since = new Date();
  since.setDate(since.getDate() - days);
  since.setHours(0, 0, 0, 0);

  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);

  const isSuperAdmin = user.role === 'SUPER_ADMIN';

  const products = isSuperAdmin
    ? await prisma.product.findMany({ select: { id: true } })
    : companyId
      ? await prisma.product.findMany({ where: { companyId }, select: { id: true } })
      : [];
  const productIds = products.map((p) => p.id);

  const topicWhere = productIds.length ? { productId: { in: productIds } } : { productId: '__none__' };

  const [
    topicTotal,
    topicToday,
    contentTotal,
    contentToday,
    galleryCount,
    accountCount,
    accounts,
  ] = await Promise.all([
    prisma.topic.count({ where: topicWhere }),
    prisma.topic.count({ where: { ...topicWhere, createdAt: { gte: todayStart } } }),
    prisma.content.count({ where: { topic: topicWhere } }),
    prisma.content.count({ where: { topic: topicWhere, createdAt: { gte: todayStart } } }),
    (isSuperAdmin || companyId) ? prisma.galleryImage.count(isSuperAdmin ? undefined : { where: { companyId: companyId! } }) : Promise.resolve(0),
    (isSuperAdmin || companyId) ? prisma.platformAccount.count(isSuperAdmin ? undefined : { where: { companyId: companyId! } }) : Promise.resolve(0),
    (isSuperAdmin || companyId)
      ? prisma.platformAccount.findMany({
          where: isSuperAdmin ? undefined : { companyId: companyId! },
          select: { id: true, platform: true, displayName: true, status: true, lastUsedAt: true },
          orderBy: { updatedAt: 'desc' },
        })
      : Promise.resolve([]),
  ]);

  const publications = await prisma.publication.findMany({
    where: { content: { topic: topicWhere } },
    select: { id: true, status: true, platform: true, createdAt: true, publishedAt: true },
  });

  const pubTotal = publications.length;
  const pubSuccess = publications.filter((p) => p.status === 'SUCCESS').length;
  const pubFailed = publications.filter((p) => p.status === 'FAILED').length;
  const pubToday = publications.filter((p) => p.createdAt >= todayStart).length;
  const successRate = pubTotal > 0 ? Math.round((pubSuccess / pubTotal) * 1000) / 10 : 0;

  // 发布趋势（按日），包含今天共 days+1 天
  const trendMap: Record<string, { success: number; fail: number; total: number }> = {};
  for (let i = 0; i <= days; i++) {
    const d = new Date(since);
    d.setDate(d.getDate() + i);
    const key = `${d.getMonth() + 1}/${d.getDate()}`;
    trendMap[key] = { success: 0, fail: 0, total: 0 };
  }
  for (const pub of publications) {
    if (pub.createdAt < since) continue;
    const d = pub.createdAt;
    const key = `${d.getMonth() + 1}/${d.getDate()}`;
    if (!trendMap[key]) continue;
    trendMap[key].total++;
    if (pub.status === 'SUCCESS') trendMap[key].success++;
    if (pub.status === 'FAILED') trendMap[key].fail++;
  }
  const publishTrend = Object.entries(trendMap).map(([date, v]) => ({
    date,
    success: v.success,
    fail: v.fail,
    rate: v.total > 0 ? Math.round((v.success / v.total) * 1000) / 10 : 0,
  }));

  // 内容转化漏斗（时间范围内）
  const topicsInRange = await prisma.topic.count({ where: { ...topicWhere, createdAt: { gte: since } } });
  const contentsInRange = await prisma.content.count({ where: { topic: topicWhere, createdAt: { gte: since } } });
  const pubSuccessInRange = publications.filter((p) => p.createdAt >= since && p.status === 'SUCCESS').length;

  // 周环比
  const thisWeekStart = new Date();
  thisWeekStart.setDate(thisWeekStart.getDate() - thisWeekStart.getDay() + 1);
  thisWeekStart.setHours(0, 0, 0, 0);
  const lastWeekStart = new Date(thisWeekStart);
  lastWeekStart.setDate(lastWeekStart.getDate() - 7);

  const dayNames = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];
  const weekComparison = dayNames.map((name, i) => {
    const thisDay = new Date(thisWeekStart);
    thisDay.setDate(thisDay.getDate() + i);
    const thisDayEnd = new Date(thisDay);
    thisDayEnd.setDate(thisDayEnd.getDate() + 1);

    const lastDay = new Date(lastWeekStart);
    lastDay.setDate(lastDay.getDate() + i);
    const lastDayEnd = new Date(lastDay);
    lastDayEnd.setDate(lastDayEnd.getDate() + 1);

    const thisCount = publications.filter(
      (p) => p.createdAt >= thisDay && p.createdAt < thisDayEnd
    ).length;
    const lastCount = publications.filter(
      (p) => p.createdAt >= lastDay && p.createdAt < lastDayEnd
    ).length;

    return { name, thisWeek: thisCount, lastWeek: lastCount };
  });

  // 平台发布成功率
  const platformStats: Record<string, { total: number; success: number }> = {};
  for (const pub of publications) {
    if (!platformStats[pub.platform]) platformStats[pub.platform] = { total: 0, success: 0 };
    platformStats[pub.platform].total++;
    if (pub.status === 'SUCCESS') platformStats[pub.platform].success++;
  }
  const platformSuccessRate = Object.entries(platformStats).map(([platform, v]) => ({
    platform,
    total: v.total,
    success: v.success,
    rate: v.total > 0 ? Math.round((v.success / v.total) * 1000) / 10 : 0,
  }));

  // 套餐用量
  const ownerId = user.parentId || user.userId;
  const quotaUsage = await getUsageSummary(ownerId, user.planType, companyId);

  // 快速开始完成状态
  const hasCompany = !!companyId;
  const hasKeywords = productIds.length
    ? (await prisma.keywordTree.count({ where: { productId: { in: productIds } } })) > 0
    : false;
  const hasContent = contentTotal > 0;
  const hasAccount = accountCount > 0;
  const hasPublished = pubSuccess > 0;

  return c.json({
    success: true,
    data: {
      stats: {
        topicTotal,
        topicToday,
        contentTotal,
        contentToday,
        pubTotal,
        pubToday,
        pubSuccess,
        pubFailed,
        successRate,
        galleryCount,
        accountCount,
      },
      publishTrend,
      funnel: {
        topics: topicsInRange,
        contents: contentsInRange,
        published: pubSuccessInRange,
      },
      weekComparison,
      accounts,
      platformSuccessRate,
      quickStart: {
        company: hasCompany,
        keywords: hasKeywords,
        content: hasContent,
        account: hasAccount,
        published: hasPublished,
      },
      quota: quotaUsage,
    },
  });
});
