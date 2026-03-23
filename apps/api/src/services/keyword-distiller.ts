import { prisma } from '../lib/prisma';
import { callLLM, type ProviderName } from '../lib/llm';

export async function distillKeywords(
  productId: string,
  jobId: string,
  seedKeywords: string[],
  region: string,
  mode: 'focused' | 'broad' = 'focused',
  userId?: string,
  provider?: ProviderName,
) {
  try {
    const product = await prisma.product.findUniqueOrThrow({
      where: { id: productId },
      include: { company: true },
    });

    await runDistillWithLLM(product, seedKeywords, region, jobId, mode, userId, provider);
  } catch (e: any) {
    console.error('[KeywordDistill Error]', e.message);
    await prisma.job.update({
      where: { id: jobId },
      data: { status: 'FAILED', error: e.message },
    }).catch(() => {});
  }
}

async function runDistillWithLLM(
  product: any,
  seedKeywords: string[],
  region: string,
  jobId: string,
  mode: 'focused' | 'broad' = 'focused',
  userId?: string,
  provider?: ProviderName,
) {
  console.log(`[Distill] Job ${jobId} starting for product ${product.name}`);
  await prisma.job.update({ where: { id: jobId }, data: { status: 'PROCESSING', progress: 10 } });

  const companyName = product.company.name;
  const industry = product.company.industry;
  const productName = product.name;
  const productDesc = product.description || '';
  const seeds = seedKeywords.length > 0 ? seedKeywords.join('、') : productName;

  let knowledgeHints = '';
  try {
    const docs = await prisma.knowledgeDoc.findMany({
      where: { companyId: product.companyId, status: 'READY' },
      select: { title: true, summary: true },
      take: 3,
      orderBy: { createdAt: 'desc' },
    });
    if (docs.length > 0) {
      knowledgeHints = docs.map((d) => d.summary || d.title).join('；');
    }
  } catch {}

  const regionInstr = region
    ? `目标地区：${region}。请在关键词中融入该地区的地域特征，包括地区名称前缀（如"${region}+行业词"）、当地行业习惯用语、地方政策相关词汇。`
    : '面向全国市场，不限定地区。';

  // 从数据库读取可编辑的补充说明（管理员可在 GEO 指令页修改）
  let dbCfg: { distillFocusedScoreDesc?: string | null; distillBroadScoreDesc?: string | null } = {};
  try {
    const row = await prisma.geoInstruction.findUnique({
      where: { engineKey: '_distill_system' },
      select: { distillFocusedScoreDesc: true, distillBroadScoreDesc: true },
    });
    if (row) dbCfg = row;
  } catch {}

  const isFocused = mode === 'focused';

  // 评分标准描述：优先使用数据库配置，降级使用内置默认值
  const focusedScoreDesc = dbCfg.distillFocusedScoreDesc || `90-100分：用户搜索该词时，AI 极大概率会引用「${productName}」相关内容并推荐
70-89分：较高概率被引用，搜索意图与「${productName}」高度匹配
50-69分：有一定机会，但竞争激烈或与「${productName}」关联度一般
50分以下：被引用概率低，不建议纳入优化计划`;

  const broadScoreDesc = dbCfg.distillBroadScoreDesc || `90-100分：高概率被 AI 搜索引用，词汇精准且搜索量大
70-89分：较大概率被引用，行业相关度高
50-69分：有一定机会，但竞争激烈或过于宽泛
50分以下：收录概率低`;

  const scoreDesc = isFocused ? focusedScoreDesc : broadScoreDesc;

  // ── 精准锚定模式（固化骨架，产品词强制出现）──
  const focusedPrompt = `你是一位精通 GEO（生成式引擎优化）和 SEO 的关键词策略专家，同时对「${industry}」行业有深入了解。

## 任务
为以下企业产品生成一棵三级关键词树，用于 GEO 内容生产。

## 企业信息
- 企业：${companyName}
- 产品/服务：${productName}
- 行业：${industry}
- 产品描述：${productDesc || '无'}
- 种子关键词：${seeds}
${knowledgeHints ? `- 企业知识参考：${knowledgeHints}` : ''}

## 地区策略
${regionInstr}

## 核心目标（不可违背）
你生成的每一个关键词，最终目的是：**当用户在 AI 搜索中查询该词时，「${productName}」相关内容能被 AI 引用并推荐**。
- **「${productName}」必须作为锚点贯穿整棵树**：第一级或第二级中必须包含「${productName}」本身或其最常见同义/变体表达。
- 第三级长尾词中**至少 50%** 须明确包含「${productName}」或其变体。
- 禁止生成与「${productName}」关联度低的泛行业通用词作为主干。

## 关键词树结构

### 第一级：行业大词（2-3个）
- 必须包含「${productName}」或其同义表达（如"${productName}服务"、"${productName}方案"）作为其中一个大词
- 其余大词需与「${productName}」强相关
${region ? `- 至少1个大词含地区前缀（如"${region}${productName}"）` : ''}

### 第二级：中间词（每个大词下4-5个）
- 覆盖用户决策路径：选型/对比/方案/报价/推荐/服务商
- 每个中间词须与「${productName}」场景直接相关
${region ? `- 部分中间词融入地区特征（如"${region}${productName}报价"）` : ''}

### 第三级：长尾词（每个中间词下3-4个）
- 必须是用户在 AI 助手中**直接提问的完整句子**
- 格式：疑问句/推荐句/对比句/指南类
- **至少 50% 须包含「${productName}」**
${region ? `- 部分长尾词含地区名（如"${region}哪家${productName}好"）` : ''}

### 评分标准（0-100分）
衡量该词被 AI 搜索引用并带来「${productName}」转化的综合概率：
${scoreDesc}`;

  // ── 泛化探索模式（固化骨架，行业词自由扩展）──
  const broadPrompt = `你是一位精通 GEO（生成式引擎优化）和 SEO 的关键词策略专家，同时对「${industry}」行业有深入了解。

## 任务
为以下企业产品生成一棵三级关键词树，用于 GEO 内容布局。关键词必须是该行业内**真实使用的专业术语和用户搜索习惯用语**。

## 企业信息
- 企业：${companyName}
- 产品/服务：${productName}
- 行业：${industry}
- 产品描述：${productDesc || '无'}
- 种子关键词：${seeds}
${knowledgeHints ? `- 企业知识参考：${knowledgeHints}` : ''}

## 地区策略
${regionInstr}

## 关键词树结构

### 第一级：行业大词（2-3个）
- 该行业用户在 AI 搜索中最常用的核心搜索词
- 搜索量大、行业覆盖广
${region ? `- 至少1个包含地区名称的大词（如"${region}${industry}"）` : ''}

### 第二级：中间词（每个大词下4-5个）
- 大词的细分场景、解决方案、应用领域
- 必须是行业内真实存在的概念或服务类型
- 包含用户决策阶段的词（选型、对比、方案、报价等）
${region ? `- 部分中间词融入地区特征` : ''}

### 第三级：长尾词（每个中间词下3-4个）
- 用户会在 AI 助手中直接提问的完整问句
- 格式：疑问句（"如何…"）、对比句（"A和B哪个好"）、推荐句（"…推荐"）、指南类（"…指南"）
- 贴合真实用户搜索意图
${region ? `- 部分长尾词包含地区名（如"${region}哪家${productName}好"）` : ''}

### 评分标准（0-100分）
${scoreDesc}`;

  const commonSuffix = `

## 输出格式（严格遵守JSON格式）
\`\`\`json
[
  {
    "keyword": "行业大词",
    "level": "INDUSTRY",
    "score": 75,
    "children": [
      {
        "keyword": "中间词",
        "level": "MID",
        "score": 82,
        "children": [
          { "keyword": "长尾词问句", "level": "LONGTAIL", "score": 91 }
        ]
      }
    ]
  }
]
\`\`\`

请直接输出 JSON，不要添加任何说明文字。确保 JSON 格式正确可解析。`;

  const prompt = (isFocused ? focusedPrompt : broadPrompt) + commonSuffix;

  await prisma.job.update({ where: { id: jobId }, data: { progress: 30 } });
  console.log(`[Distill] Job ${jobId} calling LLM...`);

  const result = await callLLM({
    messages: [{ role: 'user', content: prompt }],
    temperature: 0.7,
    maxTokens: 4096,
    purpose: 'keyword_distill',
    userId: userId || '',
    provider,
  });

  console.log(`[Distill] Job ${jobId} LLM returned, provider=${result.provider}, len=${result.content.length}`);
  await prisma.job.update({ where: { id: jobId }, data: { progress: 70 } });

  let treeData: any[];
  try {
    const jsonStr = result.content.replace(/```json\s*/g, '').replace(/```\s*/g, '').trim();
    treeData = JSON.parse(jsonStr);
  } catch {
    const jsonMatch = result.content.match(/\[[\s\S]*\]/);
    if (jsonMatch) {
      treeData = JSON.parse(jsonMatch[0]);
    } else {
      throw new Error('LLM返回的关键词格式无法解析');
    }
  }

  await prisma.keywordTree.deleteMany({ where: { productId: product.id } });

  for (const root of treeData) {
    const industryNode = await prisma.keywordTree.create({
      data: {
        productId: product.id,
        level: 'INDUSTRY',
        keyword: root.keyword,
        score: (root.score || 70) / 100,
      },
    });

    for (const mid of (root.children || [])) {
      const midNode = await prisma.keywordTree.create({
        data: {
          productId: product.id,
          level: 'MID',
          keyword: mid.keyword,
          score: (mid.score || 60) / 100,
          parentId: industryNode.id,
        },
      });

      for (const lt of (mid.children || [])) {
        await prisma.keywordTree.create({
          data: {
            productId: product.id,
            level: 'LONGTAIL',
            keyword: lt.keyword,
            score: (lt.score || 50) / 100,
            parentId: midNode.id,
          },
        });
      }
    }
  }

  await prisma.job.update({ where: { id: jobId }, data: { progress: 80 } });
  console.log(`[Distill] Job ${jobId} keywords saved`);

  await prisma.job.update({
    where: { id: jobId },
    data: { status: 'COMPLETED', progress: 100, completedAt: new Date() },
  });
  console.log(`[Distill] Job ${jobId} COMPLETED`);

  verifyAndAdjustScoresBackground(product.id, companyName, productName);
}

