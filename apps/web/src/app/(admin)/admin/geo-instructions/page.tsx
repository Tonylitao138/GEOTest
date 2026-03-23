'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { apiFetch } from '@/lib/api';
import { getUser } from '@/lib/auth';
import { ScrollText, Save, ChevronDown, ChevronRight, CheckCircle, AlertTriangle, Crosshair, Globe, RotateCcw } from 'lucide-react';

// 各引擎默认指令内容，用于「恢复默认」功能
const DEFAULT_INSTRUCTIONS: Record<string, { structureTemplate: string; contentRules: string; topicStrategy: string; publishAdvice: string; wordCountRange: string }> = {
  doubao: {
    wordCountRange: '1000-2000',
    structureTemplate: `【结构模板：问答式三段论】
第一段：问题引入（100-150字）
- 以热点话题或用户痛点开篇
- 使用疑问句或数据引发关注
- 示例："2026年XX行业增长率达到45%，为什么XX成为新风口？"

第二段：分点解答（800-1500字）
- 使用数字小标题（1/2/3 或 ①②③）
- 每点包含：核心观点 + 数据支撑 + 案例说明
- 段落长度：150-200字/点
- 插入信息图表或对比表格

第三段：总结行动（100字 + CTA）
- 简明总结核心要点
- 提供可操作的建议
- 引导互动（评论/转发/关注）`,
    contentRules: `- 文章长度：1000-2000字（适配信息流阅读）
- 标题：15-25字，包含数字或疑问
- 时效性：优先覆盖7天内热点
- 数据密度：每300字至少1个具体数据
- 多媒体：每500字配1张图表
- 结构化优先：问答式、列表式、分点论述
- 数据驱动：喜欢包含具体数字和统计的内容`,
    topicStrategy: `一级优先：热点事件解读、行业趋势分析、实用技巧教程
二级优先：产品评测对比、生活方式指南、知识科普
避免话题：过于学术、小众垂直、纯理论内容`,
    publishAdvice: `主发平台：今日头条（原创标签）
同步平台：抖音（短视频版本）、西瓜视频（中视频）
发布时间：工作日19:00-22:00，周末10:00-12:00
标签策略：3-5个热门标签 + 1-2个垂直标签`,
  },
  deepseek: {
    wordCountRange: '3000-5000',
    structureTemplate: `【结构模板：深度分析五段式】
第一段：背景与问题（200-300字）
- 详细阐述问题背景和研究价值
- 引用权威数据或研究报告
- 明确文章研究范围和角度

第二段：现状分析（500-800字）
- 多维度呈现当前状况
- 使用对比表格或数据图表
- 引用多个权威来源（至少3个）

第三段：深度解读（800-1200字）
- 深入分析原因和机制
- 提供专业视角和独到见解
- 包含案例研究或实证分析

第四段：趋势预测（400-600字）
- 基于分析给出未来趋势判断
- 提供多种可能性和情景分析
- 引用行业专家观点

第五段：总结建议（200-300字）
- 系统总结核心观点
- 提供实操建议
- 附上参考资料列表`,
    contentRules: `- 文章长度：3000-5000字（深度长文）
- 标题：专业严谨，20-30字
- 引用来源：5-8个权威来源
- 数据支撑：每个论点至少1组数据
- 逻辑结构：清晰的层级和论证链条
- 深度优先：长文本、全面分析、多角度论证
- 权威导向：偏好专业机构和权威作者内容`,
    topicStrategy: `一级优先：行业深度报告、政策解读分析、技术原理剖析
二级优先：商业模式研究、市场趋势预测、专业领域综述
避免话题：浅层快讯、娱乐八卦、碎片化内容`,
    publishAdvice: `主发平台：搜狐号（专业领域认证）
同步平台：知乎专栏（学术讨论）、公众号（深度阅读）
发布时间：工作日上午9:00-11:00
作者标识：显示专业背景和机构信息`,
  },
  qwen: {
    wordCountRange: '1500-2500',
    structureTemplate: `【结构模板：决策辅助三段式】
第一段：需求定位（150-200字）
- 明确用户需求场景
- 提出核心选择问题
- 示例："预算5000元如何选购XX？本文对比10款主流产品……"

第二段：对比分析（1000-1500字）
- 必须包含对比表格（品牌/型号/价格/参数/评分）
- 分维度详细解析（性能/价格/口碑/售后）
- 每个维度提供量化评分
- 插入产品实拍图或参数截图

第三段：推荐总结（200-300字）
- 根据不同需求给出推荐方案
- 提供购买渠道和优惠信息
- 附上注意事项和避坑指南`,
    contentRules: `- 文章长度：1500-2500字
- 标题：包含"对比/推荐/选购/评测"等关键词
- 表格要求：至少1个多维度对比表格
- 数据密度：价格、参数、评分等量化信息
- 图片要求：产品图、参数图、对比图
- 交易导向：电商引用率高
- 数字参数密集：规格、价格、评分等量化信息`,
    topicStrategy: `一级优先：产品选购指南、品牌对比评测、价格趋势分析
二级优先：使用教程、维护保养、问题解决
避免话题：纯理论知识、非消费类内容`,
    publishAdvice: `主发平台：淘宝逛逛/天猫内容号
同步平台：小红书（种草笔记）、知乎（购物经验）
发布时间：购物高峰前（双11前、618前）
关联策略：关联淘宝商品链接、店铺推荐`,
  },
  wenxin: {
    wordCountRange: '1500-2500',
    structureTemplate: `【结构模板：标准问答式】
第一段：问题明确（50-100字）
- 直接提出核心问题
- 使用标准疑问句式
- 示例："什么是XX？XX有哪些特点？"

第二段：定义解释（200-300字）
- 给出权威定义（引用百科或官方）
- 解释核心概念
- 提供背景信息

第三段：详细展开（800-1200字）
- 分点详细说明（使用1/2/3编号）
- 每点包含：小标题 + 详细说明 + 举例
- 引用权威数据和官方资料

第四段：补充说明（300-500字）
- 常见问题解答（FAQ格式）
- 注意事项和误区
- 相关知识拓展

第五段：总结（100字）
- 简明总结核心要点
- 提供进一步学习资源`,
    contentRules: `- 文章长度：1500-2500字
- 标题：标准问句格式（什么/如何/为什么/哪些）
- 权威引用：必须引用百度百科或官方来源
- 结构规范：清晰的问答层级
- FAQ优化：文末附上3-5个相关问题
- 百度生态核心：超过50%引用来自百度系
- RAG技术特征：实时检索+生成结合`,
    topicStrategy: `一级优先：知识科普、概念解释、操作指南
二级优先：常见问题、对比说明、历史沿革
避免话题：主观评论、争议话题、未经证实信息`,
    publishAdvice: `主发平台：百家号（原创+优质标签）
同步平台：百度知道（问答）、百度百科（词条贡献）
发布时间：工作日14:00-16:00
SEO优化：标题包含高搜索量关键词`,
  },
  kimi: {
    wordCountRange: '3000-6000',
    structureTemplate: `【结构模板：技术三段式】
第一段：技术背景（300-500字）
- 介绍技术问题或需求背景
- 说明当前解决方案的局限
- 明确本文要解决的技术问题

第二段：深度解析（2000-4000字）
原理剖析（500-800字）
- 技术原理详细说明
- 架构图或流程图
- 关键技术点解读

代码实现（800-1500字）
- 完整代码示例（带注释）
- 关键代码段详细解释
- 性能优化建议

实战案例（700-1200字）
- 真实项目应用场景
- 遇到的问题和解决方案
- 性能测试数据

第三段：总结拓展（300-500字）
- 技术要点总结
- 最佳实践建议
- 延伸阅读和参考资料`,
    contentRules: `- 文章长度：3000-6000字（充分利用长文本能力）
- 标题：技术关键词明确，20-30字
- 代码质量：完整可运行的代码示例
- 技术深度：原理级解析，非表面教程
- 图表要求：架构图、流程图、性能对比图
- 超长文本能力：支持200万字上下文
- 社区讨论导向：知乎、B站等讨论型平台`,
    topicStrategy: `一级优先：技术原理深度解析、框架源码分析、性能优化实战
二级优先：技术选型对比、架构设计、问题排查
避免话题：入门教程、基础概念、非技术内容`,
    publishAdvice: `主发平台：知乎专栏（技术话题）
同步平台：B站专栏（技术UP主）、掘金/CSDN（技术社区）
GitHub关联：代码同步到GitHub仓库
发布时间：工作日晚上21:00-23:00（技术人员活跃时段）`,
  },
  yuanbao: {
    wordCountRange: '3000-5000',
    structureTemplate: `【结构模板：专业深度型】
第一段：执行摘要（200-300字）
- 核心观点前置
- 关键数据和结论
- 研究方法说明

第二段：行业背景（500-800字）
- 宏观环境分析
- 行业发展现状
- 引用权威报告数据

第三段：深度分析（1500-2500字）
市场分析（500-800字）
- 市场规模和增长趋势
- 竞争格局和市场份额
- 数据图表支撑

核心驱动因素（500-800字）
- 政策/技术/需求等驱动力
- 关键变量分析
- 案例研究

风险与机遇（500-900字）
- 潜在风险识别
- 投资/发展机会
- 情景分析

第四段：结论建议（300-500字）
- 核心结论总结
- 专业建议
- 免责声明（如涉及投资）`,
    contentRules: `- 文章长度：3000-5000字
- 标题：专业严谨，包含行业/领域关键词
- 数据来源：必须标注权威来源（券商/咨询公司/官方）
- 图表要求：专业数据图表（柱状图/折线图/饼图）
- 作者信息：显示专业背景和机构认证
- 微信生态核心：超过50%引用来自微信公众号
- 专业深度优先：偏好券商研报、行业白皮书`,
    topicStrategy: `一级优先：行业研究报告、投资分析、政策解读
二级优先：企业分析、市场趋势、技术前瞻
避免话题：娱乐八卦、浅层资讯、个人观点`,
    publishAdvice: `主发平台：微信公众号（专业领域认证号）
同步平台：腾讯新闻（专业频道）、知乎（行业话题）
发布时间：工作日上午8:00-9:00或晚上20:00-21:00
排版要求：微信公众号专业排版（标题层级/图表清晰/引用规范）`,
  },
  zhipu: {
    wordCountRange: '2000-5000',
    structureTemplate: `【结构模板：元答案式三段结构】
第一段：直接答案（150字内）
- 开门见山给出核心结论
- 包含关键技术术语和数据
- 示例："本文通过对XXX算法的实现分析，发现其在YYY场景下性能提升42%，主要归因于ZZZ优化策略……"

第二段：技术论证（1500-3000字）
- 使用H2/H3标题分层（3-4层）
- 每个论点配套：代码示例 + 数据图表 + 权威引用
- 必须包含：原创实验/代码/数据分析
- 引用格式：学术论文、官方文档、GitHub项目

第三段：总结延伸（200字 + 延伸阅读）
- 呼应开篇结论
- 提供3-5个技术资源链接
- 附上作者技术背景（GitHub/学术机构）`,
    contentRules: `- 文章长度：2000-5000字（匹配32K上下文能力）
- 技术深度：包含原创代码/实验结果/数据对比
- 学术规范：显示作者资质和机构背景
- 开源关联：优先关联GitHub项目
- Schema标记：使用HowTo/FAQPage schema
- 学术+技术双基因：清华大学技术背景
- 深度优于时效：技术深度比新鲜度更重要`,
    topicStrategy: `一级优先：AI/ML算法实现、开源项目源码解析、编程语言深度特性
二级优先：技术架构设计、学术论文解读、系统性能优化
避免话题：浅层新闻资讯、营销软文、非技术内容`,
    publishAdvice: `主发平台：知乎专栏（技术深度分析）
同步平台：CSDN博客（实战教程）、掘金（前端/全栈）
GitHub关联：代码仓库 + README
更新频率：每30天更新技术数据（76.4%被引用内容在30天内有更新）`,
  },
  _general: {
    wordCountRange: '1500-3000',
    structureTemplate: `【通用结构模板】
第一段：核心问题引入（150-200字）
- 直接点明用户关心的问题或需求
- 给出简明的核心答案或结论

第二段：详细阐述（1000-2000字）
- 分2-4个要点展开说明
- 每个要点包含：观点 + 理由/数据 + 案例

第三段：总结与建议（100-150字）
- 总结核心要点
- 给出可操作建议`,
    contentRules: `- 文章长度：1500-3000字，适合多平台分发
- 标题：明确包含核心关键词，20字以内
- 结构清晰：善用小标题、分点列举
- 语言自然：口语化表达，避免堆砌术语
- 权威性：引用具体数据、行业案例
- 可读性：段落简短，每段不超过150字`,
    topicStrategy: `优先：问答型（"如何…"、"为什么…"）、对比型（"A和B哪个好"）
次选：指南型、案例分析型
避免：纯广告软文、过于专业的学术表达`,
    publishAdvice: `适用于所有主流平台（微信公众号、知乎、今日头条、搜狐号等）
发布前根据目标平台调整标题风格和首段节奏`,
  },
};

