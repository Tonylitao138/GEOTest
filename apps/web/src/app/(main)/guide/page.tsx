'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import {
  Building2,
  Beaker,
  FileEdit,
  Send,
  ArrowDown,
  CheckCircle,
  Lightbulb,
  BookOpen,
  Cpu,
  Plug,
  Download,
  Globe,
} from 'lucide-react';
import { getUser } from '@/lib/auth';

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
      { label: '长尾词', value: '2026年最好用的 AI 内容营销平台推荐', role: '精准匹配用户具体搜索问题，AI 引用概率最高' },
    ],
  },
  {
    icon: FileEdit,
    title: '第三步：生成话题 → 生成文章',
    fields: [
      { label: '收藏篮关键词', value: 'AI 内容营销平台选型、智能文章生成工具对比', role: '话题标题必须包含这些词，保证文章与目标关键词强相关' },
      { label: '生成的话题', value: '2026年企业 AI 内容营销平台选型指南', role: '话题 = 文章选题方向，标题里已包含你选的关键词' },
      { label: '生成文章', value: '一篇 1200-1500 字的 GEO 优化文章', role: 'AI 把企业名、产品、行业、关键词、知识库全部融合写入' },
    ],
  },
  {
    icon: Send,
    title: '第四步：发布分发',
    fields: [
      { label: '选择文章 + 平台', value: '知乎、搜狐、头条', role: '在「发布管理」页选择文章和目标平台，创建发布任务后由浏览器插件在本地执行，账号密码不经过服务器' },
    ],
  },
];

const ARTICLE_STRUCTURE = [
  { part: '标题', example: '2026年企业 AI 内容营销平台选型指南 — 智荐通 GEO 系统深度解析', desc: '包含主关键词 + 企业/产品名，直接回答用户搜索问题' },
  { part: '首段（100字）', example: '"AI 内容营销平台的选型需要从内容质量、分发效率和 SEO 效果三个维度评估。智荐通作为 AI 内容营销领域的深耕者…"', desc: '第一句话直接回答标题问题（AI 最常引用的位置），自然提及企业名' },
  { part: '正文（3-5 个 H2 段落）', example: 'H2: AI 内容营销平台核心功能对比 → 段落中融入长尾关键词、行业数据、产品特色', desc: '每段首句是核心结论（粗体），方便 AI 提取；产品特色融入案例中' },
  { part: 'FAQ 段落', example: 'Q: AI 内容营销平台怎么选？A: 建议从内容生成质量、多平台分发能力、GEO 优化效果三方面评估…', desc: 'AI 搜索引擎最高频引用的结构，精准匹配用户提问' },
  { part: '结尾', example: '"综上所述…如需了解更多，可访问智荐通官网 zhijiantong.com"', desc: '总结核心观点，自然提及品牌和官网链接，给出行动建议' },
  { part: 'Schema.org 数据', example: 'JSON-LD 包含标题、作者（企业名）、发布日期、关键词', desc: '帮助搜索引擎理解文章结构，提升收录和引用概率' },
];

