import { prisma } from '../lib/prisma';
import { callLLM } from '../lib/llm';

const AI_MODELS_TO_CHECK = ['deepseek', 'qwen', 'doubao', 'wenxin', 'kimi', 'zhipu', 'spark', 'hunyuan'] as const;

interface CitationResult {
  cited: boolean;
  position?: number;
  context?: string;
  similarity?: number;
}

async function checkSingleCitation(
  keyword: string,
  contentTitle: string,
  contentSnippet: string,
  provider: typeof AI_MODELS_TO_CHECK[number],
  userId?: string,
): Promise<CitationResult> {
  try {
    const result = await callLLM({
      messages: [{ role: 'user', content: keyword }],
      purpose: 'citation_monitor',
      userId,
      provider,
      temperature: 0.3,
      maxTokens: 2000,
    });

    const response = result.content.toLowerCase();
    const titleWords = contentTitle.toLowerCase().split(/\s+/).filter((w) => w.length > 1);
    const snippetWords = contentSnippet.toLowerCase().split(/\s+/).filter((w) => w.length > 2);

    let matchCount = 0;
    for (const word of titleWords) {
      if (response.includes(word)) matchCount++;
    }
    const titleMatch = titleWords.length > 0 ? matchCount / titleWords.length : 0;

    let snippetMatch = 0;
    for (const word of snippetWords.slice(0, 20)) {
      if (response.includes(word)) snippetMatch++;
    }
    const snippetRatio = snippetWords.length > 0 ? snippetMatch / Math.min(snippetWords.length, 20) : 0;

    const similarity = titleMatch * 0.6 + snippetRatio * 0.4;
    const cited = similarity >= 0.3;

    let position: number | undefined;
    let context: string | undefined;

    if (cited) {
      const bestWord = titleWords.find((w) => response.includes(w));
      if (bestWord) {
        const idx = response.indexOf(bestWord);
        const start = Math.max(0, idx - 80);
        const end = Math.min(response.length, idx + 120);
        context = result.content.substring(start, end);
        position = Math.floor((idx / response.length) * 100);
      }
    }

    return { cited, position, context, similarity: Math.round(similarity * 100) / 100 };
  } catch (err: any) {
    console.warn(`[CitationMonitor] ${provider} check failed for "${keyword}": ${err.message}`);
    return { cited: false };
  }
}

export async function runCitationCheck(
  companyId: string,
  userId: string,
  options?: { publicationIds?: string[]; keywords?: string[]; models?: string[] },
) {
  const modelsToCheck = options?.models?.length
    ? AI_MODELS_TO_CHECK.filter((m) => options.models!.includes(m))
    : AI_MODELS_TO_CHECK;
  const publications = await prisma.publication.findMany({
    where: {
      status: 'SUCCESS',
      content: { topic: { product: { companyId } } },
      ...(options?.publicationIds?.length ? { id: { in: options.publicationIds } } : {}),
    },
    include: {
      content: {
        select: {
          id: true,
          title: true,
          content: true,
          topic: { select: { title: true, keywords: true } },
        },
      },
    },
    take: 50,
    orderBy: { publishedAt: 'desc' },
  });

  if (publications.length === 0) {
    return { checked: 0, found: 0, results: [] };
  }

  const results: Array<{
    publicationId: string;
    contentTitle: string;
    keyword: string;
    model: string;
    cited: boolean;
    position?: number;
    context?: string;
    similarity?: number;
  }> = [];

  let found = 0;

  for (const pub of publications) {
    const topicKeywords = pub.content.topic.keywords as string[] | string;
    const mainKeyword = Array.isArray(topicKeywords) ? topicKeywords[0] || pub.content.topic.title : pub.content.topic.title;
    const title = pub.content.title;
    const snippet = (pub.content.content || '').substring(0, 300);
    const searchKeywords = options?.keywords?.length ? options.keywords : [mainKeyword];

    for (const kw of searchKeywords) {
      for (const model of modelsToCheck) {
        const result = await checkSingleCitation(kw, title, snippet, model, userId);

        results.push({
          publicationId: pub.id,
          contentTitle: title,
          keyword: kw,
          model,
          ...result,
        });

        if (result.cited) {
          found++;
          await prisma.citation.create({
            data: {
              publicationId: pub.id,
              aiModel: model,
              queryKeyword: kw,
              citationPosition: result.position,
              citationContext: result.context,
              similarity: result.similarity,
            },
          });
        }

        await new Promise((r) => setTimeout(r, 1000));
      }
    }
  }

  return {
    checked: publications.length * AI_MODELS_TO_CHECK.length,
    found,
    results,
  };
}

// ==================== 高级引用分析 ====================

interface PositionScore {
  publicationId: string;
  contentTitle: string;
  scores: Array<{
    model: string;
    position: number | null;
    positionScore: number;
    similarity: number | null;
  }>;
  avgScore: number;
  grade: 'A' | 'B' | 'C' | 'D' | 'F';
}

function calcPositionScore(position: number | null, similarity: number | null): number {
  if (position === null || similarity === null) return 0;
  const posWeight = position <= 20 ? 100 : position <= 40 ? 80 : position <= 60 ? 60 : position <= 80 ? 40 : 20;
  return Math.round(posWeight * 0.5 + (similarity * 100) * 0.5);
}

