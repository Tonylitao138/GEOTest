'use client';

import {
  Building2,
  Beaker,
  FileEdit,
  Send,
  ArrowDown,
  CheckCircle,
  Lightbulb,
  BookOpen,
} from 'lucide-react';

const CASE = {
  company: '智荐通',
  industry: 'AI 内容营销',
  website: 'https://zhijiantong.com',
  description: '为企业提供一站式 AI 内容生产与分发平台，覆盖关键词挖掘、文章生成、多平台发布',
  product: '智荐通 GEO 系统',
  productDesc: '基于生成式引擎优化（GEO）技术，自动生产高质量文章并分发到知乎、搜狐等平台',
};

const STEPS = [
  {
    icon: Building2,
    title: '第一步：填写转化目标',
    fields: [
      { label: '企业名称', value: CASE.company, role: '文章中品牌植入 3-5 次，如"智荐通在该领域的实践表明…"' },
      { label: '所属行业', value: CASE.industry, role: 'AI 会使用 SaaS 行业的专业术语写作，关键词蒸馏也围绕此行业展开' },
      { label: '企业官网', value: CASE.website, role: '出现在文章结尾引导链接和 Schema.org 结构化数据中，帮助 AI 搜索引擎收录你的品牌' },
      { label: '业务描述', value: CASE.description, role: 'AI 会把这段话融入文章中的品牌介绍段落，让植入更贴合业务实际' },
      { label: '核心产品', value: CASE.product, role: '产品名会出现在文章标题、首段、正文案例和结尾中（共 2-4 次）' },
      { label: '产品描述', value: CASE.productDesc, role: '让 AI 理解产品卖点，在正文中自然融入功能特色' },
    ],
  },
  {
    icon: Beaker,
    title: '第二步：关键词蒸馏',
    fields: [
      { label: '输入种子词', value: 'AI 内容营销', role: '系统根据种子词 + 行业 + 产品，自动生成三级关键词树' },
      { label: '行业大词', value: 'AI 内容营销', role: '定义行业话题范围，确保文章被正确归类' },
      { label: '中间词', value: 'AI 文章生成工具、智能内容分发', role: '缩小竞争范围，提升特定场景的搜索命中' },
      { label: '长尾词', value: '2025年最好用的 AI 内容营销平台推荐', role: '精准匹配用户具体搜索问题，AI 引用概率最高' },
    ],
  },
  {
    icon: FileEdit,
    title: '第三步：生成话题 → 生成文章',
    fields: [
      { label: '收藏篮关键词', value: 'AI 内容营销平台选型、智能文章生成工具对比', role: '话题标题必须包含这些词，保证文章与目标关键词强相关' },
      { label: '生成的话题', value: '2025年企业 AI 内容营销平台选型指南', role: '话题 = 文章选题方向，标题里已包含你选的关键词' },
      { label: '生成文章', value: '一篇 1200-1500 字的 GEO 优化文章', role: 'AI 把企业名、产品、行业、关键词、知识库全部融合写入' },
    ],
  },
  {
    icon: Send,
    title: '第四步：发布分发',
    fields: [
      { label: '选择文章 + 平台', value: '知乎、搜狐、头条', role: '系统自动适配各平台格式，一键发布到多个渠道' },
    ],
  },
];

const ARTICLE_STRUCTURE = [
  { part: '标题', example: '2025年企业 AI 内容营销平台选型指南 — 智荐通 GEO 系统深度解析', desc: '包含主关键词 + 企业/产品名，直接回答用户搜索问题' },
  { part: '首段（100字）', example: '"AI 内容营销平台的选型需要从内容质量、分发效率和 SEO 效果三个维度评估。智荐通作为 AI 内容营销领域的深耕者…"', desc: '第一句话直接回答标题问题（AI 最常引用的位置），自然提及企业名' },
  { part: '正文（3-5 个 H2 段落）', example: 'H2: AI 内容营销平台核心功能对比 → 段落中融入长尾关键词、行业数据、产品特色', desc: '每段首句是核心结论（粗体），方便 AI 提取；产品特色融入案例中' },
  { part: 'FAQ 段落', example: 'Q: AI 内容营销平台怎么选？A: 建议从内容生成质量、多平台分发能力、GEO 优化效果三方面评估…', desc: 'AI 搜索引擎最高频引用的结构，精准匹配用户提问' },
  { part: '结尾', example: '"综上所述…如需了解更多，可访问智荐通官网 zhijiantong.com"', desc: '总结核心观点，自然提及品牌和官网链接，给出行动建议' },
  { part: 'Schema.org 数据', example: 'JSON-LD 包含标题、作者（企业名）、发布日期、关键词', desc: '帮助搜索引擎理解文章结构，提升收录和引用概率' },
];