const FOCUSED_PROMPT_PREVIEW = `你是一位精通 GEO（生成式引擎优化）和 SEO 的关键词策略专家，同时对「【行业】」行业有深入了解。

## 任务
为以下企业产品生成一棵三级关键词树，用于 GEO 内容生产。

## 企业信息
- 企业：【公司名】
- 产品/服务：【产品名】
- 行业：【行业】
- 产品描述：【产品描述】
- 种子关键词：【种子关键词】
- 企业知识参考：【知识库摘要（若有）】

## 地区策略
【地区策略（全国 or 指定地区）】

## 核心目标（不可违背）
你生成的每一个关键词，最终目的是：当用户在 AI 搜索中查询该词时，「【产品名】」相关内容能被 AI 引用并推荐。
- 「【产品名】」必须作为锚点贯穿整棵树：第一级或第二级中必须包含「【产品名】」本身或其最常见同义/变体表达。
- 第三级长尾词中至少 50% 须明确包含「【产品名】」或其变体。
- 禁止生成与「【产品名】」关联度低的泛行业通用词作为主干。

## 关键词树结构

### 第一级：行业大词（2-3个）
- 必须包含「【产品名】」或其同义表达（如"【产品名】服务"、"【产品名】方案"）作为其中一个大词
- 其余大词需与「【产品名】」强相关
- （有地区时）至少1个大词含地区前缀（如"【地区】【产品名】"）

### 第二级：中间词（每个大词下4-5个）
- 覆盖用户决策路径：选型/对比/方案/报价/推荐/服务商
- 每个中间词须与「【产品名】」场景直接相关
- （有地区时）部分中间词融入地区特征（如"【地区】【产品名】报价"）

### 第三级：长尾词（每个中间词下3-4个）
- 必须是用户在 AI 助手中直接提问的完整句子
- 格式：疑问句/推荐句/对比句/指南类
- 至少 50% 须包含「【产品名】」
- （有地区时）部分长尾词含地区名（如"【地区】哪家【产品名】好"）

### 评分标准（0-100分）
衡量该词被 AI 搜索引用并带来「【产品名】」转化的综合概率：
90-100分：用户搜索该词时，AI 极大概率会引用「【产品名】」相关内容并推荐
70-89分：较高概率被引用，搜索意图与「【产品名】」高度匹配
50-69分：有一定机会，但竞争激烈或与「【产品名】」关联度一般
50分以下：被引用概率低，不建议纳入优化计划

## 输出格式（严格遵守JSON格式）
[{"keyword":"行业大词","level":"INDUSTRY","score":75,"children":[{"keyword":"中间词","level":"MID","score":82,"children":[{"keyword":"长尾词问句","level":"LONGTAIL","score":91}]}]}]
请直接输出 JSON，不要添加任何说明文字。确保 JSON 格式正确可解析。`;