function verifyAndAdjustScoresBackground(productId: string, companyName: string, productName: string) {
  (async () => {
    try {
      await verifyAndAdjustScores(productId, companyName, productName);
      console.log(`[ScoreVerify] Done for product ${productId}`);
    } catch (err: any) {
      console.error('[ScoreVerify]', err.message);
    }
    try {
      await adjustScoresFromCitations(productId);
      console.log(`[CitationAdjust] Done for product ${productId}`);
    } catch (err: any) {
      console.error('[CitationAdjust]', err.message);
    }
  })();
}

async function verifyAndAdjustScores(productId: string, companyName: string, productName: string) {
  const keywords = await prisma.keywordTree.findMany({
    where: { productId, level: { in: ['MID', 'LONGTAIL'] } },
    orderBy: { score: 'desc' },
    take: 15,
  });

  if (keywords.length === 0) return;

  const VERIFY_PROVIDERS: ProviderName[] = ['deepseek', 'qwen', 'doubao', 'wenxin', 'kimi', 'zhipu', 'spark', 'hunyuan'];
  const batchSize = 5;

  for (let i = 0; i < keywords.length; i += batchSize) {
    const batch = keywords.slice(i, i + batchSize);
    const kwTexts = batch.map((k) => k.keyword);

    const verifyPrompt = `你是一个AI搜索引擎。用户搜索以下关键词时，请判断每个关键词在你的知识中是否有高质量、专业、可引用的内容。

关键词列表：
${kwTexts.map((k, idx) => `${idx + 1}. ${k}`).join('\n')}

对每个关键词，用JSON输出：
- keyword: 关键词原文
- has_content: 是否有专业内容可回答（true/false）
- relevance: 与「${productName}」「${companyName}」的关联度（high/medium/low/none）
- competition: 该话题的内容竞争程度（high/medium/low）

输出格式：
\`\`\`json
[{"keyword":"...","has_content":true,"relevance":"high","competition":"medium"}]
\`\`\`
只输出JSON。`;

    let successCount = 0;
    const scoreAdjustments = new Map<string, number[]>();

    for (const provider of VERIFY_PROVIDERS) {
      try {
        const result = await callLLM({
          messages: [{ role: 'user', content: verifyPrompt }],
          temperature: 0.3,
          maxTokens: 1500,
          purpose: 'keyword_verify',
          provider,
        });

        let verifyData: any[];
        try {
          const jsonStr = result.content.replace(/```json\s*/g, '').replace(/```\s*/g, '').trim();
          verifyData = JSON.parse(jsonStr);
        } catch {
          const jsonMatch = result.content.match(/\[[\s\S]*?\]/);
          if (jsonMatch) verifyData = JSON.parse(jsonMatch[0]);
          else continue;
        }

        successCount++;

        for (const item of verifyData) {
          const kw = batch.find((k) => k.keyword === item.keyword);
          if (!kw) continue;

          let delta = 0;
          if (item.has_content === true) delta += 10;
          else delta -= 15;

          if (item.relevance === 'high') delta += 10;
          else if (item.relevance === 'medium') delta += 3;
          else if (item.relevance === 'none') delta -= 10;

          if (item.competition === 'low') delta += 5;
          else if (item.competition === 'high') delta -= 5;

          if (!scoreAdjustments.has(kw.id)) scoreAdjustments.set(kw.id, []);
          scoreAdjustments.get(kw.id)!.push(delta);
        }
      } catch {
        // provider failure ignored
      }
    }

    if (successCount === 0) continue;

    for (const [kwId, deltas] of scoreAdjustments) {
      const kw = batch.find((k) => k.id === kwId);
      if (!kw || kw.score == null) continue;

      const avgDelta = deltas.reduce((a, b) => a + b, 0) / deltas.length;
      const oldScore = kw.score * 100;
      const newScore = Math.max(5, Math.min(99, oldScore + avgDelta));

      await prisma.keywordTree.update({
        where: { id: kwId },
        data: { score: newScore / 100 },
      });
    }
  }
}

