import { prisma } from '../lib/prisma';

// ===== 原创度检测 =====

function bigramSimilarity(a: string, b: string): number {
  const clean = (s: string) => s.replace(/[^\u4e00-\u9fa5a-zA-Z0-9]/g, '');
  const getBigrams = (s: string): Set<string> => {
    const set = new Set<string>();
    for (let i = 0; i < s.length - 1; i++) set.add(s.slice(i, i + 2));
    return set;
  };
  const ca = clean(a), cb = clean(b);
  if (ca.length < 2 || cb.length < 2) return 0;
  const ba = getBigrams(ca), bb = getBigrams(cb);
  let hit = 0;
  for (const bg of ba) if (bb.has(bg)) hit++;
  return (2 * hit) / (ba.size + bb.size);
}

async function computeOriginalityScore(contentId: string, text: string, companyId: string | null): Promise<number> {
  if (!companyId) return 95;
  const existing = await prisma.content.findMany({
    where: {
      id: { not: contentId },
      topic: { product: { companyId } },
      status: { in: ['GENERATED', 'CHECKED', 'PUBLISHED'] },
    },
    select: { content: true },
    take: 50,
    orderBy: { createdAt: 'desc' },
  });
  if (existing.length === 0) return 98;

  let maxSim = 0;
  for (const ex of existing) {
    const sim = bigramSimilarity(text, ex.content);
    if (sim > maxSim) maxSim = sim;
  }
  return Math.max(0, Math.round((1 - maxSim) * 100));
}

// ===== 敏感词检测 =====

const SENSITIVE_WORDS: string[] = [
  // 虚假宣传
  '国家级', '世界第一', '全网最低', '绝对安全', '零风险', '稳赚不赔',
  '100%有效', '百分百', '假一赔万', '史上最强', '全球首创',
  // 医疗健康违规声称
  '包治百病', '根治', '药到病除', '祖传秘方', '纯天然无副作用',
  '替代药物', '治愈率', '临床验证', '杀灭病毒',
  // 金融违规
  '保本保息', '高额回报', '躺赚', '日赚万元', '稳定收益',
  // 侵权风险
  '破解版', '盗版', '免费下载正版', '激活码',
];

function detectSensitiveWords(text: string): string[] {
  const found: string[] = [];
  for (const word of SENSITIVE_WORDS) {
    if (text.includes(word)) found.push(word);
  }
  return [...new Set(found)];
}

// ===== 类型定义 =====

export interface CheckItem {
  rule: string;
  name: string;
  passed: boolean;
  detail: string;
  fix?: string;
}

export interface Deduction {
  rule: string;
  name: string;
  score: number;          // 负数，扣分幅度
  priority: 'P0' | 'P1' | 'P2';
  detail: string;
  fix: string;
}

export interface DimensionScore {
  score: number;          // 0-100
  weight: number;         // 权重（小数，如 0.25）
  weighted: number;       // score * weight
  items: string[];        // 该维度包含的检测项说明
}

export interface DimensionScores {
  authority: DimensionScore;    // 权威性 25%
  relevance: DimensionScore;    // 相关性 30%
  structure: DimensionScore;    // 结构性 25%
  userValue: DimensionScore;    // 用户价值 20%
}

export interface QualityCheckResult {
  // 兼容旧字段
  overallScore: number;
  passed: boolean;
  checks: CheckItem[];
  // 新增 V2 字段
  grade: 'A' | 'B' | 'C' | 'D' | 'F';
  dimensionScores: DimensionScores;
  deductions: Deduction[];
}

// ===== 等级映射 =====

function scoreToGrade(score: number): 'A' | 'B' | 'C' | 'D' | 'F' {
  if (score >= 90) return 'A';
  if (score >= 75) return 'B';
  if (score >= 60) return 'C';
  if (score >= 45) return 'D';
  return 'F';
}

// ===== 主函数 =====

export async function checkQuality(
  contentId: string,
  overrideText?: string,
  overrideTitle?: string,
): Promise<QualityCheckResult> {
  const content = await prisma.content.findUniqueOrThrow({
    where: { id: contentId },
    include: { topic: { include: { product: { select: { companyId: true } } } } },
  });

  const text = overrideText || content.content;
  const titleToCheck = overrideTitle || content.title;
  const companyId = (content.topic as any)?.product?.companyId ?? null;

  const result = analyzeContent(text, titleToCheck, content.topic as any, content.schemaOrg as any);

  const originalityScore = await computeOriginalityScore(contentId, text, companyId);

  await prisma.qualityReport.create({
    data: {
      contentId,
      overallScore: result.overallScore,
      passed: result.passed,
      checks: result.checks as any,
      originalityScore,
      sensitiveWords: detectSensitiveWords(text),
    },
  });

  await prisma.content.update({
    where: { id: contentId },
    data: { status: result.passed ? 'CHECKED' : 'GENERATED' },
  });

  return result;
}

