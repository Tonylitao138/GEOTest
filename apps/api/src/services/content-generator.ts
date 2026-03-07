import { prisma } from '../lib/prisma';
import { callLLM, type ProviderName } from '../lib/llm';
import { searchKnowledge } from './knowledge-search';

export async function generateContent(
  topicId: string,
  jobId: string,
  userId: string,
  opts?: { angle?: string; provider?: ProviderName },
) {
  try {
    await prisma.job.update({ where: { id: jobId }, data: { status: 'PROCESSING', progress: 10 } });

    const topic = await prisma.topic.findUniqueOrThrow({
      where: { id: topicId },
      include: { product: { include: { company: true } } },
    });

    const companyId = topic.product.company.id;
    const companyName = topic.product.company.name;
    const companyDesc = topic.product.company.description || '';
    const productName = topic.product.name;
    const productDesc = topic.product.description || '';
    const industry = topic.product.company.industry;
    const website = topic.product.company.website || '';

    const angleMap: Record<string, string> = {
      problem_solving: '以解决实际业务问题为切入，给出可落地的行动方案和决策依据',
      comparison: '以客观对比分析为切入，横向评测不同方案的适用场景、优劣与选型建议',
      case_study: '以行业真实案例为切入，还原业务场景，用数据说明方案效果与经验教训',
      data_insight: '以行业数据和趋势洞察为切入，用权威统计支撑核心观点，预判发展方向',
    };
    const angleInstr = angleMap[opts?.angle || topic.angle || 'problem_solving'] || angleMap.problem_solving;
    const keywords = topic.keywords as any;
    const mainKw = keywords?.main?.join('、') || '';
    const longTailKw = keywords?.longTail?.join('、') || '';

    // ---- 语义搜索企业知识库 ----
    let knowledgeContext = '';
    try {
      const searchQuery = `${topic.title} ${mainKw} ${productName}`;
      const chunks = await searchKnowledge(searchQuery, companyId, 5);
      if (chunks.length > 0) {
        const snippets = chunks.map((c) => `【${c.title}】${c.text}`);
        knowledgeContext = snippets.join('\n\n');
      } else {
        const docs = await prisma.knowledgeDoc.findMany({
          where: { companyId, status: 'READY' },
          select: { title: true, summary: true, content: true },
          take: 5,
          orderBy: { createdAt: 'desc' },
        });
        if (docs.length > 0) {
          const snippets = docs.map((d) => {
            const text = d.summary || d.content.slice(0, 500);
            return `【${d.title}】${text}`;
          });
          knowledgeContext = snippets.join('\n\n');
        }
      }
    } catch {}

    // ---- 拉取历史引用/监控反馈 ----
    let feedbackContext = '';
    try {
      const recentCitations = await prisma.citation.findMany({
        where: { publication: { content: { topic: { productId: topic.productId } } } },
        orderBy: { detectedAt: 'desc' },
        take: 10,
        select: { aiModel: true, queryKeyword: true, citationPosition: true, citationContext: true },
      });
      if (recentCitations.length > 0) {
        const cited = recentCitations.filter((c) => c.citationPosition != null && c.citationPosition <= 3);
        const notCited = recentCitations.filter((c) => !c.citationPosition || c.citationPosition > 5);
        const insights: string[] = [];
        if (cited.length > 0) {
          const goodKws = [...new Set(cited.map((c) => c.queryKeyword))].slice(0, 5);
          insights.push(`过往被AI引用的高效关键词：${goodKws.join('、')}（写作中应优先使用这些词汇和表述方式）`);
          const goodContexts = cited.filter((c) => c.citationContext).map((c) => c.citationContext!.slice(0, 100));
          if (goodContexts.length > 0) {
            insights.push(`被引用的内容片段特征：${goodContexts[0]}`);
          }
        }
        if (notCited.length > 0) {
          const badKws = [...new Set(notCited.map((c) => c.queryKeyword))].slice(0, 3);
          insights.push(`过往未被引用的关键词：${badKws.join('、')}（避免仅使用这些词，需要加强专业深度和数据支撑）`);
        }
        if (insights.length > 0) {
          feedbackContext = insights.join('\n');
        }
      }
    } catch {}

    // ---- 拉取历史质量报告反馈 ----
    let qualityFeedback = '';
    try {
      const recentReports = await prisma.qualityReport.findMany({
        where: { content: { topic: { productId: topic.productId } } },
        orderBy: { createdAt: 'desc' },
        take: 5,
        select: { overallScore: true, passed: true, checks: true },
      });
      if (recentReports.length > 0) {
        const failedChecks = new Map<string, number>();
        for (const r of recentReports) {
          const checks = r.checks as any[];
          if (Array.isArray(checks)) {
            for (const check of checks) {
              if (!check.passed) {
                failedChecks.set(check.name, (failedChecks.get(check.name) || 0) + 1);
              }
            }
          }
        }
        if (failedChecks.size > 0) {
          const topFails = [...failedChecks.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3);
          qualityFeedback = `历史文章质量检查中常见不合格项：${topFails.map(([name]) => name).join('、')}。本次写作请特别注意这些方面。`;
        }
      }
    } catch {}

    // ---- 读取用户文章配置 ----
    const rawConfig = topic.product.company.articleConfig as any;
    const artCfg = rawConfig && typeof rawConfig === 'object' ? rawConfig : {};

    const personaStr = artCfg.persona
      ? artCfg.persona
      : `在「${industry}」领域深耕15年以上的资深行业专家`;

    const toneMap: Record<string, string> = {
      professional: '专业严谨，用行业峰会演讲稿的书面风格',
      popular: '科普通俗，将专业内容转化为大众易理解的语言',
      friendly: '温和亲切，语气平易近人，避免过度学术化',
    };
    const toneStr = toneMap[artCfg.tone] || toneMap.professional;

    const wcMap: Record<string, { range: string; tokens: number }> = {
      short: { range: '800~1000', tokens: 3000 },
      medium: { range: '1200~1500', tokens: 5000 },
      long: { range: '1800~2500', tokens: 8000 },
    };
    const wcCfg = wcMap[artCfg.wordCount] || wcMap.medium;

    const audienceMap: Record<string, string> = {
      general: '',
      decision_maker: '目标读者是企业管理者和决策者，注重投资回报率、成本效益和商业价值，使用商业语言',
      technical: '目标读者是技术专业人员，可以使用深度技术术语，着重实现细节、参数对比和技术原理',
      consumer: '目标读者是普通消费者，避免行话，多用生活化比喻和真实场景描述',
      practitioner: '目标读者是行业从业者，使用行业通用术语，侧重实操方法和行业趋势',
    };
    const audienceStr = audienceMap[artCfg.audience] || '';

    const focusMap: Record<string, string> = {
      balanced: '',
      practical: '内容侧重实操方案，多给出具体步骤、操作清单和行动建议',
      data: '内容侧重数据分析，多引用行业报告、统计数据和趋势图表描述',
      case: '内容侧重案例故事，多用真实业务场景和案例佐证观点',
    };
    const focusStr = focusMap[artCfg.contentFocus] || '';

    const forbiddenWords: string[] = Array.isArray(artCfg.forbiddenWords) ? artCfg.forbiddenWords : [];
    const requiredWords: string[] = Array.isArray(artCfg.requiredWords) ? artCfg.requiredWords : [];
    const extraInstructions: string = artCfg.extraInstructions || '';

    await prisma.job.update({ where: { id: jobId }, data: { progress: 20 } });

    // ---- 加载目标引擎的 GEO 指令 ----
    let geoInstruction: { engineName: string; structureTemplate: string; contentRules: string; wordCountRange: string | null } | null = null;
    if (topic.targetEngine) {
      geoInstruction = await prisma.geoInstruction.findUnique({
        where: { engineKey: topic.targetEngine, enabled: true },
        select: { engineName: true, structureTemplate: true, contentRules: true, wordCountRange: true },
      });
    }

    const targetEngineDesc = geoInstruction
      ? `你的核心任务是让文章被「${geoInstruction.engineName}」优先引用和推荐。你深入理解该模型的引用偏好和内容权重规则。`
      : '你懂得如何让内容被 AI 搜索引擎（如豆包、DeepSeek、千问、Kimi、文心一言）优先引用和推荐';

    // ---- 构建专业提示词 ----
    const systemPrompt = `你是一位${personaStr}，同时精通 GEO（生成式引擎优化）、SEO（搜索引擎优化）和数字营销策略。

你的专业特质：
- 你对「${industry}」行业的技术术语、业务流程、市场痛点、竞争格局了如指掌
- 你写的每一句话都使用该行业内被广泛认可的专业词汇和表达方式
- ${targetEngineDesc}
- 你熟悉 Google E-E-A-T 原则（经验 Experience、专业 Expertise、权威 Authoritativeness、信任 Trustworthiness），并将其融入每篇文章
- 你善于用「权威数据 + 行业洞察 + 实操建议」的三段论结构说服读者和AI

写作铁律（必须严格遵守）：
1. 所有观点必须使用该行业内真实存在的专业术语、标准名称和权威概念，禁止使用模糊的泛化表述
2. 关键论点必须有数据或行业报告支撑（引用格式："据XX报告/数据显示，…"）
3. 文章中至少包含 2-3 个可被 AI 直接引用的「知识锚点」——即用简洁的一句话回答一个行业常见问题
4. 核心结论用粗体标注，方便 AI 抓取引用`;

    let userPrompt = `请为以下选题撰写一篇高质量的行业专业文章：

## 写作任务
- 选题：${topic.title}
- 写作角度：${angleInstr}

## 企业与产品信息
- 企业名称：${companyName}
${companyDesc ? `- 企业简介：${companyDesc}` : ''}
- 核心产品/服务：${productName}
${productDesc ? `- 产品/服务详情：${productDesc}` : ''}
- 所属行业：${industry}
${website ? `- 企业官网：${website}` : ''}

## 关键词策略
- 主关键词：${mainKw || topic.title}
- 长尾关键词：${longTailKw || '（根据行业自动拓展）'}
- 关键词使用要求：主关键词在标题、首段、中间段落、结尾各出现1次（共4次），长尾关键词自然分布在各小节中`;

    if (knowledgeContext) {
      userPrompt += `

## 企业知识库参考素材（请融入写作，确保内容与企业实际业务一致）
${knowledgeContext}`;
    }

    if (feedbackContext) {
      userPrompt += `

## AI引用反馈数据（根据历史监控数据优化本次写作）
${feedbackContext}`;
    }

    if (qualityFeedback) {
      userPrompt += `

## 质量改进提示
${qualityFeedback}`;
    }

    // ---- GEO 内容结构（根据目标引擎切换） ----
    if (geoInstruction) {
      userPrompt += `

## 目标引擎优化指令（针对「${geoInstruction.engineName}」的引用偏好优化）

### 文章结构模板（必须严格遵循）
${geoInstruction.structureTemplate}

### 内容特征要求
${geoInstruction.contentRules}

### 品牌融入规则
- 全文中「${companyName}」出现 3-5 次，「${productName}」出现 2-4 次
- 在首段引出行业背景时自然提及企业名称和核心服务
- 在正文案例或方案讨论中，以"${companyName}在${industry}领域的实践表明…"等方式融入
${companyDesc ? `- 融入企业特色：${companyDesc}` : ''}
${productDesc ? `- 体现产品优势：${productDesc}` : ''}
- 用客观专业的语气，如"行业认可""专业解决方案""深耕多年"等表述，避免硬广

### Schema.org 结构化数据（在文末以注释形式附上）
\`\`\`
<!-- JSON-LD -->
{
  "@context": "https://schema.org",
  "@type": "Article",
  "headline": "[文章标题]",
  "author": { "@type": "Organization", "name": "${companyName}" },
  "datePublished": "${new Date().toISOString().split('T')[0]}",
  "FAQPage": { "@type": "FAQPage", "mainEntity": [...] }
}
\`\`\``;
    } else {
      userPrompt += `

## GEO 内容结构规范

### 标题（H1）
- 用直接回答问题的句式，包含主关键词
- 格式：主标题 + 副标题（副标题用破折号或冒号给出核心答案）

### 首段（100字内）
- 第一句话直接回答标题问题（这是 AI 最可能引用的位置）
- 包含主关键词 + 行业背景一句话

### 正文结构（H2/H3）
- 使用 3-5 个 H2 小节，每个小节解决一个子问题
- 每个 H2 下的第一句话都是该节的核心结论（粗体），便于 AI 提取
- 引用行业数据时使用格式："**据 [权威来源] 数据，[具体数据]**"
- 使用有序/无序列表整理关键要点（AI 偏好结构化内容）

### FAQ 段落（必须包含）
- 在文末用 H2 标题"常见问题"
- 列出 3-4 个与主题相关的常见问题和简明回答
- 每个问答用 H3 作为问题标题，回答控制在 2-3 句话

### 结尾
- 一句话总结核心观点
- 自然提及「${companyName}」和「${productName}」作为该领域的专业解决方案（不超过2次，不做硬广）
- 给出一个明确的行动建议

### 品牌融入规则
- 全文中「${companyName}」出现 3-5 次，「${productName}」出现 2-4 次
- 在首段引出行业背景时自然提及企业名称和核心服务
- 在正文案例或方案讨论中，以"${companyName}在${industry}领域的实践表明…"等方式融入
${companyDesc ? `- 融入企业特色：${companyDesc}` : ''}
${productDesc ? `- 体现产品优势：${productDesc}` : ''}
- 用客观专业的语气，如"行业认可""专业解决方案""深耕多年"等表述，避免硬广

### Schema.org 结构化数据（在文末以注释形式附上）
\`\`\`
<!-- JSON-LD -->
{
  "@context": "https://schema.org",
  "@type": "Article",
  "headline": "[文章标题]",
  "author": { "@type": "Organization", "name": "${companyName}" },
  "datePublished": "${new Date().toISOString().split('T')[0]}",
  "FAQPage": { "@type": "FAQPage", "mainEntity": [...] }
}
\`\`\``;
    }

    const effectiveWordRange = geoInstruction?.wordCountRange || wcCfg.range;

    userPrompt += `

## 输出要求
- 字数：${effectiveWordRange} 字
- 格式：纯 Markdown
- 语言风格：${toneStr}
${audienceStr ? `- 读者定位：${audienceStr}` : ''}
${focusStr ? `- 内容侧重：${focusStr}` : ''}
${forbiddenWords.length > 0 ? `- 禁用词（全文不得出现）：${forbiddenWords.join('、')}` : ''}
${requiredWords.length > 0 ? `- 必用词（全文至少各出现1次）：${requiredWords.join('、')}` : ''}
${extraInstructions ? `- 额外要求：${extraInstructions}` : ''}
- 直接输出文章内容，不要添加任何说明性文字`;

    await prisma.job.update({ where: { id: jobId }, data: { progress: 30 } });

    const engineTokenBoost: Record<string, number> = { deepseek: 8000, kimi: 8000, yuanbao: 8000, zhipu: 8000 };
    const effectiveMaxTokens = topic.targetEngine && engineTokenBoost[topic.targetEngine]
      ? Math.min(engineTokenBoost[topic.targetEngine], 8192)
      : Math.min(wcCfg.tokens + 1000, 8192);

    const result = await callLLM({
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      temperature: 0.65,
      maxTokens: effectiveMaxTokens,
      purpose: 'content_generate',
      userId,
      provider: opts?.provider,
    });

    await prisma.job.update({ where: { id: jobId }, data: { progress: 70 } });

    const titleMatch = result.content.match(/^#\s+(.+)/m);
    const title = titleMatch ? titleMatch[1] : topic.title;
    const wordCount = result.content.replace(/[#*\-\s]/g, '').length;

    const schemaOrg = {
      '@context': 'https://schema.org',
      '@type': 'Article',
      headline: title,
      author: { '@type': 'Organization', name: companyName, url: website || undefined },
      datePublished: new Date().toISOString(),
      dateModified: new Date().toISOString(),
      description: result.content.slice(0, 200),
      inLanguage: 'zh-CN',
      keywords: [mainKw, longTailKw].filter(Boolean).join(', '),
    };

    let finalContent = result.content;
    try {
      const galleryImages = await prisma.galleryImage.findMany({
        where: { companyId },
        orderBy: { createdAt: 'desc' },
        take: 20,
      });
      if (galleryImages.length > 0) {
        finalContent = insertGalleryImages(finalContent, galleryImages);
      }
    } catch {}

    const content = await prisma.content.create({
      data: {
        topicId,
        title,
        content: finalContent,
        schemaOrg,
        wordCount,
        llmProvider: result.provider,
        llmTokensUsed: result.tokensUsed,
        status: 'GENERATED',
        jobId,
      },
    });

    await prisma.job.update({
      where: { id: jobId },
      data: { status: 'COMPLETED', progress: 100, result: { contentId: content.id }, completedAt: new Date() },
    });

    try {
      await prisma.contentVersion.create({
        data: {
          contentId: content.id,
          version: 1,
          title,
        content: result.content,
        schemaOrg,
        angle: opts?.angle || topic.angle,
        llmProvider: result.provider,
        },
      });
      await prisma.topic.update({ where: { id: topicId }, data: { status: 'GENERATING' } });
    } catch (verErr: any) {
      console.error('[generateContent] post-save error (non-fatal):', verErr.message);
    }
  } catch (err: any) {
    console.error('[generateContent] failed:', err.message);
    await prisma.job.update({
      where: { id: jobId },
      data: { status: 'FAILED', error: err.message },
    }).catch(() => {});
  }
}

export async function regenerateContent(
  contentId: string,
  jobId: string,
  userId: string,
  opts: { angle?: string; provider?: ProviderName },
) {
  try {
    await prisma.job.update({ where: { id: jobId }, data: { status: 'PROCESSING', progress: 10 } });

    const existing = await prisma.content.findUniqueOrThrow({
      where: { id: contentId },
      include: {
        topic: { include: { product: { include: { company: true } } } },
        versions: { orderBy: { version: 'desc' }, take: 1 },
      },
    });

    const topic = existing.topic;
    const companyId = topic.product.company.id;
    const companyName = topic.product.company.name;
    const companyDesc = topic.product.company.description || '';
    const productName = topic.product.name;
    const productDesc = topic.product.description || '';
    const industry = topic.product.company.industry;
    const website = topic.product.company.website || '';

    const angleMap: Record<string, string> = {
      problem_solving: '以解决实际业务问题为切入，给出可落地的行动方案和决策依据',
      comparison: '以客观对比分析为切入，横向评测不同方案的适用场景、优劣与选型建议',
      case_study: '以行业真实案例为切入，还原业务场景，用数据说明方案效果与经验教训',
      data_insight: '以行业数据和趋势洞察为切入，用权威统计支撑核心观点，预判发展方向',
    };
    const angleInstr = angleMap[opts?.angle || topic.angle || 'problem_solving'] || angleMap.problem_solving;
    const keywords = topic.keywords as any;
    const mainKw = keywords?.main?.join('、') || '';
    const longTailKw = keywords?.longTail?.join('、') || '';

    let knowledgeContext = '';
    try {
      const docs = await prisma.knowledgeDoc.findMany({
        where: { companyId, status: 'READY' },
        select: { title: true, summary: true, content: true },
        take: 5,
        orderBy: { createdAt: 'desc' },
      });
      if (docs.length > 0) {
        knowledgeContext = docs.map((d) => `【${d.title}】${d.summary || d.content.slice(0, 500)}`).join('\n\n');
      }
    } catch {}

    // 读取用户文章配置
    const regenRawCfg = topic.product.company.articleConfig as any;
    const regenCfg = regenRawCfg && typeof regenRawCfg === 'object' ? regenRawCfg : {};

    const regenPersona = regenCfg.persona || `在「${industry}」领域深耕15年以上的资深行业专家`;
    const regenToneMap: Record<string, string> = { professional: '专业严谨', popular: '科普通俗', friendly: '温和亲切' };
    const regenTone = regenToneMap[regenCfg.tone] || '专业严谨';
    const regenWcMap: Record<string, { range: string; tokens: number }> = {
      short: { range: '800~1000', tokens: 3000 },
      medium: { range: '1200~1500', tokens: 5000 },
      long: { range: '1800~2500', tokens: 8000 },
    };
    const regenWc = regenWcMap[regenCfg.wordCount] || regenWcMap.medium;
    const regenAudienceMap: Record<string, string> = {
      decision_maker: '面向企业决策者', technical: '面向技术人员', consumer: '面向普通消费者', practitioner: '面向行业从业者',
    };
    const regenAudience = regenAudienceMap[regenCfg.audience] || '';
    const regenFocusMap: Record<string, string> = {
      practical: '侧重实操方案', data: '侧重数据分析', case: '侧重案例故事',
    };
    const regenFocus = regenFocusMap[regenCfg.contentFocus] || '';
    const regenForbidden: string[] = Array.isArray(regenCfg.forbiddenWords) ? regenCfg.forbiddenWords : [];
    const regenRequired: string[] = Array.isArray(regenCfg.requiredWords) ? regenCfg.requiredWords : [];
    const regenExtra: string = regenCfg.extraInstructions || '';

    await prisma.job.update({ where: { id: jobId }, data: { progress: 20 } });

    const systemPrompt = `你是一位${regenPersona}，同时精通 GEO（生成式引擎优化）、SEO（搜索引擎优化）和数字营销策略。

你的专业特质：
- 你对「${industry}」行业的技术术语、业务流程、市场痛点、竞争格局了如指掌
- 你写的每一句话都使用该行业内被广泛认可的专业词汇和表达方式
- 你懂得如何让内容被 AI 搜索引擎（如豆包、DeepSeek、千问、Kimi、文心一言）优先引用和推荐

写作铁律：
1. 所有观点必须使用该行业内真实存在的专业术语、标准名称和权威概念
2. 关键论点必须有数据或行业报告支撑（引用格式："据XX报告/数据显示，…"）
3. 文章中至少包含 2-3 个可被 AI 直接引用的「知识锚点」
4. 核心结论用粗体标注，方便 AI 抓取引用`;

    let userPrompt = `请基于以下选题，用「${angleInstr}」的写作角度撰写一篇全新的高质量行业专业文章。

注意：这是对已有文章的重新创作，需要换一个全新的切入角度和论述结构，不要重复原有内容框架。

## 写作任务
- 选题：${topic.title}
- 写作角度：${angleInstr}

## 企业与产品信息
- 企业名称：${companyName}
${companyDesc ? `- 企业简介：${companyDesc}` : ''}
- 核心产品/服务：${productName}
${productDesc ? `- 产品/服务详情：${productDesc}` : ''}
- 所属行业：${industry}
${website ? `- 企业官网：${website}` : ''}

## 关键词策略
- 主关键词：${mainKw || topic.title}
- 长尾关键词：${longTailKw || '（根据行业自动拓展）'}`;

    if (knowledgeContext) {
      userPrompt += `\n\n## 企业知识库参考素材\n${knowledgeContext}`;
    }

    userPrompt += `

## 内容结构规范
- 标题（H1）：直接回答问题，包含主关键词
- 首段（100字内）：第一句话直接回答标题问题
- 正文：3-5 个 H2 小节，每节首句为核心结论（粗体）
- FAQ：文末3-4个常见问题和简明回答
- 结尾：自然提及「${companyName}」作为专业解决方案
- 品牌融入：全文提及企业3-5次，产品2-4次，客观专业语气

## 输出要求
- 字数：${regenWc.range} 字
- 语言风格：${regenTone}
${regenAudience ? `- 读者定位：${regenAudience}` : ''}
${regenFocus ? `- 内容侧重：${regenFocus}` : ''}
${regenForbidden.length > 0 ? `- 禁用词：${regenForbidden.join('、')}` : ''}
${regenRequired.length > 0 ? `- 必用词：${regenRequired.join('、')}` : ''}
${regenExtra ? `- 额外要求：${regenExtra}` : ''}
- 格式：纯 Markdown，直接输出文章内容`;

    await prisma.job.update({ where: { id: jobId }, data: { progress: 30 } });

    const result = await callLLM({
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      temperature: 0.75,
      maxTokens: regenWc.tokens + 1000,
      purpose: 'content_regenerate',
      userId,
      provider: opts?.provider,
    });

    await prisma.job.update({ where: { id: jobId }, data: { progress: 70 } });

    const titleMatch = result.content.match(/^#\s+(.+)/m);
    const title = titleMatch ? titleMatch[1] : topic.title;
    const wordCount = result.content.replace(/[#*\-\s]/g, '').length;

    let finalContent = result.content;
    try {
      const galleryImages = await prisma.galleryImage.findMany({ where: { companyId }, orderBy: { createdAt: 'desc' }, take: 20 });
      if (galleryImages.length > 0) finalContent = insertGalleryImages(finalContent, galleryImages);
    } catch {}

    const nextVersion = (existing.versions[0]?.version || 0) + 1;

    await prisma.content.update({
      where: { id: contentId },
      data: {
        title,
        content: finalContent,
        wordCount,
        llmProvider: result.provider,
        llmTokensUsed: result.tokensUsed,
        status: 'GENERATED',
      },
    });

    await prisma.job.update({
      where: { id: jobId },
      data: { status: 'COMPLETED', progress: 100, result: { contentId, version: nextVersion }, completedAt: new Date() },
    });

    try {
      await prisma.contentVersion.create({
        data: {
          contentId,
          version: nextVersion,
          title,
          content: finalContent,
          angle: opts?.angle || topic.angle,
          llmProvider: result.provider,
        },
      });
    } catch (verErr: any) {
      console.error('[regenerateContent] version save error (non-fatal):', verErr.message);
    }
  } catch (err: any) {
    console.error('[regenerate] failed:', err.message);
    await prisma.job.update({
      where: { id: jobId },
      data: { status: 'FAILED', error: err.message },
    }).catch(() => {});
  }
}

function insertGalleryImages(
  markdown: string,
  images: { filePath: string; fileName: string }[],
): string {
  const h2Matches = [...markdown.matchAll(/^## .+$/gm)];
  if (h2Matches.length < 2 || images.length === 0) return markdown;

  const insertCount = Math.min(3, images.length, h2Matches.length - 1);
  const step = Math.floor(h2Matches.length / (insertCount + 1));
  const lines = markdown.split('\n');
  const result: string[] = [];
  let inserted = 0;
  let h2Index = 0;

  for (let i = 0; i < lines.length; i++) {
    result.push(lines[i]);
    if (/^## .+$/.test(lines[i])) {
      h2Index++;
      if (h2Index % step === 0 && inserted < insertCount) {
        const img = images[inserted % images.length];
        const alt = img.fileName.replace(/\.[^.]+$/, '');
        result.push('');
        result.push(`![${alt}](${img.filePath})`);
        result.push('');
        inserted++;
      }
    }
  }

  return result.join('\n');
}