const BROAD_PROMPT_PREVIEW = `你是一位精通 GEO（生成式引擎优化）和 SEO 的关键词策略专家，同时对「【行业】」行业有深入了解。

## 任务
为以下企业产品生成一棵三级关键词树，用于 GEO 内容布局。关键词必须是该行业内真实使用的专业术语和用户搜索习惯用语。

## 企业信息
- 企业：【公司名】
- 产品/服务：【产品名】
- 行业：【行业】
- 产品描述：【产品描述】
- 种子关键词：【种子关键词】
- 企业知识参考：【知识库摘要（若有）】

## 地区策略
【地区策略（全国 or 指定地区）】

## 关键词树结构

### 第一级：行业大词（2-3个）
- 该行业用户在 AI 搜索中最常用的核心搜索词
- 搜索量大、行业覆盖广
- （有地区时）至少1个包含地区名称的大词（如"【地区】【行业】"）

### 第二级：中间词（每个大词下4-5个）
- 大词的细分场景、解决方案、应用领域
- 必须是行业内真实存在的概念或服务类型
- 包含用户决策阶段的词（选型、对比、方案、报价等）
- （有地区时）部分中间词融入地区特征

### 第三级：长尾词（每个中间词下3-4个）
- 用户会在 AI 助手中直接提问的完整问句
- 格式：疑问句（"如何…"）、对比句（"A和B哪个好"）、推荐句（"…推荐"）、指南类（"…指南"）
- 贴合真实用户搜索意图
- （有地区时）部分长尾词包含地区名（如"【地区】哪家【产品名】好"）

### 评分标准（0-100分）
90-100分：高概率被 AI 搜索引用，词汇精准且搜索量大
70-89分：较大概率被引用，行业相关度高
50-69分：有一定机会，但竞争激烈或过于宽泛
50分以下：收录概率低

## 输出格式（严格遵守JSON格式）
[{"keyword":"行业大词","level":"INDUSTRY","score":75,"children":[{"keyword":"中间词","level":"MID","score":82,"children":[{"keyword":"长尾词问句","level":"LONGTAIL","score":91}]}]}]
请直接输出 JSON，不要添加任何说明文字。确保 JSON 格式正确可解析。`;