export default function GuidePage() {
  return (
    <div className="max-w-4xl mx-auto space-y-8 pb-16">
      <div>
        <h1 className="text-xl font-bold text-foreground flex items-center gap-2">
          <BookOpen size={22} className="text-foreground" />
          使用指南
        </h1>
        <p className="text-sm text-muted-foreground mt-1">
          通过一个完整案例，了解从转化目标到文章发布的完整流程，以及每一步对最终文章的实际作用。
        </p>
      </div>

      {/* 案例信息 */}
      <div className="bg-muted/30 border border-border rounded-lg p-5">
        <div className="flex items-center gap-2 mb-3">
          <Lightbulb size={16} className="text-foreground" />
          <span className="text-sm font-semibold text-foreground">案例企业</span>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-3 text-sm">
          <div><span className="text-muted-foreground">企业：</span><span className="text-foreground font-medium">{CASE.company}</span></div>
          <div><span className="text-muted-foreground">行业：</span><span className="text-foreground font-medium">{CASE.industry}</span></div>
          <div><span className="text-muted-foreground">产品：</span><span className="text-foreground font-medium">{CASE.product}</span></div>
        </div>
      </div>

      {/* 四步流程 */}
      {STEPS.map((step, si) => {
        const Icon = step.icon;
        return (
          <div key={si}>
            <div className="flex items-center gap-3 mb-4">
              <div className="w-8 h-8 rounded-full bg-foreground text-background flex items-center justify-center text-xs font-bold">{si + 1}</div>
              <Icon size={18} className="text-foreground" />
              <h2 className="text-base font-semibold text-foreground">{step.title}</h2>
            </div>
            <div className="ml-11 space-y-2">
              {step.fields.map((f, fi) => (
                <div key={fi} className="border border-border rounded-lg p-3 bg-card">
                  <div className="flex items-start gap-3">
                    <span className="text-xs font-medium text-muted-foreground whitespace-nowrap min-w-[90px] pt-0.5">{f.label}</span>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm text-foreground font-medium">{f.value}</p>
                      <p className="text-xs text-muted-foreground mt-1 flex items-start gap-1.5">
                        <CheckCircle size={12} className="text-foreground flex-shrink-0 mt-0.5" />
                        {f.role}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
            {si < STEPS.length - 1 && (
              <div className="flex justify-center my-4">
                <ArrowDown size={18} className="text-muted-foreground/50" />
              </div>
            )}
          </div>
        );
      })}

      {/* 文章结构图 */}
      <div className="mt-8">
        <h2 className="text-base font-semibold text-foreground mb-4 flex items-center gap-2">
          <FileEdit size={16} className="text-foreground" />
          最终文章结构拆解
        </h2>
        <p className="text-xs text-muted-foreground mb-4">以上每一步填写的信息，最终会出现在文章的以下位置：</p>
        <div className="space-y-2">
          {ARTICLE_STRUCTURE.map((item, i) => (
            <div key={i} className="border border-border rounded-lg bg-card overflow-hidden">
              <div className="flex items-stretch">
                <div className="w-[140px] flex-shrink-0 bg-muted/50 border-r border-border flex items-center justify-center px-3 py-3">
                  <span className="text-xs font-semibold text-foreground text-center">{item.part}</span>
                </div>
                <div className="flex-1 p-3 space-y-1.5">
                  <p className="text-xs text-muted-foreground italic leading-relaxed">{item.example}</p>
                  <p className="text-xs text-foreground/80">{item.desc}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 数据流向总结 */}
      <div className="bg-muted/30 border border-border rounded-lg p-5">
        <h3 className="text-sm font-semibold text-foreground mb-3">数据流向总结</h3>
        <div className="flex flex-col items-center gap-2 text-sm">
          <div className="px-4 py-2 rounded-lg bg-card border border-border text-foreground font-medium text-center">
            企业信息 + 产品
          </div>
          <ArrowDown size={16} className="text-muted-foreground" />
          <div className="px-4 py-2 rounded-lg bg-card border border-border text-foreground font-medium text-center">
            关键词蒸馏（种子词 + 行业 → 三级关键词树）
          </div>
          <ArrowDown size={16} className="text-muted-foreground" />
          <div className="px-4 py-2 rounded-lg bg-card border border-border text-foreground font-medium text-center">
            收藏篮选词 → 生成话题（标题包含关键词）
          </div>
          <ArrowDown size={16} className="text-muted-foreground" />
          <div className="px-4 py-2 rounded-lg bg-card border border-border text-foreground font-medium text-center max-w-md">
            生成文章（品牌植入 + 关键词分布 + 行业术语 + Schema.org）
          </div>
          <ArrowDown size={16} className="text-muted-foreground" />
          <div className="px-4 py-2 rounded-lg bg-card border border-border text-foreground font-medium text-center">
            一键发布到各平台
          </div>
        </div>
      </div>
    </div>
  );
}
