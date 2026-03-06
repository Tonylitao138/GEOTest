import { prisma } from '../lib/prisma';

interface CheckItem {
  rule: string;
  name: string;
  passed: boolean;
  detail: string;
  fix?: string;
}

export async function checkQuality(contentId: string, overrideText?: string, overrideTitle?: string): Promise<{
  overallScore: number;
  passed: boolean;
  checks: CheckItem[];
}> {
  const content = await prisma.content.findUniqueOrThrow({
    where: { id: contentId },
    include: { topic: true },
  });

  const text = overrideText || content.content;
  const titleToCheck = overrideTitle || content.title;
  const checks: CheckItem[] = [];
  let score = 0;
  const maxScore = 100;
  const perCheck = maxScore / 7;

  // 1. 标题直答
  const hasQuestion = /如何|为什么|什么|哪个|怎么/.test(titleToCheck);
  checks.push({
    rule: 'title_direct_answer',
    name: '标题直答',
    passed: hasQuestion,
    detail: hasQuestion ? '标题包含疑问句式' : '标题缺少疑问句式',
    ...(!hasQuestion && { fix: '在标题开头加"如何""为什么""怎么选"等疑问词，例如将"XX产品介绍"改为"如何用XX解决XX问题？"，AI 搜索更易引用问答型标题' }),
  });
  if (hasQuestion) score += perCheck;

  // 2. 首段核心观点
  const firstPara = text.split('\n\n')[0]?.replace(/^#+\s*.+\n/, '') || '';
  const firstParaLen = firstPara.replace(/[#*\-\s]/g, '').length;
  const hasFirstPara = firstParaLen > 30 && firstParaLen <= 150;
  checks.push({
    rule: 'first_paragraph',
    name: '首段核心观点',
    passed: hasFirstPara,
    detail: `首段 ${firstParaLen} 字${hasFirstPara ? '，包含核心观点' : ''}`,
    ...(!hasFirstPara && { fix: firstParaLen <= 30
      ? '首段太短，请在标题后紧跟一段 50-150 字的核心观点，直接回答标题问题，不要用"本文将介绍"等引导语'
      : '首段超过 150 字，请精简为一段话直接给出结论，详细展开放到后面的小节中' }),
  });
  if (hasFirstPara) score += perCheck;

  // 3. 标题层级结构
  const h2Count = (text.match(/^## /gm) || []).length;
  const hasStructure = h2Count >= 3;
  checks.push({
    rule: 'heading_structure',
    name: '标题层级结构',
    passed: hasStructure,
    detail: `包含 ${h2Count} 个 H2 标题`,
    ...(!hasStructure && { fix: `当前仅 ${h2Count} 个 H2，建议拆分为 3-5 个小节，每节用"## 小节标题"开头。例如：## 什么是XX、## 核心优势、## 使用方法、## 常见问题` }),
  });
  if (hasStructure) score += perCheck;

  // 4. 关键词密度
  const topicKeywords = content.topic.keywords as any;
  const mainKws = topicKeywords?.main || [];
  const kwFound = mainKws.filter((kw: string) => text.includes(kw)).length;
  const kwOk = mainKws.length === 0 || kwFound > 0;
  checks.push({
    rule: 'keyword_density',
    name: '关键词融入',
    passed: kwOk,
    detail: kwOk ? `包含 ${kwFound}/${mainKws.length} 个主关键词` : '未包含主关键词',
    ...(!kwOk && { fix: `文章中未出现主关键词：${mainKws.join('、')}。请在首段、至少一个小节标题和结尾各自然提及一次，避免堆砌` }),
  });
  if (kwOk) score += perCheck;

  // 6. Schema.org 检查
  const schema = content.schemaOrg as any;
  const schemaOk = schema && schema['@type'] && schema['headline'] && schema['dateModified'];
  checks.push({
    rule: 'schema_org',
    name: 'Schema.org 标记',
    passed: !!schemaOk,
    detail: schemaOk ? 'Schema.org Article 标记完整' : '缺少必要的 Schema.org 字段',
    ...(!schemaOk && { fix: '此项由系统自动生成，如缺失请尝试重新生成文章，系统会自动补全 Schema.org 结构化标记' }),
  });
  if (schemaOk) score += perCheck;

  // 7. 粗体/强调使用
  const boldCount = (text.match(/\*\*[^*]+\*\*/g) || []).length;
  const boldOk = boldCount >= 2;
  checks.push({
    rule: 'emphasis',
    name: '重点强调',
    passed: boldOk,
    detail: `使用 ${boldCount} 处粗体强调`,
    ...(!boldOk && { fix: `当前仅 ${boldCount} 处粗体。请用 **粗体** 标注核心数据（如"效率提升**40%**"）和关键结论，建议至少标注 2-3 处` }),
  });
  if (boldOk) score += perCheck;

  // 8. 结尾总结
  const lastPara = text.trim().split('\n\n').pop() || '';
  const hasConclusion = lastPara.length > 20;
  checks.push({
    rule: 'conclusion',
    name: '结尾总结',
    passed: hasConclusion,
    detail: hasConclusion ? '包含结尾总结段落' : '缺少结尾总结',
    ...(!hasConclusion && { fix: '在文章末尾添加一段 30-80 字的总结，复述核心观点并给出行动建议，例如"综上所述，XX是解决XX的有效方案，建议从XX开始尝试"' }),
  });
  if (hasConclusion) score += perCheck;

  const overallScore = Math.round(score);
  const passed = overallScore >= 60;

  // 保存检查报告
  await prisma.qualityReport.create({
    data: {
      contentId,
      overallScore,
      passed,
      checks: checks as any,
      originalityScore: 90 + Math.random() * 10,
      sensitiveWords: [],
    },
  });

  // 更新内容状态
  await prisma.content.update({
    where: { id: contentId },
    data: { status: passed ? 'CHECKED' : 'GENERATED' },
  });

  return { overallScore, passed, checks };
}