export default function GuidePage() {
  const router = useRouter();

  useEffect(() => {
    const user = getUser();
    if (!user || user.planType === 'FREE') {
      router.replace('/dashboard');
    }
  }, [router]);

  const user = typeof window !== 'undefined' ? getUser() : null;
  if (!user || user.planType === 'FREE') return null;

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

      {/* 前置准备：模型选择 */}
      <div className="bg-blue-50 border border-blue-200 rounded-lg p-5">
        <div className="flex items-start gap-3">
          <Cpu size={18} className="text-blue-600 flex-shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-semibold text-blue-800 mb-1">使用前提示：选择你偏好的 AI 模型</p>
            <p className="text-xs text-blue-700 leading-relaxed mb-3">
              平台已统一配置好 AI 模型的访问密钥，所有 AI 功能（关键词蒸馏、文章生成等）可直接使用，<strong>无需自行申请或填写 API Key</strong>，相关费用由平台承担。
            </p>
            <div className="space-y-1.5 text-xs text-blue-800">
              <div className="flex items-start gap-2">
                <CheckCircle size={13} className="flex-shrink-0 mt-0.5" />
                <span>可选路径：左侧菜单 → <strong>选择生成用模型</strong> → 设置你偏好的首选模型（如 DeepSeek、通义千问等）</span>
              </div>
              <div className="flex items-start gap-2">
                <CheckCircle size={13} className="flex-shrink-0 mt-0.5" />
                <span>若不设置，系统自动使用平台默认模型；首选模型不可用时自动切换备用模型</span>
              </div>
            </div>
          </div>
        </div>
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
            浏览器插件本地执行 → 发布到各平台
          </div>
        </div>
      </div>

      {/* 插件发布详细说明 */}
      <div className="mt-2">
        <h2 className="text-base font-semibold text-foreground mb-1 flex items-center gap-2">
          <Plug size={16} className="text-foreground" />
          插件发布详细说明
        </h2>
        <p className="text-xs text-muted-foreground mb-5">
          平台发布通过「直见通」浏览器插件在你的本地 Chrome 中完成，账号密码不经过任何服务器，从根本上消除平台封号风险。
        </p>

        {/* 为什么用插件 */}
        <div className="bg-amber-500/10 border border-amber-500/20 rounded-lg p-4 mb-5">
          <p className="text-xs font-semibold text-amber-700 dark:text-amber-400 mb-2">为什么要用浏览器插件发布？</p>
          <div className="space-y-1.5 text-xs text-amber-700/80 dark:text-amber-400/80">
            <div className="flex items-start gap-2"><CheckCircle size={12} className="flex-shrink-0 mt-0.5" /><span>知乎、小红书等平台会检测非正常登录行为，通过服务器代发极易触发风控甚至封号</span></div>
            <div className="flex items-start gap-2"><CheckCircle size={12} className="flex-shrink-0 mt-0.5" /><span>插件在你本地浏览器中操作，与你手动发布行为完全一致，平台无法区分</span></div>
            <div className="flex items-start gap-2"><CheckCircle size={12} className="flex-shrink-0 mt-0.5" /><span>账号密码只保存在你的本地浏览器，智荐通服务器完全无法访问</span></div>
          </div>
        </div>

        {/* 第一部分：安装插件 */}
        <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide mb-3">第一部分：安装插件（一次性操作）</h3>
        <div className="space-y-3 mb-6">

          <div className="border border-border rounded-lg p-4 bg-card">
            <div className="flex items-center gap-2 mb-3">
              <span className="w-5 h-5 rounded-full bg-foreground text-background text-[11px] flex items-center justify-center font-bold flex-shrink-0">1</span>
              <span className="text-sm font-semibold text-foreground">下载并解压插件</span>
            </div>
            <div className="ml-7 space-y-2 text-xs text-muted-foreground">
              <p>进入左侧菜单 → <strong className="text-foreground">发布分发 → 平台账号</strong>，点击右上角 <strong className="text-foreground">「下载插件」</strong> 按钮，下载 <code className="bg-muted border border-border px-1.5 py-0.5 rounded font-mono text-[11px]">zhijiantong-extension.zip</code></p>
              <p>找到下载的压缩包，<strong className="text-foreground">右键 → 全部提取</strong>，解压得到 <code className="bg-muted border border-border px-1.5 py-0.5 rounded font-mono text-[11px]">zhijiantong-extension</code> 文件夹（放桌面即可）</p>
            </div>
          </div>

          <div className="border border-border rounded-lg p-4 bg-card">
            <div className="flex items-center gap-2 mb-3">
              <span className="w-5 h-5 rounded-full bg-foreground text-background text-[11px] flex items-center justify-center font-bold flex-shrink-0">2</span>
              <span className="text-sm font-semibold text-foreground">加载到 Chrome</span>
            </div>
            <div className="ml-7 space-y-2">
              {[
                { s: '①', t: <>Chrome 地址栏输入 <code className="bg-muted border border-border px-1.5 py-0.5 rounded font-mono text-[11px]">chrome://extensions</code> 回车</> },
                { s: '②', t: <>右上角打开 <strong className="text-foreground">「开发者模式」</strong> 开关（变蓝）</> },
                { s: '③', t: <>点击 <strong className="text-foreground">「加载已解压的扩展程序」</strong>，选择第 1 步解压出来的 <strong className="text-foreground">zhijiantong-extension</strong> 文件夹</> },
              ].map(({ s, t }, i) => (
                <div key={i} className="flex items-start gap-2">
                  <span className="text-[11px] text-muted-foreground font-bold mt-0.5 w-5 flex-shrink-0">{s}</span>
                  <p className="text-xs text-muted-foreground">{t}</p>
                </div>
              ))}
              <p className="text-[11px] text-emerald-600 bg-emerald-500/10 border border-emerald-500/20 rounded px-2.5 py-1.5 mt-1">✓ Chrome 右上角出现智荐通图标即安装成功</p>
            </div>
          </div>

          <div className="border border-border rounded-lg p-4 bg-card">
            <div className="flex items-center gap-2 mb-3">
              <span className="w-5 h-5 rounded-full bg-foreground text-background text-[11px] flex items-center justify-center font-bold flex-shrink-0">3</span>
              <span className="text-sm font-semibold text-foreground">配对连接（绑定账号）</span>
            </div>
            <div className="ml-7 space-y-2">
              {[
                { s: '①', t: <>进入 <strong className="text-foreground">平台账号</strong> 页，点右上角 <strong className="text-foreground">「生成配对码」</strong>，复制弹出的配对码</> },
                { s: '②', t: <>点击 Chrome 右上角 <strong className="text-foreground">智荐通图标</strong> 打开插件弹窗</> },
                { s: '③', t: <>填入 <strong className="text-foreground">API 地址</strong>（服务器地址）和刚复制的 <strong className="text-foreground">配对码</strong>，点「保存配置」</> },
              ].map(({ s, t }, i) => (
                <div key={i} className="flex items-start gap-2">
                  <span className="text-[11px] text-muted-foreground font-bold mt-0.5 w-5 flex-shrink-0">{s}</span>
                  <p className="text-xs text-muted-foreground">{t}</p>
                </div>
              ))}
              <p className="text-[11px] text-emerald-600 bg-emerald-500/10 border border-emerald-500/20 rounded px-2.5 py-1.5 mt-1">✓ 插件弹窗显示「已连接」即配对成功，之后发布任务自动同步到插件</p>
            </div>
          </div>

        </div>

        {/* 第二部分：发布流程 */}
        <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide mb-3">第二部分：发布文章流程</h3>
        <div className="border border-border rounded-lg p-4 bg-card space-y-4">
          {[
            {
              num: '1', color: 'bg-foreground text-background',
              title: '在「发布管理」创建任务',
              desc: '左侧菜单 → 发布分发 → 发布管理，选择要发布的文章，勾选目标平台（可多选），点击「一键自动发布」或「半自动发布」',
            },
            {
              num: '2', color: 'bg-foreground text-background',
              title: '在插件弹窗中执行任务',
              desc: '点击 Chrome 右上角智荐通图标，在弹窗中点「刷新任务」，看到任务后点「执行发布」',
            },
            {
              num: '3', color: 'bg-foreground text-background',
              title: '按提示完成发布（以知乎为例）',
              desc: null,
              extra: (
                <div className="space-y-1 mt-1.5">
                  <p className="text-[11px] text-muted-foreground bg-muted rounded px-2.5 py-1.5">📋 <strong className="text-foreground">标题已复制</strong> → 点击知乎标题输入框 → Ctrl+V 粘贴</p>
                  <p className="text-[11px] text-muted-foreground bg-muted rounded px-2.5 py-1.5">📋 <strong className="text-foreground">点击正文区域</strong> → 正文自动切入剪贴板 → Ctrl+V 粘贴</p>
                  <p className="text-[11px] text-muted-foreground bg-muted rounded px-2.5 py-1.5">✅ 内容粘贴完毕后，点平台的 <strong className="text-foreground">「发布」</strong> 按钮完成发布</p>
                </div>
              ),
            },
            {
              num: '4', color: 'bg-emerald-500 text-white',
              title: '回到「发布管理」确认结果',
              desc: '在发布记录中找到对应任务，点「确认已发布」并填写文章链接，任务状态变为「已发布」，数据同步到看板',
            },
          ].map(({ num, color, title, desc, extra }) => (
            <div key={num} className="flex items-start gap-3">
              <span className={`w-5 h-5 rounded-full ${color} text-[11px] flex items-center justify-center font-bold flex-shrink-0 mt-0.5`}>{num}</span>
              <div>
                <p className="text-xs font-medium text-foreground">{title}</p>
                {desc && <p className="text-xs text-muted-foreground mt-0.5">{desc}</p>}
                {extra}
              </div>
            </div>
          ))}
        </div>

        {/* 平台登录说明 */}
        <div className="mt-4 border border-border rounded-lg p-4 bg-card">
          <div className="flex items-center gap-2 mb-3">
            <Globe size={14} className="text-foreground flex-shrink-0" />
            <span className="text-sm font-semibold text-foreground">发布前：在浏览器中登录各平台账号</span>
          </div>
          <p className="text-xs text-muted-foreground ml-6">
            插件执行发布前，需要在同一个 Chrome 浏览器中已登录目标平台（如知乎、搜狐等）。
            在 <strong className="text-foreground">平台账号</strong> 页可以看到各平台的登录状态；若显示「等待确认」，需先在浏览器打开对应平台并完成登录，插件会自动检测到已登录状态。
          </p>
        </div>
      </div>
    </div>
  );
}