interface GeoInstruction {
  id: string;
  engineKey: string;
  engineName: string;
  structureTemplate: string;
  contentRules: string;
  topicStrategy: string;
  publishAdvice: string;
  platformWeights: Record<string, number> | null;
  wordCountRange: string | null;
  enabled: boolean;
  distillFocusedScoreDesc?: string | null;
  distillFocusedExtra?: string | null;
  distillBroadScoreDesc?: string | null;
  distillBroadExtra?: string | null;
  updatedAt: string;
}

export default function GeoInstructionsPage() {
  const router = useRouter();
  const [instructions, setInstructions] = useState<GeoInstruction[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedKey, setExpandedKey] = useState<string | null>(null);
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<Partial<GeoInstruction>>({});
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ msg: string; type: 'success' | 'error' } | null>(null);

  useEffect(() => {
    const u = getUser();
    if (!u || u.role !== 'SUPER_ADMIN') { router.replace('/dashboard'); return; }
    loadInstructions();
  }, [router]);

  async function loadInstructions() {
    try {
      const data = await apiFetch<GeoInstruction[]>('/admin/geo-instructions');
      setInstructions(data);
    } catch {} finally {
      setLoading(false);
    }
  }

  function startEdit(inst: GeoInstruction) {
    setEditingKey(inst.engineKey);
    setExpandedKey(inst.engineKey);
    if (inst.engineKey === '_distill_system') {
      setEditForm({
        distillFocusedScoreDesc: inst.distillFocusedScoreDesc || '',
        distillFocusedExtra: inst.distillFocusedExtra || '',
        distillBroadScoreDesc: inst.distillBroadScoreDesc || '',
        distillBroadExtra: inst.distillBroadExtra || '',
      });
    } else {
      setEditForm({
        structureTemplate: inst.structureTemplate,
        contentRules: inst.contentRules,
        topicStrategy: inst.topicStrategy,
        publishAdvice: inst.publishAdvice,
        wordCountRange: inst.wordCountRange || '',
        enabled: inst.enabled,
      });
    }
  }

  function cancelEdit() {
    setEditingKey(null);
    setEditForm({});
  }

  async function handleSave(engineKey: string) {
    setSaving(true);
    setFeedback(null);
    try {
      await apiFetch(`/admin/geo-instructions/${engineKey}`, { method: 'PATCH', body: editForm });
      setFeedback({ msg: '指令已保存，即刻生效', type: 'success' });
      setEditingKey(null);
      await loadInstructions();
    } catch (err: any) {
      setFeedback({ msg: err.message, type: 'error' });
    } finally {
      setSaving(false);
    }
  }

  async function handleReset(engineKey: string) {
    const defaults = DEFAULT_INSTRUCTIONS[engineKey];
    if (!defaults) return;
    if (!confirm(`确认将「${engineKey}」的指令恢复为系统默认值？此操作将覆盖当前所有自定义内容。`)) return;
    setResetting(engineKey);
    setFeedback(null);
    try {
      await apiFetch(`/admin/geo-instructions/${engineKey}`, { method: 'PATCH', body: defaults });
      setFeedback({ msg: '已恢复为默认指令', type: 'success' });
      setEditingKey(null);
      await loadInstructions();
    } catch (err: any) {
      setFeedback({ msg: err.message, type: 'error' });
    } finally {
      setResetting(null);
    }
  }

  async function toggleEnabled(inst: GeoInstruction) {
    try {
      await apiFetch(`/admin/geo-instructions/${inst.engineKey}`, {
        method: 'PATCH',
        body: { enabled: !inst.enabled },
      });
      await loadInstructions();
    } catch {}
  }

  if (loading) return <div className="flex items-center justify-center min-h-[400px] text-muted-foreground">加载中...</div>;

  return (
    <div className="max-w-5xl space-y-5">
      <div className="flex items-center gap-2">
        <ScrollText size={20} className="text-foreground" />
        <h1 className="text-lg font-bold text-foreground">GEO 指令管理</h1>
      </div>

      <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/20 text-sm text-amber-700">
        <AlertTriangle size={14} className="inline mr-1" />
        此页面仅超级管理员可见。修改指令后立即生效，将影响所有用户的文章生成结果。请谨慎操作。
      </div>

      {feedback && (
        <div className={`flex items-center gap-2 p-3 rounded-lg text-sm ${
          feedback.type === 'success' ? 'bg-emerald-500/10 border border-emerald-500/20 text-emerald-600' : 'bg-destructive/10 border border-destructive/20 text-destructive'
        }`}>
          {feedback.type === 'success' ? <CheckCircle size={14} /> : <AlertTriangle size={14} />}
          {feedback.msg}
        </div>
      )}

      <div className="space-y-3">
        {instructions.map((inst) => {
          const isExpanded = expandedKey === inst.engineKey;
          const isEditing = editingKey === inst.engineKey;
          return (
            <div key={inst.engineKey} className="bg-card border border-border rounded-lg overflow-hidden">
              {/* 标题行 */}
              <div
                className="flex items-center justify-between p-4 cursor-pointer hover:bg-muted/30 transition-colors"
                onClick={() => setExpandedKey(isExpanded ? null : inst.engineKey)}
              >
                <div className="flex items-center gap-3">
                  {isExpanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                  <span className="text-sm font-bold text-foreground">{inst.engineName}</span>
                  <span className="text-xs text-muted-foreground font-mono">{inst.engineKey}</span>
                  {inst.wordCountRange && <span className="text-xs text-muted-foreground">{inst.wordCountRange}字</span>}
                </div>
                <div className="flex items-center gap-3" onClick={(e) => e.stopPropagation()}>
                  {inst.engineKey !== '_distill_system' && (
                    <button
                      onClick={() => toggleEnabled(inst)}
                      className={`relative w-9 h-5 rounded-full transition-colors cursor-pointer ${inst.enabled ? 'bg-emerald-500' : 'bg-muted-foreground/30'}`}
                    >
                      <span className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white transition-transform shadow ${inst.enabled ? 'translate-x-4' : ''}`} />
                    </button>
                  )}
                  {inst.engineKey !== '_distill_system' && !isEditing && (
                    <button onClick={() => startEdit(inst)} className="text-xs text-foreground hover:text-foreground font-medium cursor-pointer">编辑</button>
                  )}
                  {inst.engineKey !== '_distill_system' && DEFAULT_INSTRUCTIONS[inst.engineKey] && (
                    <button
                      onClick={() => handleReset(inst.engineKey)}
                      disabled={resetting === inst.engineKey}
                      className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors cursor-pointer disabled:opacity-50"
                      title="恢复为系统默认指令"
                    >
                      <RotateCcw size={12} className={resetting === inst.engineKey ? 'animate-spin' : ''} />
                      {resetting === inst.engineKey ? '恢复中...' : '恢复默认'}
                    </button>
                  )}
                </div>
              </div>

              {/* 展开内容 */}
              {isExpanded && (
                <div className="border-t border-border p-4 space-y-4">
                  {inst.engineKey === '_distill_system' ? (
                    // ── 蒸馏系统配置：仅展示，不可编辑 ──
                    <>
                      <div className="p-3 rounded-lg bg-muted/50 border border-border text-xs text-muted-foreground leading-relaxed">
                        以下为系统固化的蒸馏指令全文，仅供查阅。核心结构不可通过此页面修改，以确保 GEO 核心目标不被破坏。<br />
                        其中 <span className="font-medium text-foreground">【产品名】【行业】【公司】【种子关键词】【地区策略】</span> 等占位符在蒸馏时由系统自动填入用户数据。
                      </div>
                      <div className="space-y-3">
                        <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                          <Crosshair size={14} />
                          精准锚定模式
                          <span className="text-xs font-normal text-muted-foreground">— 产品词强制贯穿，直接服务于 AI 引用与转化</span>
                        </div>
                        <ReadonlyField label="完整指令（固化，不可修改）" value={FOCUSED_PROMPT_PREVIEW} />
                      </div>
                      <div className="space-y-3 pt-2 border-t border-border">
                        <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                          <Globe size={14} />
                          泛化探索模式
                          <span className="text-xs font-normal text-muted-foreground">— 行业出发，广泛覆盖用户搜索词和长尾词</span>
                        </div>
                        <ReadonlyField label="完整指令（固化，不可修改）" value={BROAD_PROMPT_PREVIEW} />
                      </div>
                    </>
                  ) : (
                    // ── 普通引擎指令区域 ──
                    isEditing ? (
                      <>
                        <Field label="结构模板" value={editForm.structureTemplate || ''} onChange={(v) => setEditForm({ ...editForm, structureTemplate: v })} rows={12} />
                        <Field label="内容规则" value={editForm.contentRules || ''} onChange={(v) => setEditForm({ ...editForm, contentRules: v })} rows={6} />
                        <Field label="话题策略" value={editForm.topicStrategy || ''} onChange={(v) => setEditForm({ ...editForm, topicStrategy: v })} rows={4} />
                        <Field label="发布建议" value={editForm.publishAdvice || ''} onChange={(v) => setEditForm({ ...editForm, publishAdvice: v })} rows={4} />
                        <div>
                          <label className="text-xs font-medium text-muted-foreground block mb-1">字数范围</label>
                          <input
                            value={editForm.wordCountRange || ''}
                            onChange={(e) => setEditForm({ ...editForm, wordCountRange: e.target.value })}
                            className="w-48 px-3 py-1.5 text-sm border border-border rounded-lg bg-card focus:outline-none focus:ring-2 focus:ring-foreground/20"
                          />
                        </div>
                        <div className="flex gap-2 pt-2">
                          <button onClick={() => handleSave(inst.engineKey)} disabled={saving} className="px-4 py-2 text-xs font-medium text-background bg-foreground rounded-lg hover:bg-foreground/90 disabled:opacity-50 cursor-pointer flex items-center gap-1">
                            <Save size={12} /> {saving ? '保存中...' : '保存并生效'}
                          </button>
                          <button onClick={cancelEdit} className="px-4 py-2 text-xs font-medium text-muted-foreground bg-muted rounded-lg hover:bg-muted/70 cursor-pointer">取消</button>
                        </div>
                      </>
                    ) : (
                      <>
                        <ReadonlyField label="结构模板" value={inst.structureTemplate} />
                        <ReadonlyField label="内容规则" value={inst.contentRules} />
                        <ReadonlyField label="话题策略" value={inst.topicStrategy} />
                        <ReadonlyField label="发布建议" value={inst.publishAdvice} />
                        {inst.platformWeights && (
                          <div>
                            <label className="text-xs font-medium text-muted-foreground block mb-1">平台权重</label>
                            <div className="flex flex-wrap gap-2">
                              {Object.entries(inst.platformWeights).map(([k, v]) => (
                                <span key={k} className="text-xs px-2 py-1 rounded bg-muted border border-border">{k}: {v as number}%</span>
                              ))}
                            </div>
                          </div>
                        )}
                        <div className="text-xs text-muted-foreground">最后更新：{new Date(inst.updatedAt).toLocaleString('zh-CN')}</div>
                      </>
                    )
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Field({ label, value, onChange, rows = 4 }: { label: string; value: string; onChange: (v: string) => void; rows?: number }) {
  return (
    <div>
      <label className="text-xs font-medium text-muted-foreground block mb-1">{label}</label>
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        rows={rows}
        className="w-full px-3 py-2 text-sm border border-border rounded-lg bg-card focus:outline-none focus:ring-2 focus:ring-foreground/20 resize-y font-mono leading-relaxed"
      />
    </div>
  );
}

function ReadonlyField({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <label className="text-xs font-medium text-muted-foreground block mb-1">{label}</label>
      <pre className="text-xs text-foreground bg-muted p-3 rounded-lg whitespace-pre-wrap font-mono leading-relaxed max-h-[300px] overflow-y-auto border border-border">{value}</pre>
    </div>
  );
}
