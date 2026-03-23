import { prisma } from '../lib/prisma';
import { callLLM } from '../lib/llm';

const AI_MODELS_TO_CHECK = ['deepseek', 'qwen', 'doubao', 'wenxin', 'kimi', 'zhipu', 'spark', 'hunyuan'] as const;

// 中文字符级 bigram 相似度阈值（弱命中）
// 字符级 bigram 比词频重叠更适合中文，0.15 约为"有明显主题相关"的水平
const WEAK_SIMILARITY_THRESHOLD = 0.15;
// cited 判定线（相似度 ≥ 此值但未达弱命中，也记入 Citation，无分级标签）
const CITED_MIN_THRESHOLD = 0.08;

// 每篇文章最多取几个关键词进行检测（用户未指定时）
const MAX_AUTO_KEYWORDS = 3;

export type CitationStrength = 'strong' | 'medium' | 'weak';

interface CitationResult {
  cited: boolean;
  position?: number;
  context?: string;
  similarity?: number;
  strength?: CitationStrength;
  matchedUrl?: string;
  matchedPhrase?: string;
}

/**
 * 中文字符级 bigram 相似度
 * 将文本拆成所有长度为 2 的字符对，计算两个文本的 bigram 重叠率（Dice 系数）。
 * 相比空格分词，对中文文本有实际意义。
 */
function chineseBigramSimilarity(a: string, b: string): number {
  if (!a || !b) return 0;

  const getBigrams = (s: string): Set<string> => {
    const set = new Set<string>();
    // 只取汉字、字母、数字，过滤标点空格
    const clean = s.replace(/[^\u4e00-\u9fa5a-zA-Z0-9]/g, '');
    for (let i = 0; i < clean.length - 1; i++) {
      set.add(clean.slice(i, i + 2));
    }
    return set;
  };

  const bigramsA = getBigrams(a);
  const bigramsB = getBigrams(b);

  if (bigramsA.size === 0 || bigramsB.size === 0) return 0;

  let intersection = 0;
  for (const bg of bigramsA) {
    if (bigramsB.has(bg)) intersection++;
  }

  // Dice 系数：2 * |A∩B| / (|A| + |B|)
  return (2 * intersection) / (bigramsA.size + bigramsB.size);
}

/**
 * 从文本中提取有辨识度的短语（连续汉字，长度 4~12）
 * 用于品牌短语和上下文定位
 */
function extractChinesePhrases(text: string, minLen = 4, maxLen = 12): string[] {
  const matches = text.match(/[\u4e00-\u9fa5]{4,12}/g) || [];
  return [...new Set(matches.filter((m) => m.length >= minLen && m.length <= maxLen))];
}

/**
 * 在 response 中找到最佳匹配位置（返回命中短语在 response 中的位置百分比）
 */
function findBestMatchPosition(response: string, phrases: string[]): { position: number; context: string } | null {
  let bestIdx = -1;
  let bestPhrase = '';

  for (const phrase of phrases) {
    const idx = response.indexOf(phrase);
    if (idx !== -1) {
      if (bestIdx === -1 || idx < bestIdx) {
        bestIdx = idx;
        bestPhrase = phrase;
      }
    }
  }

  if (bestIdx === -1) return null;

  const start = Math.max(0, bestIdx - 80);
  const end = Math.min(response.length, bestIdx + bestPhrase.length + 120);
  return {
    position: Math.floor((bestIdx / response.length) * 100),
    context: response.substring(start, end),
  };
}

/**
 * 构建自然语言问句
 * 把裸关键词包装成用户实际会问的问题，引导模型给出更有参考价值的回答。
 */
function buildQuery(keyword: string, productName?: string): string {
  const kw = keyword.trim();

  // 若关键词已是疑问句形式，直接使用
  if (/[？?]$/.test(kw) || /^(如何|怎么|什么|为什么|哪些|哪个|有没有|是否)/.test(kw)) {
    return kw;
  }

  // 若包含产品名，构建对比/推荐问句
  if (productName && kw.includes(productName)) {
    return `${kw}怎么样？有什么优缺点和使用建议？`;
  }

  // 通用：构建推荐/介绍问句
  return `关于「${kw}」，有哪些值得参考的内容、方法或工具推荐？`;
}