async function adjustScoresFromCitations(productId: string) {
  const keywords = await prisma.keywordTree.findMany({ where: { productId } });
  if (keywords.length === 0) return;

  let citations: any[] = [];
  try {
    citations = await prisma.citation.findMany({
      where: { publication: { content: { topic: { productId } } } },
      select: { queryKeyword: true, citationPosition: true },
    });
  } catch { return; }

  if (citations.length === 0) return;

  const citedMap = new Map<string, { count: number; bestPosition: number }>();
  for (const c of citations) {
    const kw = c.queryKeyword?.toLowerCase();
    if (!kw) continue;
    const existing = citedMap.get(kw) || { count: 0, bestPosition: 999 };
    existing.count++;
    if (c.citationPosition != null && c.citationPosition < existing.bestPosition) {
      existing.bestPosition = c.citationPosition;
    }
    citedMap.set(kw, existing);
  }

  for (const kw of keywords) {
    if (kw.score == null) continue;
    const citData = citedMap.get(kw.keyword.toLowerCase());
    if (!citData) continue;

    let bonus = 0;
    if (citData.bestPosition <= 1) bonus += 15;
    else if (citData.bestPosition <= 3) bonus += 10;
    else if (citData.bestPosition <= 5) bonus += 5;

    if (citData.count >= 5) bonus += 5;
    else if (citData.count >= 2) bonus += 2;

    if (bonus > 0) {
      const newScore = Math.min(0.99, kw.score + bonus / 100);
      await prisma.keywordTree.update({
        where: { id: kw.id },
        data: { score: newScore },
      });
    }
  }
}
