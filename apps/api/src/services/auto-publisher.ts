import { prisma } from '../lib/prisma';
import { checkQuality } from './quality-checker';
import { randomBytes } from 'crypto';

interface AutoPublishConfig {
  enabled: boolean;
  platforms: string[];
  qualityCheck: boolean;
  minQualityScore: number;
}

function parseConfig(raw: unknown): AutoPublishConfig | null {
  if (!raw || typeof raw !== 'object') return null;
  const cfg = raw as Record<string, unknown>;
  if (!cfg.enabled) return null;
  const platforms = Array.isArray(cfg.platforms) ? cfg.platforms.filter((p): p is string => typeof p === 'string' && p.length > 0) : [];
  if (platforms.length === 0) return null;
  return {
    enabled: true,
    platforms,
    qualityCheck: cfg.qualityCheck !== false,
    minQualityScore: typeof cfg.minQualityScore === 'number' ? cfg.minQualityScore : 60,
  };
}

export async function tryAutoPublish(contentId: string, userId: string): Promise<void> {
  try {
    const content = await prisma.content.findUnique({
      where: { id: contentId },
      include: { topic: { include: { product: { include: { company: true } } } } },
    });
    if (!content || content.status !== 'GENERATED') return;

    const config = parseConfig(content.topic.product.company.autoPublishConfig);
    if (!config) return;

    console.log(`[AutoPublish] Starting for content ${contentId}, platforms: ${config.platforms.join(', ')}`);

    if (config.qualityCheck) {
      const result = await checkQuality(contentId);
      console.log(`[AutoPublish] Quality check: score=${result.overallScore}, passed=${result.passed}`);
      if (!result.passed || result.overallScore < config.minQualityScore) {
        console.log(`[AutoPublish] Skipped: quality score ${result.overallScore} < ${config.minQualityScore}`);
        return;
      }
    } else {
      await prisma.content.update({
        where: { id: contentId },
        data: { status: 'CHECKED' },
      });
    }

    const companyId = content.topic.product.company.id;
    const accounts = await prisma.platformAccount.findMany({
      where: { companyId, status: 'CONNECTED' },
    });
    const accountMap = new Map(accounts.map((a) => [a.platform, a.id]));

    for (const platform of config.platforms) {
      const accountId = accountMap.get(platform) || undefined;
      const idempotentKey = `auto_${contentId}_${platform}_${randomBytes(4).toString('hex')}`;

      await prisma.publication.create({
        data: {
          contentId,
          platform,
          accountId,
          status: 'PENDING_EXTENSION',
          idempotentKey,
        },
      });

      console.log(`[AutoPublish] Created publication for ${platform} (content=${contentId})`);
    }

    console.log(`[AutoPublish] Done: ${config.platforms.length} publish tasks created`);
  } catch (err: any) {
    console.error(`[AutoPublish] Error for content ${contentId}:`, err.message);
  }
}