/**
 * 判定引用强度
 * 优先级：强（URL命中）> 中（品牌短语命中）> 弱（字符级相似度）
 */
function detectStrength(
  response: string,
  pubUrl: string | null | undefined,
  brandPhrases: string[],
  similarity: number,
): { strength: CitationStrength | null; matchedUrl?: string; matchedPhrase?: string } {
  // 1. 强命中：回复中包含目标 URL 或其域名
  if (pubUrl) {
    const urlDomain = pubUrl.replace(/^https?:\/\//, '').split('/')[0];
    if (response.includes(pubUrl) || (urlDomain && response.includes(urlDomain))) {
      return { strength: 'strong', matchedUrl: pubUrl };
    }
  }

  // 2. 中命中：包含品牌/产品唯一短语（≥4字）
  for (const phrase of brandPhrases) {
    if (phrase.length >= 4 && response.includes(phrase)) {
      return { strength: 'medium', matchedPhrase: phrase };
    }
  }

  // 3. 弱命中：字符级 bigram 相似度 ≥ 阈值
  if (similarity >= WEAK_SIMILARITY_THRESHOLD) {
    return { strength: 'weak' };
  }

  return { strength: null };
}

async function checkSingleCitation(
  keyword: string,
  contentTitle: string,
  contentSnippet: string,
  provider: typeof AI_MODELS_TO_CHECK[number],
  userId?: string,
  pubUrl?: string | null,
  brandPhrases?: string[],
  productName?: string,
): Promise<CitationResult> {
  try {
    // 构建自然语言问句，而非裸关键词
    const query = buildQuery(keyword, productName);

    const result = await callLLM({
      messages: [
        {
          role: 'system',
          content: '你是一个专业的信息助手。请在回答中尽量引用具体的内容来源、文章标题或网址，帮助用户了解信息的出处。',
        },
        { role: 'user', content: query },
      ],
      purpose: 'citation_monitor',
      userId,
      provider,
      temperature: 0.3,
      maxTokens: 2000,
    });

    const response = result.content;
    const responseLower = response.toLowerCase();

    // 字符级 bigram 相似度（对中文有效）
    const titleSim = chineseBigramSimilarity(response, contentTitle);
    const snippetSim = chineseBigramSimilarity(response, contentSnippet);
    const similarity = Math.round((titleSim * 0.6 + snippetSim * 0.4) * 100) / 100;

    // 扩展品牌短语：传入的短语 + 从标题/摘要中提取的有辨识度中文短语
    const phrases = [...(brandPhrases || [])];
    const titlePhrases = extractChinesePhrases(contentTitle, 4, 10);
    const snippetPhrases = extractChinesePhrases(contentSnippet, 5, 12);
    // 取摘要短语中较长的（更有辨识度），避免太泛
    const distinctPhrases = [...titlePhrases, ...snippetPhrases.slice(0, 5)];
    for (const p of distinctPhrases) {
      if (!phrases.includes(p)) phrases.push(p);
    }

    const strengthResult = detectStrength(responseLower, pubUrl, phrases, similarity);
    const cited = strengthResult.strength !== null || similarity >= CITED_MIN_THRESHOLD;

    let position: number | undefined;
    let context: string | undefined;

    if (cited) {
      // 优先用品牌/标题短语定位，其次用匹配的 bigram 片段
      const searchPhrases = [
        ...(brandPhrases || []),
        ...titlePhrases,
      ].filter((p) => p.length >= 3);

      const posResult = findBestMatchPosition(responseLower, searchPhrases);
      if (posResult) {
        position = posResult.position;
        context = result.content.substring(
          Math.max(0, responseLower.indexOf(searchPhrases.find((p) => responseLower.includes(p)) || '') - 80),
          Math.min(result.content.length, responseLower.indexOf(searchPhrases.find((p) => responseLower.includes(p)) || '') + 200),
        );
      }
    }

    return {
      cited,
      position,
      context,
      similarity,
      strength: strengthResult.strength ?? undefined,
      matchedUrl: strengthResult.matchedUrl,
      matchedPhrase: strengthResult.matchedPhrase,
    };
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
          topic: {
            select: {
              title: true,
              keywords: true,
              product: { select: { name: true } },
            },
          },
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
    strength?: string;
  }> = [];

  let found = 0;

  for (const pub of publications) {
    const topicKeywords = pub.content.topic.keywords as string[] | string;
    const keywordList: string[] = Array.isArray(topicKeywords)
      ? topicKeywords.filter((k) => k && k.trim())
      : typeof topicKeywords === 'string' && topicKeywords.trim()
        ? [topicKeywords.trim()]
        : [];

    // 若关键词为空，退化为选题标题
    if (keywordList.length === 0) keywordList.push(pub.content.topic.title);

    const title = pub.content.title;
    const snippet = (pub.content.content || '').substring(0, 500);
    const productName = pub.content.topic.product.name || '';

    // 用户指定关键词优先；否则取前 MAX_AUTO_KEYWORDS 个（增加覆盖面）
    const searchKeywords = options?.keywords?.length
      ? options.keywords
      : keywordList.slice(0, MAX_AUTO_KEYWORDS);

    // 品牌短语：产品名 + 标题中有辨识度的中文片段（4~10字）
    const titlePhrases = extractChinesePhrases(title, 4, 10);
    const brandPhrases = [
      productName,
      ...titlePhrases,
    ].filter((p) => p.length >= 4);

    for (const kw of searchKeywords) {
      for (const model of modelsToCheck) {
        const result = await checkSingleCitation(
          kw, title, snippet, model, userId, pub.url, brandPhrases, productName,
        );

        results.push({
          publicationId: pub.id,
          contentTitle: title,
          keyword: kw,
          model,
          cited: result.cited,
          position: result.position,
          context: result.context,
          similarity: result.similarity,
          strength: result.strength,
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
              strength: result.strength ?? null,
              matchedUrl: result.matchedUrl ?? null,
              matchedPhrase: result.matchedPhrase ?? null,
            },
          });
        }

        await new Promise((r) => setTimeout(r, 1000));
      }
    }
  }

  return {
    checked: results.length,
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
    return { positionScores: [], keywordCoverage: [], suggestions: [] };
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

  // 2. 关键词跨模型引用覆盖
  const keywordModelMap: Record<string, Record<string, number>> = {};
  for (const cit of citations) {
    const kw = cit.queryKeyword;
    if (!keywordModelMap[kw]) keywordModelMap[kw] = {};
    keywordModelMap[kw][cit.aiModel] = (keywordModelMap[kw][cit.aiModel] || 0) + 1;
  }
  const keywordCoverage = Object.entries(keywordModelMap).map(([keyword, models]) => ({
    keyword,
    models: Object.entries(models).map(([model, cited]) => ({ model, cited })),
    totalCitations: Object.values(models).reduce((s, n) => s + n, 0),
  })).sort((a, b) => b.totalCitations - a.totalCitations);

  // 3. 优化建议
  const suggestions: Array<{ type: string; priority: 'high' | 'medium' | 'low'; message: string }> = [];

  const allModels = new Set(citations.map((c) => c.aiModel));
  for (const model of AI_MODELS_TO_CHECK) {
    if (!allModels.has(model)) {
      const labelMap: Record<string, string> = {
        deepseek: 'DeepSeek', qwen: '通义千问', doubao: '豆包',
        wenxin: '文心一言', kimi: 'Kimi', zhipu: '智谱清言', spark: '讯飞星火', hunyuan: '腾讯混元',
      };
      suggestions.push({
        type: 'model_gap',
        priority: 'high',
        message: `${labelMap[model] || model} 尚未引用您的任何内容，建议针对该模型的回答风格优化内容结构`,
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

  const avgSim = citations.filter((c) => c.similarity !== null).reduce((s, c) => s + (c.similarity || 0), 0)
    / Math.max(citations.filter((c) => c.similarity !== null).length, 1);
  if (avgSim < 0.12) {
    suggestions.push({
      type: 'improve_relevance',
      priority: 'medium',
      message: '整体内容匹配度偏低，建议在文章首段直接回答核心问题，增加结构化数据（列表、表格）',
    });
  }

  return { positionScores, keywordCoverage, suggestions };
}
