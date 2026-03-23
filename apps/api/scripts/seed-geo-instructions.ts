import 'dotenv/config';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const instructions = [
  {
    engineKey: 'doubao',
    engineName: '豆包',
    wordCountRange: '1000-2000',
    platformWeights: { '今日头条': 35, '抖音/西瓜视频': 22, '懂车帝/番茄小说': 18, '知乎/微信公众号': 15, '其他': 10 },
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
  {
    engineKey: 'deepseek',
    engineName: 'DeepSeek',
    wordCountRange: '3000-5000',
    platformWeights: { '搜狐号': 46, '知乎': 23, 'CSDN/技术博客': 16, '微信公众号': 10, '其他': 5 },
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
  {
    engineKey: 'qwen',
    engineName: '千问',
    wordCountRange: '1500-2500',
    platformWeights: { '天猫/淘宝内容': 38, '阿里云社区': 18, '知乎/小红书': 16, '微信公众号': 14, '其他电商平台': 14 },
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
  {
    engineKey: 'wenxin',
    engineName: '文心一言',
    wordCountRange: '1500-2500',
    platformWeights: { '百家号': 52, '百度百科/知道': 23, '百度贴吧': 12, '外部优质内容': 13 },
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
  {
    engineKey: 'kimi',
    engineName: 'Kimi',
    wordCountRange: '3000-6000',
    platformWeights: { '知乎': 32, '技术博客(CSDN/掘金)': 24, 'B站专栏': 21, 'GitHub/技术文档': 15, '其他': 8 },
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
  {
    engineKey: 'yuanbao',
    engineName: '元宝',
    wordCountRange: '3000-5000',
    platformWeights: { '微信公众号': 56, '腾讯新闻/企鹅号': 18, '知乎': 12, '专业媒体': 10, '其他': 4 },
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
  {
    engineKey: 'zhipu',
    engineName: '智谱清言',
    wordCountRange: '2000-5000',
    platformWeights: { '知乎专栏': 35, 'CSDN/掘金': 28, 'GitHub': 18, '微信公众号': 12, '博客园': 7 },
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
];

const generalInstruction = {
  engineKey: '_general',
  engineName: '通用模式',
  wordCountRange: '1500-3000',
  platformWeights: null,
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
};

const distillSystemInstruction = {
  engineKey: '_distill_system',
  engineName: '关键词蒸馏系统配置',
  structureTemplate: '',
  contentRules: '',
  topicStrategy: '',
  publishAdvice: '',
  // 精准锚定模式：评分描述（可编辑部分）
  distillFocusedScoreDesc: `90-100分：用户搜索该词时，AI 极大概率引用「目标产品」内容并推荐
70-89分：较高概率被引用，搜索意图与目标产品高度匹配
50-69分：有一定机会，但竞争激烈或与目标产品关联度一般
50分以下：被引用概率低，不建议纳入优化计划`,
  // 精准锚定模式：额外补充说明（可编辑部分）
  distillFocusedExtra: `此模式以「目标产品词」为强制锚点，确保蒸馏出的每一个词都能直接服务于目标产品的 AI 引用转化。
适合场景：已知核心产品词、需要精准覆盖目标转化词、B2B 或高客单价服务。`,
  // 泛化探索模式：评分描述（可编辑部分）
  distillBroadScoreDesc: `90-100分：高概率被 AI 搜索引用，词汇精准且搜索量大
70-89分：较大概率被引用，行业相关度高
50-69分：有一定机会，但竞争激烈或过于宽泛
50分以下：收录概率低`,
  // 泛化探索模式：额外补充说明（可编辑部分）
  distillBroadExtra: `此模式以行业为出发点，广泛覆盖用户搜索习惯，探索潜在的流量词和长尾词。
适合场景：新品上线前探索市场词汇、内容矩阵布局、品牌曝光优先于转化。`,
};

async function main() {
  console.log('开始写入 GEO 指令种子数据...');

  for (const inst of instructions) {
    await prisma.geoInstruction.upsert({
      where: { engineKey: inst.engineKey },
      update: {
        engineName: inst.engineName,
        structureTemplate: inst.structureTemplate,
        contentRules: inst.contentRules,
        topicStrategy: inst.topicStrategy,
        publishAdvice: inst.publishAdvice,
        platformWeights: inst.platformWeights,
        wordCountRange: inst.wordCountRange,
      },
      create: inst,
    });
    console.log(`  ✓ ${inst.engineName} (${inst.engineKey})`);
  }

  await prisma.geoInstruction.upsert({
    where: { engineKey: '_general' },
    update: {
      engineName: generalInstruction.engineName,
      structureTemplate: generalInstruction.structureTemplate,
      contentRules: generalInstruction.contentRules,
      topicStrategy: generalInstruction.topicStrategy,
      publishAdvice: generalInstruction.publishAdvice,
      wordCountRange: generalInstruction.wordCountRange,
    },
    create: generalInstruction,
  });
  console.log('  ✓ 通用模式 (_general)');

  await prisma.geoInstruction.upsert({
    where: { engineKey: '_distill_system' },
    update: {
      distillFocusedScoreDesc: distillSystemInstruction.distillFocusedScoreDesc,
      distillFocusedExtra: distillSystemInstruction.distillFocusedExtra,
      distillBroadScoreDesc: distillSystemInstruction.distillBroadScoreDesc,
      distillBroadExtra: distillSystemInstruction.distillBroadExtra,
    },
    create: distillSystemInstruction,
  });
  console.log('  ✓ 关键词蒸馏系统配置 (_distill_system)');

  console.log(`完成，共写入 ${instructions.length + 2} 条指令。`);
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
