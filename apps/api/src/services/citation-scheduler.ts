import { prisma } from '../lib/prisma';
import { MONITOR } from '@geo/shared';
import { runCitationCheck } from './citation-monitor';

/**
 * 按套餐频率自动执行引用监测。
 * 扫描所有有 OWNER 且套餐间隔 > 0 的企业，
 * 判断距上次检测是否已超过该套餐的间隔，超过则触发。
 */
export async function processScheduledCitationChecks(): Promise<number> {
  const intervals = MONITOR.CITATION_CHECK_INTERVAL_HOURS;
  const now = Date.now();
  let triggered = 0;

  const companies = await prisma.company.findMany({
    select: {
      id: true,
      users: {
        where: { role: 'OWNER' },
        select: { id: true, planType: true },
        take: 1,
      },
    },
  });

  for (const company of companies) {
    const owner = company.users[0];
    if (!owner) continue;

    const intervalHours = intervals[owner.planType] ?? 0;
    if (intervalHours <= 0) continue;

    const lastCitation = await prisma.citation.findFirst({
      where: {
        publication: {
          content: { topic: { product: { companyId: company.id } } },
        },
      },
      orderBy: { detectedAt: 'desc' },
      select: { detectedAt: true },
    });

    const msSinceLast = lastCitation ? now - lastCitation.detectedAt.getTime() : Infinity;
    if (msSinceLast < intervalHours * 3600 * 1000) continue;

    try {
      await runCitationCheck(company.id, owner.id);
      triggered++;
    } catch (err: any) {
      console.warn(`[CitationScheduler] company=${company.id} failed:`, err.message);
    }
  }

  return triggered;
}