// ===== 核心分析逻辑（纯函数，M7-C 复用） =====

export function analyzeContent(
  text: string,
  title: string,
  topic: { keywords?: any } | null,
  schemaOrg: any,
): QualityCheckResult {
  const checks: CheckItem[] = [];
  const deductions: Deduction[] = [];

  // ===== 维度一：结构性（25%）=====
  // S1. H1 标题
  const hasH1 = title.length > 0; // Markdown 文章标题即 H1
  checks.push({
    rule: 'has_h1',
    name: 'H1 标题存在',
    passed: hasH1,
    detail: hasH1 ? '文章标题作为 H1' : '缺少 H1 标题',
    ...(!hasH1 && { fix: '请填写文章标题，作为 H1 主标题' }),
  });
  if (!hasH1) {
    deductions.push({ rule: 'has_h1', name: '缺少 H1', score: -10, priority: 'P0', detail: '没有 H1 主标题', fix: '请填写文章标题' });
  }

  // S2. H2 层级（≥3 个）
  const h2Count = (text.match(/^## /gm) || []).length;
  const hasStructure = h2Count >= 3;
  checks.push({
    rule: 'heading_structure',
    name: '标题层级结构',
    passed: hasStructure,
    detail: `包含 ${h2Count} 个 H2 标题`,
    ...(!hasStructure && { fix: `当前仅 ${h2Count} 个 H2，建议拆分为 3-5 个小节，每节用"## 小节标题"开头` }),
  });
  if (!hasStructure) {
    const deduct = h2Count === 0 ? -15 : -5;
    deductions.push({ rule: 'heading_structure', name: '标题层级不足', score: deduct, priority: 'P0', detail: `仅 ${h2Count} 个 H2 小节`, fix: '增加 H2 小节，至少 3 个' });
  }

  // S3. Schema.org 标记
  const schemaOk = schemaOrg && schemaOrg['@type'] && schemaOrg['headline'] && schemaOrg['dateModified'];
  checks.push({
    rule: 'schema_org',
    name: 'Schema.org 标记',
    passed: !!schemaOk,
    detail: schemaOk ? 'Schema.org Article 标记完整' : '缺少必要的 Schema.org 字段',
    ...(!schemaOk && { fix: '此项由系统自动生成，如缺失请尝试重新生成文章' }),
  });
  if (!schemaOk) {
    deductions.push({ rule: 'schema_org', name: '无 Schema.org 标记', score: -15, priority: 'P0', detail: '缺少 Article JSON-LD 结构化标记', fix: '重新生成文章以自动补全 Schema.org 标记' });
  }

  // S4. 粗体强调（≥2 处）
  const boldCount = (text.match(/\*\*[^*]+\*\*/g) || []).length;
  const boldOk = boldCount >= 2;
  checks.push({
    rule: 'emphasis',
    name: '重点强调',
    passed: boldOk,
    detail: `使用 ${boldCount} 处粗体强调`,
    ...(!boldOk && { fix: `当前仅 ${boldCount} 处粗体，请用 **粗体** 标注核心数据和关键结论` }),
  });
  if (!boldOk) {
    deductions.push({ rule: 'emphasis', name: '缺少强调标注', score: -5, priority: 'P2', detail: `仅 ${boldCount} 处粗体`, fix: '用 **粗体** 标注核心数据和结论，至少 2 处' });
  }

  // 结构性得分
  const structureItems = [hasH1, hasStructure, !!schemaOk, boldOk];
  const structureScore = Math.round((structureItems.filter(Boolean).length / structureItems.length) * 100);

  // ===== 维度二：相关性（30%）=====
  // R1. 标题包含疑问句式
  const hasQuestion = /如何|为什么|什么|哪个|怎么/.test(title);
  checks.push({
    rule: 'title_direct_answer',
    name: '标题直答',
    passed: hasQuestion,
    detail: hasQuestion ? '标题包含疑问句式' : '标题缺少疑问句式',
    ...(!hasQuestion && { fix: '在标题加"如何""为什么""怎么选"等疑问词，例如将"XX产品介绍"改为"如何用XX解决XX问题？"' }),
  });
  if (!hasQuestion) {
    deductions.push({ rule: 'title_direct_answer', name: '标题缺少直答句式', score: -8, priority: 'P1', detail: '标题不含疑问词，AI 不易直接引用', fix: '改写标题，以疑问词开头' });
  }

  // R2. 关键词融入
  const topicKeywords = (topic?.keywords as any) || {};
  const mainKws: string[] = topicKeywords?.main || [];
  const kwFound = mainKws.filter((kw: string) => text.includes(kw)).length;
  const kwOk = mainKws.length === 0 || kwFound > 0;
  checks.push({
    rule: 'keyword_density',
    name: '关键词融入',
    passed: kwOk,
    detail: kwOk ? `包含 ${kwFound}/${mainKws.length} 个主关键词` : '未包含主关键词',
    ...(!kwOk && { fix: `文章中未出现主关键词：${mainKws.join('、')}。请在首段、至少一个小节标题和结尾各自然提及一次` }),
  });
  if (!kwOk) {
    deductions.push({ rule: 'keyword_density', name: '主关键词缺失', score: -10, priority: 'P0', detail: `0/${mainKws.length} 个主关键词出现在正文`, fix: `在首段和小节标题中加入：${mainKws.slice(0, 3).join('、')}` });
  }

  // R3. 关键词堆砌检测
  let kwStuffing = false;
  if (mainKws.length > 0 && text.length > 0) {
    const topKw = mainKws[0];
    const density = (text.split(topKw).length - 1) / (text.length / 100);
    kwStuffing = density > 3;
    if (kwStuffing) {
      deductions.push({ rule: 'keyword_stuffing', name: '关键词堆砌', score: -10, priority: 'P1', detail: `主关键词"${topKw}"密度过高（${density.toFixed(1)}%）`, fix: '减少关键词重复，改用同义词或上下文表达' });
    }
  }

  const relevanceItems = [hasQuestion, kwOk, !kwStuffing];
  const relevanceScore = Math.round((relevanceItems.filter(Boolean).length / relevanceItems.length) * 100);

  // ===== 维度三：权威性（25%）=====
  // A1. 外部引用链接
  const externalLinks = (text.match(/\[.+?\]\(https?:\/\//g) || []).length;
  const hasExternalLinks = externalLinks >= 1;
  checks.push({
    rule: 'external_links',
    name: '外部引用链接',
    passed: hasExternalLinks,
    detail: hasExternalLinks ? `包含 ${externalLinks} 个外部链接` : '无外部引用链接',
    ...(!hasExternalLinks && { fix: '添加 1-3 个权威来源链接，如行业报告、官方文档或学术数据' }),
  });
  if (!hasExternalLinks) {
    deductions.push({ rule: 'external_links', name: '无外部引用链接', score: -10, priority: 'P1', detail: '缺少外部权威来源链接', fix: '在文章中引用并链接至少 1 个权威来源' });
  }

  // A2. E-E-A-T 信号（检测是否含时间/数据/来源等信息）
  const hasDate = /\d{4}年|\d{4}-\d{2}|\d{4}\/\d{2}/.test(text);
  const hasData = /\d+(\.\d+)?%|\d+亿|\d+万/.test(text);
  const eeaatOk = hasDate || hasData;
  checks.push({
    rule: 'eeat_signals',
    name: 'E-E-A-T 信号',
    passed: eeaatOk,
    detail: eeaatOk ? '包含时间/数据等权威信号' : '缺少 E-E-A-T 信号（时间、数据、来源）',
    ...(!eeaatOk && { fix: '加入发布/更新年份、行业数据（如"市场规模达XX亿"）或引用来源，增强权威性' }),
  });
  if (!eeaatOk) {
    deductions.push({ rule: 'eeat_signals', name: '无 E-E-A-T 信号', score: -10, priority: 'P1', detail: '缺少时间/数据/来源等权威性标识', fix: '补充数据引用或发布年份' });
  }

  // A3. 裸数字合规性检测
  // 识别文章中具体百分比/亿/万规模数字，检查其所在句子是否有引用来源词
  const SOURCE_PATTERNS = /据|来源|报告|数据显示|研究显示|调查显示|统计|显示|根据|引用|参考|企业知识库|普遍实践|某行业/;
  const nakedNumberMatches: string[] = [];
  const sentences = text.split(/[。！？\n]/);
  for (const sentence of sentences) {
    const hasQuantData = /\d+(\.\d+)?%|\d+(\.\d+)?(亿|万|千万|百万)/.test(sentence);
    if (hasQuantData && !SOURCE_PATTERNS.test(sentence)) {
      nakedNumberMatches.push(sentence.trim().slice(0, 50));
    }
  }
  const nakedOk = nakedNumberMatches.length === 0;
  checks.push({
    rule: 'no_naked_numbers',
    name: '数据来源合规',
    passed: nakedOk,
    detail: nakedOk
      ? '所有量化数据均有来源依据'
      : `发现 ${nakedNumberMatches.length} 处无来源的具体数字`,
    ...(!nakedOk && {
      fix: `以下句子含未标注来源的数字，请加上"据XX报告/数据显示"或删除具体数值：${nakedNumberMatches.slice(0, 2).join('；')}`,
    }),
  });
  if (!nakedOk) {
    deductions.push({
      rule: 'no_naked_numbers',
      name: '无来源裸数字',
      score: nakedNumberMatches.length >= 3 ? -15 : -8,
      priority: 'P1',
      detail: `${nakedNumberMatches.length} 处量化数据无引用来源，存在事实失实风险`,
      fix: '为每处具体数字添加引用来源，或改用"某行业研究显示"等模糊表述',
    });
  }

  const authorityItems = [hasExternalLinks, eeaatOk, nakedOk];
  const authorityScore = Math.round((authorityItems.filter(Boolean).length / authorityItems.length) * 100);

  // ===== 维度四：用户价值（20%）=====
  // U1. 首段核心观点（30-150 字）
  const firstPara = text.split('\n\n')[0]?.replace(/^#+\s*.+\n/, '') || '';
  const firstParaLen = firstPara.replace(/[#*\-\s]/g, '').length;
  const hasFirstPara = firstParaLen >= 30 && firstParaLen <= 200;
  checks.push({
    rule: 'first_paragraph',
    name: '首段核心观点',
    passed: hasFirstPara,
    detail: `首段 ${firstParaLen} 字${hasFirstPara ? '，包含核心观点' : ''}`,
    ...(!hasFirstPara && { fix: firstParaLen < 30
      ? '首段太短，请在标题后紧跟一段 50-150 字的核心观点，直接回答标题问题'
      : '首段超过 200 字，请精简为一段话直接给出结论' }),
  });
  if (!hasFirstPara) {
    deductions.push({ rule: 'first_paragraph', name: '首段无核心答案', score: -10, priority: 'P0', detail: `首段 ${firstParaLen} 字，未直接给出核心答案`, fix: '精简首段为 50-150 字的直接结论' });
  }

  // U2. 内容字数（≥500 字）
  const charCount = text.replace(/[#*\-\s]/g, '').length;
  const longEnough = charCount >= 500;
  checks.push({
    rule: 'word_count',
    name: '内容字数',
    passed: longEnough,
    detail: `正文 ${charCount} 字`,
    ...(!longEnough && { fix: '内容过短，建议扩展至 800 字以上，增加具体案例、数据或操作步骤' }),
  });
  if (!longEnough) {
    deductions.push({ rule: 'word_count', name: '内容过短', score: -20, priority: 'P0', detail: `正文仅 ${charCount} 字（建议 ≥800 字）`, fix: '扩充内容，增加案例、数据或操作步骤' });
  }

  // U3. 结尾总结
  const lastPara = text.trim().split('\n\n').pop() || '';
  const hasConclusion = lastPara.replace(/[#*\-\s]/g, '').length > 20;
  checks.push({
    rule: 'conclusion',
    name: '结尾总结',
    passed: hasConclusion,
    detail: hasConclusion ? '包含结尾总结段落' : '缺少结尾总结',
    ...(!hasConclusion && { fix: '在文章末尾添加 30-80 字的总结，复述核心观点并给出行动建议' }),
  });
  if (!hasConclusion) {
    deductions.push({ rule: 'conclusion', name: '缺少结尾总结', score: -5, priority: 'P2', detail: '结尾段落过短或缺失', fix: '添加总结段落，复述核心观点并给出行动建议' });
  }

  const userValueItems = [hasFirstPara, longEnough, hasConclusion];
  const userValueScore = Math.round((userValueItems.filter(Boolean).length / userValueItems.length) * 100);

  // ===== 加权总分（deductions 已反映在维度得分中，不再额外扣减） =====
  const weights = { authority: 0.25, relevance: 0.30, structure: 0.25, userValue: 0.20 };
  const overallScore = Math.max(0, Math.min(100, Math.round(
    authorityScore * weights.authority +
    relevanceScore * weights.relevance +
    structureScore * weights.structure +
    userValueScore * weights.userValue,
  )));

  const dimensionScores: DimensionScores = {
    authority: {
      score: authorityScore,
      weight: weights.authority,
      weighted: Math.round(authorityScore * weights.authority),
      items: ['外部引用链接', 'E-E-A-T 信号'],
    },
    relevance: {
      score: relevanceScore,
      weight: weights.relevance,
      weighted: Math.round(relevanceScore * weights.relevance),
      items: ['标题直答', '关键词融入', '无关键词堆砌'],
    },
    structure: {
      score: structureScore,
      weight: weights.structure,
      weighted: Math.round(structureScore * weights.structure),
      items: ['H1 标题', '标题层级结构', 'Schema.org 标记', '重点强调'],
    },
    userValue: {
      score: userValueScore,
      weight: weights.userValue,
      weighted: Math.round(userValueScore * weights.userValue),
      items: ['首段核心观点', '内容字数充足', '结尾总结'],
    },
  };

  const passed = overallScore >= 60;
  const grade = scoreToGrade(overallScore);

  return {
    overallScore,
    passed,
    checks,
    grade,
    dimensionScores,
    deductions,
  };
}