function gradeFromScore(score: number): 'A' | 'B' | 'C' | 'D' | 'F' {
  if (score >= 80) return 'A';
  if (score >= 60) return 'B';
  if (score >= 40) return 'C';
  if (score >= 20) return 'D';
  return 'F';
}

export async function runAdvancedAnalysis(companyId: string) {
  const citations = await prisma.citation.findMany({
    where: {
      publication: {
        content: { topic: { product: { companyId } } },
      },
    },
    include: {
      publication: {
        select: {
          id: true,
          content: {
            select: {
              title: true,
              topic: { select: { title: true, keywords: true } },
            },
          },
        },
      },
    },
    orderBy: { detectedAt: 'desc' },
  });

  if (citations.length === 0) {
    return { positionScores: [], competitorAnalysis: [], suggestions: [] };
  }

  // 1. 位置评分
  const byPub: Record<string, PositionScore> = {};
  for (const cit of citations) {
    const pid = cit.publicationId;
    if (!byPub[pid]) {
      byPub[pid] = {
        publicationId: pid,
        contentTitle: cit.publication.content.title,
        scores: [],
        avgScore: 0,
        grade: 'F',
      };
    }
    const ps = calcPositionScore(cit.citationPosition, cit.similarity);
    byPub[pid].scores.push({
      model: cit.aiModel,
      position: cit.citationPosition,
      positionScore: ps,
      similarity: cit.similarity,
    });
  }
  const positionScores = Object.values(byPub).map((p) => {
    const avg = p.scores.length > 0 ? Math.round(p.scores.reduce((s, x) => s + x.positionScore, 0) / p.scores.length) : 0;
    return { ...p, avgScore: avg, grade: gradeFromScore(avg) };
  }).sort((a, b) => b.avgScore - a.avgScore);

  // 2. 竞品对比：统计每个关键词在各模型中的引用情况
  const keywordModelMap: Record<string, Record<string, { cited: number; total: number }>> = {};
  for (const cit of citations) {
    const kw = cit.queryKeyword;
    if (!keywordModelMap[kw]) keywordModelMap[kw] = {};
    if (!keywordModelMap[kw][cit.aiModel]) keywordModelMap[kw][cit.aiModel] = { cited: 0, total: 0 };
    keywordModelMap[kw][cit.aiModel].cited++;
    keywordModelMap[kw][cit.aiModel].total++;
  }
  const competitorAnalysis = Object.entries(keywordModelMap).map(([keyword, models]) => ({
    keyword,
    models: Object.entries(models).map(([model, data]) => ({
      model,
      cited: data.cited,
      coverage: Math.round((data.cited / Math.max(data.total, 1)) * 100),
    })),
    totalCitations: Object.values(models).reduce((s, m) => s + m.cited, 0),
  })).sort((a, b) => b.totalCitations - a.totalCitations);

  // 3. 优化建议
  const suggestions: Array<{ type: string; priority: 'high' | 'medium' | 'low'; message: string }> = [];

  const allModels = new Set(citations.map((c) => c.aiModel));
  const modelCitCount: Record<string, number> = {};
  for (const cit of citations) {
    modelCitCount[cit.aiModel] = (modelCitCount[cit.aiModel] || 0) + 1;
  }

  for (const model of AI_MODELS_TO_CHECK) {
    if (!allModels.has(model)) {
      const labelMap: Record<string, string> = {
        deepseek: 'DeepSeek', qwen: '通义千问', doubao: '豆包',
        wenxin: '文心一言', kimi: 'Kimi', zhipu: '智谱清言', spark: '讯飞星火', hunyuan: '腾讯混元',
      };
      const label = labelMap[model] || model;
      suggestions.push({
        type: 'model_gap',
        priority: 'high',
        message: `${label} 尚未引用您的任何内容，建议针对该模型的回答风格优化内容结构`,
      });
    }
  }

  const lowScoreArticles = positionScores.filter((p) => p.grade === 'D' || p.grade === 'F');
  if (lowScoreArticles.length > 0) {
    suggestions.push({
      type: 'low_score',
      priority: 'high',
      message: `${lowScoreArticles.length} 篇文章引用评分较低（D/F级），建议加强标题关键词密度和内容权威性`,
    });
  }

  const highScoreArticles = positionScores.filter((p) => p.grade === 'A');
  if (highScoreArticles.length > 0 && positionScores.length > highScoreArticles.length) {
    suggestions.push({
      type: 'replicate_success',
      priority: 'medium',
      message: `${highScoreArticles.length} 篇文章达到 A 级引用，可参考其写作模式复制到其他内容`,
    });
  }

  const avgSim = citations.filter((c) => c.similarity !== null).reduce((s, c) => s + (c.similarity || 0), 0) / Math.max(citations.filter((c) => c.similarity !== null).length, 1);
  if (avgSim < 0.4) {
    suggestions.push({
      type: 'improve_relevance',
      priority: 'medium',
      message: '整体内容匹配度偏低，建议在文章首段直接回答核心问题，增加结构化数据（列表、表格）',
    });
  }

  if (competitorAnalysis.length > 0) {
    const singleModelKws = competitorAnalysis.filter((kw) => kw.models.length === 1);
    if (singleModelKws.length > 0) {
      suggestions.push({
        type: 'expand_coverage',
        priority: 'low',
        message: `${singleModelKws.length} 个关键词仅被单一模型引用，建议适配更多模型的内容偏好`,
      });
    }
  }

  return { positionScores, competitorAnalysis, suggestions };
}
