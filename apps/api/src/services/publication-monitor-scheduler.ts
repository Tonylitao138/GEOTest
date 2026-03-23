import { prisma } from '../lib/prisma';
import { hasFeature, FeatureFlag } from '@geo/shared';
import { runCitationCheck } from './citation-monitor';

const CHECK_DELAY_HOURS = 72;

/**
 * 当发布成功时，登记 72h 监测任务。
 * 实际执行由 worker 轮询 checkPending72hPublications() 触发。
 */
export async function schedule72hMonitor(publicationId: string, userId: string) {
  const pub = await prisma.publication.findUnique({
    where: { id: publicationId },
    include: {
      content: {
        select: {
          topic: { select: { product: { select: { companyId: true } } } },
        },
      },
    },
  });
  if (!pub || pub.status !== 'SUCCESS' || !pub.publishedAt) return;

  // 通过 Job 表持久化调度任务（用 createdAt + 72h 作为到期时间）
  await prisma.job.create({
    data: {
      type: 'publication_monitor_72h',
      userId,
      input: {
        publicationId,
        companyId: pub.content.topic.product.companyId,
        // 记录期望执行时间，worker 读取此字段决定是否到期
        executeAfter: new Date(pub.publishedAt.getTime() + CHECK_DELAY_HOURS * 3600 * 1000).toISOString(),
      },
      status: 'PENDING',
    },
  });
}

/**
 * Worker 调用：处理到期的 72h 监测任务
 * 按套餐执行：ULTIMATE=自动执行；PRO/BASIC=写提醒；FREE=跳过
 */
export async function processPending72hJobs(): Promise<number> {
  const now = new Date();

  // 只查找可能到期的任务（createdAt 至少 72h 前），避免全表扫描
  const cutoff = new Date(now.getTime() - CHECK_DELAY_HOURS * 3600000);
  const jobs = await prisma.job.findMany({
    where: {
      type: 'publication_monitor_72h',
      status: 'PENDING',
      createdAt: { lte: cutoff },
    },
    take: 10,
    orderBy: { createdAt: 'asc' },
  });

  if (jobs.length === 0) return 0;

  for (const job of jobs) {
    const input = job.input as { publicationId: string; companyId: string };

    // 检查是否到期（优先读 input.executeAfter，降级用 createdAt + 72h）
    const input2 = job.input as { publicationId: string; companyId: string; executeAfter?: string };
    const executeAfter = input2.executeAfter ? new Date(input2.executeAfter) : new Date(job.createdAt.getTime() + CHECK_DELAY_HOURS * 3600000);
    if (now < executeAfter) continue;

    try {
      await prisma.job.update({ where: { id: job.id }, data: { status: 'PROCESSING' } });

      // 获取用户信息和套餐
      const user = await prisma.user.findUnique({
        where: { id: job.userId },
        select: { id: true, planType: true },
      });
      if (!user) {
        await prisma.job.update({ where: { id: job.id }, data: { status: 'FAILED', error: 'User not found' } });
        continue;
      }

      const planType = user.planType;
      const isUltimate = hasFeature(planType, FeatureFlag.CITATION_AUTO_72H);
      const hasRemind = hasFeature(planType, FeatureFlag.CITATION_REMIND_72H);

      if (isUltimate) {
        // 自动执行引用监测
        await runCitationCheck(input.companyId, user.id, {
          publicationIds: [input.publicationId],
        });

        await prisma.notification.create({
          data: {
            userId: user.id,
            type: 'citation_auto_done',
            title: '72h 引用监测已完成',
            body: '您的文章发布满 72 小时，系统已自动完成引用监测，请前往引用监测查看结果。',
            linkUrl: '/analytics/citations',
          },
        });
      } else if (hasRemind) {
        // 写站内提醒
        const pub = await prisma.publication.findUnique({
          where: { id: input.publicationId },
          include: { content: { select: { title: true } } },
        });
        const title = pub?.content?.title ?? '文章';

        await prisma.notification.create({
          data: {
            userId: user.id,
            type: 'citation_remind_72h',
            title: '发布满 72 小时，建议监测引用效果',
            body: `您的文章《${title}》已发布满 72 小时，建议前往引用监测查看 AI 引用效果。`,
            linkUrl: '/analytics/citations',
          },
        });
      }
      // FREE 套餐：跳过，仅标记完成

      await prisma.job.update({ where: { id: job.id }, data: { status: 'COMPLETED' } });
    } catch (err: any) {
      console.error(`[72hMonitor] Job ${job.id} failed:`, err.message);
      await prisma.job.update({ where: { id: job.id }, data: { status: 'FAILED', error: err.message } });
    }
  }
  return jobs.length;
}
