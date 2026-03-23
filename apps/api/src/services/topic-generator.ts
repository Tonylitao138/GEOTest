import { prisma } from '../lib/prisma';
import { callLLM, type ProviderName } from '../lib/llm';

export async function generateTopics(
  productId: string,
  count: number,
  jobId: string,
  userId: string,
  userKeywords?: string[],
  provider?: ProviderName,
) {
  try {
    await prisma.job.update({ where: { id: jobId }, data: { status: 'PROCESSING', progress: 10 } });

    const product = await prisma.product.findUniqueOrThrow({
      where: { id: productId },
      include: { company: true },
    });

    let keywordList = '';
    if (userKeywords && userKeywords.length > 0) {
      keywordList = userKeywords.join('、');
    } else {
      const dbKeywords = await prisma.keywordTree.findMany({
        where: { productId, level: 'LONGTAIL' },
        take: 20,
      });
      keywordList = dbKeywords.map((k) => k.keyword).join('、');
    }

    const kwInstruction = userKeywords && userKeywords.length > 0
      ? `以下是用户通过关键词蒸馏精选的高分关键词，每个选题必须围绕其中一个或多个关键词展开，标题必须包含至少一个蒸馏关键词：\n${keywordList}`
      : `相关关键词：${keywordList || '无'}`;

    // 读取用户文章配置
    const rawConfig = product.company.articleConfig as any;
    const artCfg = rawConfig && typeof rawConfig === 'object' ? rawConfig : {};

    const audienceMap: Record<string, string> = {
      decision_maker: '面向企业决策者，选题侧重商业价值、成本效益和决策依据',
      technical: '面向技术人员，选题可涉及技术细节、方案对比和实现路径',
      consumer: '面向普通消费者，选题要通俗易懂，贴近日常生活场景',
      practitioner: '面向行业从业者，选题关注行业趋势和实操方法',
    };
    const audienceHint = audienceMap[artCfg.audience] || '';

    const focusMap: Record<string, string> = {
      practical: '选题优先侧重"怎么做"类实操方案型',
      data: '选题优先侧重数据分析和趋势洞察型',
      case: '选题优先侧重案例故事和场景还原型',
    };
    const focusHint = focusMap[artCfg.contentFocus] || '';

    const wcMap: Record<string, string> = {
      short: '800~1000',
      medium: '1200~1500',
      long: '1800~2500',
    };
    const wordCountRange = wcMap[artCfg.wordCount] || wcMap.medium;

    const prompt = `你是一个 GEO（生成式引擎优化）内容策划专家，负责为中国市场的品牌客户策划选题。

目标：为以下品牌生成 ${count} 个高质量选题，这些选题应当容易被中国 AI 搜索引擎（豆包、DeepSeek、千问）引用。

品牌信息：
- 企业：${product.company.name}
- 行业：${product.company.industry}
- 产品：${product.name}
- 产品描述：${product.description || '无'}

关键词要求（最重要）：
${kwInstruction}

选题要求：
1. 每个选题标题必须直接包含上述关键词中的至少一个核心词
2. 标题使用用户常问的疑问句式（如"如何…"、"为什么…"、"哪个…最好"、"…怎么选"）
3. 涵盖多种差异化角度：问题解决、对比分析、案例研究、数据洞察
4. 选题的 keywords.main 必须是来自上述蒸馏关键词，keywords.longTail 可以基于蒸馏关键词扩展
5. 适合 ${wordCountRange} 字的文章
${audienceHint ? `6. ${audienceHint}` : ''}
${focusHint ? `${audienceHint ? '7' : '6'}. ${focusHint}` : ''}

请严格按以下 JSON 数组格式输出，不要输出其他内容：
[
  {
    "title": "选题标题（必须包含蒸馏关键词）",
    "keywords": { "main": ["来自蒸馏关键词"], "longTail": ["基于蒸馏关键词的长尾扩展"] },
    "angle": "problem_solving | comparison | case_study | data_insight",
    "estimatedScore": 0.8
  }
]`;

    await prisma.job.update({ where: { id: jobId }, data: { progress: 30 } });

    const result = await callLLM({
      messages: [{ role: 'user', content: prompt }],
      temperature: 0.8,
      maxTokens: 4096,
      purpose: 'topic_generate',
      userId,
      provider,
    });

    await prisma.job.update({ where: { id: jobId }, data: { progress: 70 } });

    let topics: any[];
    try {
      const jsonStr = result.content.replace(/```json?\n?/g, '').replace(/```/g, '').trim();
      topics = JSON.parse(jsonStr);
    } catch {
      topics = [{ title: result.content.slice(0, 100), keywords: { main: [], longTail: [] }, angle: 'problem_solving', estimatedScore: 0.5 }];
    }

    for (const t of topics) {
      await prisma.topic.create({
        data: {
          productId,
          title: t.title,
          keywords: t.keywords,
          angle: t.angle,
          estimatedScore: t.estimatedScore,
          status: 'DRAFT',
          jobId,
        },
      });
    }

    await prisma.job.update({
      where: { id: jobId },
      data: { status: 'COMPLETED', progress: 100, result: { count: topics.length }, completedAt: new Date() },
    });
  } catch (err: any) {
    await prisma.job.update({
      where: { id: jobId },
      data: { status: 'FAILED', error: err.message },
    });
  }
}
