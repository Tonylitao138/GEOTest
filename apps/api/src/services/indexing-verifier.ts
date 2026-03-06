import { prisma } from '../lib/prisma';
import { callLLM, type ProviderName } from '../lib/llm';

const VERIFY_MODELS: ProviderName[] = ['deepseek', 'qwen', 'doubao', 'wenxin', 'kimi', 'zhipu', 'spark', 'hunyuan'];

export async function verifyIndexing(publicationId: string, jobId: string, selectedModels?: string[]) {
  const modelsToVerify = selectedModels?.length
    ? VERIFY_MODELS.filter((m) => selectedModels.includes(m))
    : VERIFY_MODELS;
  try {
    await prisma.job.update({ where: { id: jobId }, data: { status: 'PROCESSING', progress: 10 } });

    const pub = await prisma.publication.findUniqueOrThrow({
      where: { id: publicationId },
      include: {
        content: {
          include: {
            topic: {
              include: { product: { include: { company: true } } },
            },
          },
        },
      },
    });

    const content = pub.content;
    const topic = content.topic;
    const company = topic.product.company;
    const keywords = topic.keywords as any;
    const mainKw = keywords?.main?.[0] || topic.title;
    const brandName = company.name;

    await prisma.job.update({ where: { id: jobId }, data: { progress: 20 } });

    const progressPerModel = 70 / modelsToVerify.length;
    let currentProgress = 20;

    for (const model of modelsToVerify) {
      try {
        const result = await checkModelIndexing(
          model,
          mainKw,
          brandName,
          content.title,
          pub.url || undefined,
        );

        await prisma.indexingResult.create({
          data: {
            publicationId,
            aiModel: model,
            indexed: result.indexed,
            snippet: result.snippet || null,
            suggestion: result.suggestion || null,
          },
        });
      } catch (err: any) {
        await prisma.indexingResult.create({
          data: {
            publicationId,
            aiModel: model,
            indexed: false,
            suggestion: `验证失败: ${err.message}`,
          },
        });
      }

      currentProgress += progressPerModel;
      await prisma.job.update({ where: { id: jobId }, data: { progress: Math.round(currentProgress) } });
    }

    await prisma.job.update({
      where: { id: jobId },
      data: { status: 'COMPLETED', progress: 100, completedAt: new Date() },
    });
  } catch (err: any) {
    await prisma.job.update({
      where: { id: jobId },
      data: { status: 'FAILED', error: err.message },
    }).catch(() => {});
  }
}

interface IndexingCheckResult {
  indexed: boolean;
  snippet?: string;
  suggestion?: string;
}

async function checkModelIndexing(
  provider: ProviderName,
  keyword: string,
  brandName: string,
  articleTitle: string,
  publishUrl?: string,
): Promise<IndexingCheckResult> {
  const prompt = `请你作为 AI 搜索助手回答以下问题：

"${keyword}"

请给出详细、专业的回答，并列出你参考的信息来源（如果有的话）。`;

  const result = await callLLM({
    messages: [{ role: 'user', content: prompt }],
    temperature: 0.3,
    maxTokens: 2048,
    purpose: 'indexing_verify',
    provider,
  });

  const response = result.content.toLowerCase();
  const brandLower = brandName.toLowerCase();
  const titleLower = articleTitle.toLowerCase();

  const mentionsBrand = response.includes(brandLower);
  const mentionsTitle = response.includes(titleLower.slice(0, 20));
  const mentionsUrl = publishUrl ? response.includes(publishUrl.toLowerCase()) : false;

  const indexed = mentionsBrand || mentionsTitle || mentionsUrl;

  let snippet: string | undefined;
  if (indexed) {
    const searchTerm = mentionsBrand ? brandLower : titleLower.slice(0, 20);
    const idx = response.indexOf(searchTerm);
    if (idx >= 0) {
      const start = Math.max(0, idx - 50);
      const end = Math.min(response.length, idx + searchTerm.length + 100);
      snippet = result.content.slice(start, end);
    }
  }

  let suggestion: string | undefined;
  if (!indexed) {
    suggestion = generateSuggestion(provider, keyword, brandName);
  }

  return { indexed, snippet, suggestion };
}

function generateSuggestion(provider: string, keyword: string, brandName: string): string {
  const providerLabel: Record<string, string> = {
    deepseek: 'DeepSeek', qwen: '通义千问', doubao: '豆包',
    wenxin: '文心一言', kimi: 'Kimi', zhipu: '智谱清言', spark: '讯飞星火', hunyuan: '腾讯混元',
  };
  const name = providerLabel[provider] || provider;
  return `${name} 回复中未提及「${brandName}」。建议：1) 在更多平台发布相关内容 2) 文章标题和正文强化品牌关键词 3) 增加 Schema.org 标记 4) 提升内容的 E-E-A-T 属性`;
}
