'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

const NAV_LINKS = [
  { label: '核心功能', href: '#features' },
  { label: '产品优势', href: '#advantages' },
  { label: '工作流程', href: '#workflow' },
  { label: '价格方案', href: '#pricing' },
];

const STATS = [
  { value: '10x', label: '内容生产效率提升', sub: '相比人工撰写' },
  { value: '85%', label: 'AI 引用率提升', sub: '覆盖主流大模型' },
  { value: '6', label: '平台同步发布', sub: '知乎/头条/小红书等' },
  { value: '3min', label: '生成一篇 GEO 文章', sub: '从关键词到发布' },
];

const FEATURES = [
  {
    icon: (
      <svg viewBox="0 0 24 24" fill="none" className="w-6 h-6" stroke="currentColor" strokeWidth="1.5">
        <path strokeLinecap="round" strokeLinejoin="round" d="M9.75 3.104v5.714a2.25 2.25 0 0 1-.659 1.591L5 14.5M9.75 3.104c-.251.023-.501.05-.75.082m.75-.082a24.301 24.301 0 0 1 4.5 0m0 0v5.714c0 .597.237 1.17.659 1.591L19.8 15.3M14.25 3.104c.251.023.501.05.75.082M19.8 15.3l-1.57.393A9.065 9.065 0 0 1 12 15a9.065 9.065 0 0 0-6.23-.693L5 14.5m14.8.8 1.402 1.402c1.232 1.232.65 3.318-1.067 3.611A48.309 48.309 0 0 1 12 21c-2.773 0-5.491-.235-8.135-.687-1.718-.293-2.3-2.379-1.067-3.61L5 14.5" />
      </svg>
    ),
    title: '智能关键词蒸馏',
    desc: 'AI 分析关键词背后的用户意图，自动生成真实提问场景，精准覆盖 DeepSeek、豆包、通义等大模型的检索逻辑。',
    tags: ['意图分析', '场景生成', '批量蒸馏'],
  },
  {
    icon: (
      <svg viewBox="0 0 24 24" fill="none" className="w-6 h-6" stroke="currentColor" strokeWidth="1.5">
        <path strokeLinecap="round" strokeLinejoin="round" d="M9.813 15.904 9 18.75l-.813-2.846a4.5 4.5 0 0 0-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 0 0 3.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 0 0 3.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 0 0-3.09 3.09ZM18.259 8.715 18 9.75l-.259-1.035a3.375 3.375 0 0 0-2.455-2.456L14.25 6l1.036-.259a3.375 3.375 0 0 0 2.455-2.456L18 2.25l.259 1.035a3.375 3.375 0 0 0 2.456 2.456L21.75 6l-1.035.259a3.375 3.375 0 0 0-2.456 2.456Z" />
      </svg>
    ),
    title: 'AI 内容生成引擎',
    desc: '集成 DeepSeek、豆包、通义千问，融合企业知识库与 GEO 写作规范，批量生成符合 AI 搜索引擎收录标准的优质文章。',
    tags: ['多模型支持', '知识库融合', 'GEO 优化'],
  },
  {
    icon: (
      <svg viewBox="0 0 24 24" fill="none" className="w-6 h-6" stroke="currentColor" strokeWidth="1.5">
        <path strokeLinecap="round" strokeLinejoin="round" d="M20.25 6.375c0 2.278-3.694 4.125-8.25 4.125S3.75 8.653 3.75 6.375m16.5 0c0-2.278-3.694-4.125-8.25-4.125S3.75 4.097 3.75 6.375m16.5 0v11.25c0 2.278-3.694 4.125-8.25 4.125s-8.25-1.847-8.25-4.125V6.375m16.5 0v3.75m-16.5-3.75v3.75m16.5 0v3.75C20.25 16.153 16.556 18 12 18s-8.25-1.847-8.25-4.125v-3.75m16.5 0c0 2.278-3.694 4.125-8.25 4.125s-8.25-1.847-8.25-4.125" />
      </svg>
    ),
    title: '企业知识库管理',
    desc: '统一沉淀企业产品资料、案例、图库，AI 生成文章时自动引用企业专属内容，打造品牌一致性的高质量素材。',
    tags: ['知识沉淀', '图库管理', '智能引用'],
  },
  {
    icon: (
      <svg viewBox="0 0 24 24" fill="none" className="w-6 h-6" stroke="currentColor" strokeWidth="1.5">
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 21a9.004 9.004 0 0 0 8.716-6.747M12 21a9.004 9.004 0 0 1-8.716-6.747M12 21c2.485 0 4.5-4.03 4.5-9S14.485 3 12 3m0 18c-2.485 0-4.5-4.03-4.5-9S9.515 3 12 3m0 0a8.997 8.997 0 0 1 7.843 4.582M12 3a8.997 8.997 0 0 0-7.843 4.582m15.686 0A11.953 11.953 0 0 1 12 10.5c-2.998 0-5.74-1.1-7.843-2.918m15.686 0A8.959 8.959 0 0 1 21 12c0 .778-.099 1.533-.284 2.253m0 0A17.919 17.919 0 0 1 12 16.5a17.92 17.92 0 0 1-8.716-2.247m0 0A9.015 9.015 0 0 1 3 12c0-.778.099-1.533.284-2.253m0 0a11.952 11.952 0 0 1 7.716-2.747" />
      </svg>
    ),
    title: '多平台智能发布',
    desc: '通过浏览器插件协同，一键分发至知乎、今日头条、小红书、搜狐、百家号、CSDN，全程本地化操作，账号安全无忧。',
    tags: ['6大平台', '插件协同', '安全发布'],
  },
  {
    icon: (
      <svg viewBox="0 0 24 24" fill="none" className="w-6 h-6" stroke="currentColor" strokeWidth="1.5">
        <path strokeLinecap="round" strokeLinejoin="round" d="M3 13.125C3 12.504 3.504 12 4.125 12h2.25c.621 0 1.125.504 1.125 1.125v6.75C7.5 20.496 6.996 21 6.375 21h-2.25A1.125 1.125 0 0 1 3 19.875v-6.75ZM9.75 8.625c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125v11.25c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 0 1-1.125-1.125V8.625ZM16.5 4.125c0-.621.504-1.125 1.125-1.125h2.25C20.496 3 21 3.504 21 4.125v15.75c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 0 1-1.125-1.125V4.125Z" />
      </svg>
    ),
    title: 'AI 引用监测',
    desc: '实时追踪内容在 DeepSeek、豆包、通义、Kimi 等主流大模型中的引用情况，量化 GEO 效果，持续优化策略。',
    tags: ['8大模型监测', '引用位置追踪', '优化建议'],
  },
  {
    icon: (
      <svg viewBox="0 0 24 24" fill="none" className="w-6 h-6" stroke="currentColor" strokeWidth="1.5">
        <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75 11.25 15 15 9.75m-3-7.036A11.959 11.959 0 0 1 3.598 6 11.99 11.99 0 0 0 3 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285Z" />
      </svg>
    ),
    title: '内容质检系统',
    desc: '自动化质量检测，评估文章的 GEO 友好度、E-E-A-T 权威性、关键词密度，确保每篇内容达到 AI 收录标准。',
    tags: ['质量评分', 'GEO 合规', '自动过滤'],
  },
];

const WORKFLOW_STEPS = [
  { num: '01', title: '设置转化目标', desc: '填写企业信息、官网、产品介绍，AI 生成内容时自动嵌入转化引导。' },
  { num: '02', title: '关键词蒸馏', desc: '输入核心关键词，AI 分析用户意图，批量生成真实提问场景。' },
  { num: '03', title: '批量生成文章', desc: '一键触发，AI 融合知识库与 GEO 规范，批量生产高质量文章。' },
  { num: '04', title: '质检与审核', desc: '自动质检评分，人工确认后进入发布队列，保障内容安全。' },
  { num: '05', title: '多平台发布', desc: '插件协同分发至 6 大平台，内容自动复制，粘贴即发布。' },
  { num: '06', title: '监测与优化', desc: '追踪 AI 引用数据，分析趋势，持续迭代关键词与内容策略。' },
];

const PRICING = [
  {
    name: '基础版',
    price: '¥99',
    period: '/月',
    tag: '入门首选',
    desc: '轻松开启 GEO 之路',
    cta: '立即开始',
    features: ['每月生成文章 10 篇', '关键词蒸馏 5 个', '平台账号 5 个', '每月发布 10 篇', '存储空间 20MB'],
  },
  {
    name: 'Plus',
    price: '¥199',
    period: '/月',
    tag: '最受欢迎',
    desc: '个人创作者与小团队首选',
    cta: '立即升级',
    highlight: true,
    features: ['每月生成文章 100 篇', '关键词蒸馏 50 个', '平台账号不限', '每月发布 100 篇', '存储空间 50MB'],
  },
  {
    name: 'Pro',
    price: '¥299',
    period: '/月',
    tag: '运营必备',
    desc: '专业内容团队标配方案',
    cta: '立即升级',
    features: ['每月生成文章 300 篇', '关键词蒸馏 200 个', '平台账号不限', '每月发布 300 篇', '存储空间 100MB'],
  },
];

export default function Home() {
  const router = useRouter();
  const [scrolled, setScrolled] = useState(false);
  const [ready, setReady] = useState(false);
  const [selectedPlan, setSelectedPlan] = useState<string | null>(null);

  useEffect(() => {
    const token = localStorage.getItem('accessToken');
    if (token) {
      router.replace('/dashboard');
      return;
    }
    setReady(true);
    const onScroll = () => setScrolled(window.scrollY > 20);
    window.addEventListener('scroll', onScroll);
    return () => window.removeEventListener('scroll', onScroll);
  }, [router]);

  if (!ready) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-card">
        <div className="w-5 h-5 rounded-full border-2 border-foreground border-t-transparent animate-spin" />
      </div>
    );
  }

  return (
    <div id="top" className="min-h-screen bg-card text-foreground antialiased">

      {/* ── Navbar ── */}
      <header className={`fixed top-0 left-0 right-0 z-50 transition-all duration-300 border-b ${scrolled ? 'bg-card/95 backdrop-blur-md border-border' : 'bg-transparent border-transparent'}`}>
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          <a href="#top" className="flex items-center gap-2.5 cursor-pointer" aria-label="回到首页顶部">
            <div className="w-8 h-8 rounded-lg bg-foreground text-background flex items-center justify-center">
              <svg viewBox="0 0 24 24" fill="none" className="w-4 h-4" stroke="white" strokeWidth="2">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"/>
              </svg>
            </div>
            <span className="font-bold text-foreground text-lg tracking-tight">GEO<span className="text-foreground">优化</span></span>
          </a>
          <nav className="hidden md:flex items-center gap-8">
            {NAV_LINKS.map((l) => (
              <a key={l.href} href={l.href} className="text-sm text-muted-foreground hover:text-foreground transition-colors cursor-pointer">{l.label}</a>
            ))}
          </nav>
          <div className="flex items-center gap-3">
            <Link href="/login" className="text-sm text-muted-foreground hover:text-foreground transition-colors cursor-pointer">登录</Link>
            <Link href="/login" className="px-4 py-2 text-sm font-medium bg-foreground text-background rounded-lg hover:bg-foreground/90 transition-colors cursor-pointer">
              免费开始
            </Link>
          </div>
        </div>
      </header>

      {/* ── Hero ── */}
      <section className="relative pt-32 pb-24 px-6 overflow-hidden">
        <div className="absolute inset-0 -z-10">
          <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[900px] h-[600px] bg-gradient-to-b from-muted to-transparent rounded-full opacity-60" />
          <div className="absolute top-40 left-1/4 w-64 h-64 bg-muted rounded-full blur-3xl opacity-30" />
          <div className="absolute top-20 right-1/4 w-48 h-48 bg-muted rounded-full blur-3xl opacity-40" />
        </div>
        <div className="max-w-5xl mx-auto text-center">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 bg-muted border border-border rounded-full text-xs text-foreground font-medium mb-8">
            <span className="w-1.5 h-1.5 bg-muted0 rounded-full animate-pulse" />
            基于普林斯顿大学 GEO 研究方法论 · 现已支持 8 大主流 AI 引擎
          </div>
          <h1 className="text-5xl md:text-6xl font-bold tracking-tight text-foreground leading-tight mb-6">
            让品牌在 AI 时代<br />
            <span className="text-foreground">被主动推荐</span>
          </h1>
          <p className="text-xl text-muted-foreground max-w-2xl mx-auto mb-10 leading-relaxed">
            GEO 优化 SaaS 系统，从关键词分析到内容生成，从质量审核到多平台发布，
            一站式提升品牌在 DeepSeek、豆包、通义等 AI 引擎中的引用率。
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
            <Link href="/login" className="px-8 py-3.5 bg-foreground text-background font-medium rounded-lg hover:bg-foreground/90 transition-all cursor-pointer text-sm">
              免费开始使用 →
            </Link>
            <a href="#workflow" className="px-8 py-3.5 border border-border text-foreground font-medium rounded-lg hover:bg-muted transition-all cursor-pointer text-sm">
              查看工作流程
            </a>
          </div>
          <p className="mt-5 text-xs text-muted-foreground">无需信用卡 · 免费版永久可用 · 3 分钟完成配置</p>
        </div>

        {/* Stats */}
        <div className="max-w-4xl mx-auto mt-20 grid grid-cols-2 md:grid-cols-4 gap-6">
          {STATS.map((s) => (
            <div key={s.label} className="text-center">
              <div className="text-3xl font-bold text-foreground">{s.value}</div>
              <div className="text-sm font-medium text-foreground mt-1">{s.label}</div>
              <div className="text-xs text-muted-foreground mt-0.5">{s.sub}</div>
            </div>
          ))}
        </div>
      </section>

      {/* ── Features ── */}
      <section id="features" className="py-24 px-6 bg-muted/50">
        <div className="max-w-6xl mx-auto">
          <div className="text-center mb-16">
            <h2 className="text-3xl font-bold text-foreground mb-4">全流程 GEO 优化能力</h2>
            <p className="text-muted-foreground max-w-xl mx-auto">从关键词到引用监测，六大核心模块无缝衔接，构建品牌 AI 曝光的完整闭环</p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {FEATURES.map((f) => (
              <div key={f.title} className="bg-card rounded-lg p-6 border border-border hover:border-border hover:shadow-md transition-all duration-200 cursor-default group">
                <div className="w-11 h-11 rounded-lg bg-muted flex items-center justify-center text-foreground mb-4 group-hover:bg-muted transition-colors">
                  {f.icon}
                </div>
                <h3 className="font-semibold text-foreground mb-2">{f.title}</h3>
                <p className="text-sm text-muted-foreground leading-relaxed mb-4">{f.desc}</p>
                <div className="flex flex-wrap gap-2">
                  {f.tags.map((t) => (
                    <span key={t} className="text-xs px-2.5 py-1 bg-muted text-muted-foreground rounded-full border border-border">{t}</span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Advantages ── */}
      <section id="advantages" className="py-24 px-6">
        <div className="max-w-6xl mx-auto">
          <div className="text-center mb-16">
            <h2 className="text-3xl font-bold text-foreground mb-4">为什么选择 GEO 优化系统？</h2>
            <p className="text-muted-foreground">专为中国市场 AI 搜索生态设计，精准适配主流大模型的内容偏好</p>
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-center">
            <div className="space-y-5">
              {[
                {
                  icon: (
                    <svg viewBox="0 0 24 24" fill="none" className="w-5 h-5" stroke="currentColor" strokeWidth="1.5">
                      <path strokeLinecap="round" strokeLinejoin="round" d="m3.75 13.5 10.5-11.25L12 10.5h8.25L9.75 21.75 12 13.5H3.75Z" />
                    </svg>
                  ),
                  title: '10 倍效率提升',
                  desc: '1 人完成 10 人的 GEO 内容工作，从关键词研究到文章发布全自动化，大幅节省人力成本。',
                },
                {
                  icon: (
                    <svg viewBox="0 0 24 24" fill="none" className="w-5 h-5" stroke="currentColor" strokeWidth="1.5">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M7.864 4.243A7.5 7.5 0 0 1 19.5 10.5c0 2.92-.556 5.709-1.568 8.268M5.742 6.364A7.465 7.465 0 0 0 4.5 10.5a7.464 7.464 0 0 1-1.15 3.993m1.989 3.559A11.209 11.209 0 0 0 8.25 10.5a3.75 3.75 0 1 1 7.5 0c0 .527-.021 1.049-.064 1.565M12 10.5a14.94 14.94 0 0 1-3.6 9.75m6.633-4.596a18.666 18.666 0 0 1-2.485 5.33" />
                    </svg>
                  ),
                  title: '精准 AI 引擎适配',
                  desc: '针对 DeepSeek、豆包、通义千问等国内主流大模型的检索逻辑优化，不是通用 SEO，而是专为 GEO 打造。',
                },
                {
                  icon: (
                    <svg viewBox="0 0 24 24" fill="none" className="w-5 h-5" stroke="currentColor" strokeWidth="1.5">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M16.5 10.5V6.75a4.5 4.5 0 1 0-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 0 0 2.25-2.25v-6.75a2.25 2.25 0 0 0-2.25-2.25H6.75a2.25 2.25 0 0 0-2.25 2.25v6.75a2.25 2.25 0 0 0 2.25 2.25Z" />
                    </svg>
                  ),
                  title: '账号安全无风险',
                  desc: '通过浏览器插件在本地执行发布，无需上传账号密码，完全规避平台风控风险，账号数据 100% 由你掌控。',
                },
                {
                  icon: (
                    <svg viewBox="0 0 24 24" fill="none" className="w-5 h-5" stroke="currentColor" strokeWidth="1.5">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M3 13.125C3 12.504 3.504 12 4.125 12h2.25c.621 0 1.125.504 1.125 1.125v6.75C7.5 20.496 6.996 21 6.375 21h-2.25A1.125 1.125 0 0 1 3 19.875v-6.75ZM9.75 8.625c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125v11.25c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 0 1-1.125-1.125V8.625ZM16.5 4.125c0-.621.504-1.125 1.125-1.125h2.25C20.496 3 21 3.504 21 4.125v15.75c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 0 1-1.125-1.125V4.125Z" />
                    </svg>
                  ),
                  title: '可量化的 GEO 效果',
                  desc: '实时监测 8 大 AI 模型的引用数据，用数字说话，持续优化内容策略，ROI 清晰可见。',
                },
              ].map((item) => (
                <div key={item.title} className="flex gap-4 p-5 rounded-lg border border-border hover:border-border hover:bg-muted/30 transition-all duration-200 cursor-default">
                  <div className="w-10 h-10 rounded-lg bg-muted flex items-center justify-center text-foreground flex-shrink-0">
                    {item.icon}
                  </div>
                  <div>
                    <h3 className="font-semibold text-foreground mb-1">{item.title}</h3>
                    <p className="text-sm text-muted-foreground leading-relaxed">{item.desc}</p>
                  </div>
                </div>
              ))}
            </div>
            <div className="bg-foreground text-background rounded-lg p-8 text-background">
              <h3 className="text-xl font-bold mb-6">支持的 AI 引擎</h3>
              <div className="grid grid-cols-2 gap-3">
                {[
                  { name: 'DeepSeek', tag: '深度求索' },
                  { name: '豆包', tag: '字节跳动' },
                  { name: '通义千问', tag: '阿里云' },
                  { name: '文心一言', tag: '百度' },
                  { name: 'Kimi', tag: 'Moonshot' },
                  { name: '智谱清言', tag: '智谱AI' },
                  { name: '讯飞星火', tag: '科大讯飞' },
                  { name: '腾讯混元', tag: '腾讯云' },
                ].map((m) => (
                  <div key={m.name} className="flex items-center gap-2.5 bg-card/10 rounded-lg px-3 py-2.5">
                    <div className="w-2 h-2 rounded-full bg-emerald-500 flex-shrink-0" />
                    <div>
                      <div className="text-sm font-medium">{m.name}</div>
                      <div className="text-xs text-background/60">{m.tag}</div>
                    </div>
                  </div>
                ))}
              </div>
              <div className="mt-6 pt-6 border-t border-white/20">
                <div className="text-sm text-background/80">支持平台发布</div>
                <div className="flex flex-wrap gap-2 mt-3">
                  {['知乎', '今日头条', '小红书', '搜狐号', '百家号', 'CSDN'].map((p) => (
                    <span key={p} className="text-xs px-2.5 py-1 bg-card/15 rounded-full">{p}</span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── Workflow ── */}
      <section id="workflow" className="py-24 px-6 bg-muted/50">
        <div className="max-w-5xl mx-auto">
          <div className="text-center mb-16">
            <h2 className="text-3xl font-bold text-foreground mb-4">六步完成 GEO 全链路</h2>
            <p className="text-muted-foreground">从零开始到品牌被 AI 引用，最快 3 分钟完成第一篇文章</p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {WORKFLOW_STEPS.map((step, i) => (
              <div key={step.num} className="relative bg-card rounded-lg p-6 border border-border hover:border-border hover:shadow-sm transition-all duration-200 cursor-default">
                <div className="flex items-center gap-3 mb-3">
                  <span className="text-xs font-mono font-bold text-foreground/80 bg-muted px-2 py-0.5 rounded">{step.num}</span>
                  <h3 className="font-semibold text-foreground text-sm">{step.title}</h3>
                </div>
                <p className="text-sm text-muted-foreground leading-relaxed">{step.desc}</p>
                {i < WORKFLOW_STEPS.length - 1 && (
                  <div className="hidden lg:block absolute top-1/2 -right-2.5 w-5 h-px bg-muted/50" />
                )}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Pricing ── */}
      <section id="pricing" className="py-24 px-6">
        <div className="max-w-5xl mx-auto">
          <div className="text-center mb-16">
            <h2 className="text-3xl font-bold text-foreground mb-4">灵活的使用方案</h2>
            <p className="text-muted-foreground">从个人到团队，找到适合你的方案</p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-stretch">
            {PRICING.map((plan) => {
              const active = selectedPlan === plan.name;
              return (
                <div
                  key={plan.name}
                  onClick={() => setSelectedPlan(active ? null : plan.name)}
                  className={`relative rounded-lg p-7 flex flex-col cursor-pointer transition-all duration-200 select-none
                    ${active
                      ? 'bg-foreground text-background border border-foreground'
                      : 'bg-card border border-border hover:border-foreground/20 hover:shadow-sm'
                    }`}
                >
                  <div className={`inline-flex self-start px-2.5 py-1 rounded-full text-xs font-medium mb-4 transition-colors
                    ${active ? 'bg-card/20 text-background' : 'bg-muted/80 text-muted-foreground'}`}>
                    {plan.tag}
                  </div>
                  <h3 className={`text-xl font-bold mb-1 ${active ? 'text-background' : 'text-foreground'}`}>{plan.name}</h3>
                  <p className={`text-sm mb-5 ${active ? 'text-muted-foreground' : 'text-muted-foreground'}`}>{plan.desc}</p>
                  <div className="flex items-baseline gap-1 mb-6">
                    <span className={`text-4xl font-bold ${active ? 'text-background' : 'text-foreground'}`}>{plan.price}</span>
                    <span className={`text-sm ${active ? 'text-muted-foreground' : 'text-muted-foreground'}`}>{plan.period}</span>
                  </div>
                  <Link
                    href="/login"
                    onClick={(e) => e.stopPropagation()}
                    className={`w-full py-2.5 rounded-lg text-sm font-medium text-center transition-colors mb-7 block
                      ${active
                        ? 'bg-card text-foreground hover:bg-muted'
                        : 'border border-border text-muted-foreground hover:border-border hover:text-foreground'
                      }`}
                  >
                    {plan.cta}
                  </Link>
                  <ul className="space-y-3 flex-1">
                    {plan.features.map((f) => (
                      <li key={f} className="flex items-center gap-2.5 text-sm">
                        <svg viewBox="0 0 16 16" fill="currentColor" className={`w-4 h-4 flex-shrink-0 ${active ? 'text-muted-foreground' : 'text-muted-foreground/60'}`}>
                          <path fillRule="evenodd" d="M12.416 3.376a.75.75 0 0 1 .208 1.04l-5 7.5a.75.75 0 0 1-1.154.114l-3-3a.75.75 0 0 1 1.06-1.06l2.353 2.353 4.493-6.74a.75.75 0 0 1 1.04-.207Z" clipRule="evenodd" />
                        </svg>
                        <span className={active ? 'text-muted-foreground' : 'text-muted-foreground'}>{f}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ── CTA ── */}
      <section className="py-24 px-6">
        <div className="max-w-3xl mx-auto text-center">
          <div className="bg-foreground text-background rounded-lg p-12 text-background">
            <h2 className="text-3xl font-bold mb-4">立即开始你的 GEO 之旅</h2>
            <p className="text-muted-foreground mb-8 text-lg">免费版永久可用，无需绑定信用卡，3 分钟完成第一篇 AI 优化文章</p>
            <Link href="/login" className="inline-flex items-center gap-2 px-8 py-3.5 bg-card text-foreground font-semibold rounded-lg hover:bg-muted transition-colors cursor-pointer border border-transparent hover:border-border">
              免费开始使用
              <svg viewBox="0 0 20 20" fill="currentColor" className="w-4 h-4">
                <path fillRule="evenodd" d="M3 10a.75.75 0 0 1 .75-.75h10.638L10.23 5.29a.75.75 0 1 1 1.04-1.08l5.5 5.25a.75.75 0 0 1 0 1.08l-5.5 5.25a.75.75 0 1 1-1.04-1.08l4.158-3.96H3.75A.75.75 0 0 1 3 10Z" clipRule="evenodd" />
              </svg>
            </Link>
            <p className="mt-4 text-xs text-muted-foreground">已有超过 1,000+ 企业使用 GEO 优化系统提升 AI 曝光</p>
          </div>
        </div>
      </section>

      {/* ── Footer ── */}
      <footer className="py-10 px-6 border-t border-border">
        <div className="max-w-6xl mx-auto flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <div className="w-6 h-6 rounded bg-foreground text-background flex items-center justify-center">
              <svg viewBox="0 0 24 24" fill="none" className="w-3.5 h-3.5" stroke="white" strokeWidth="2">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"/>
              </svg>
            </div>
            <span className="text-sm font-semibold text-foreground">GEO 优化 SaaS</span>
          </div>
          <p className="text-xs text-muted-foreground">© 2026 GEO 优化系统. 让品牌在 AI 时代被主动推荐。</p>
          <div className="flex gap-5">
            <Link href="/login" className="text-xs text-muted-foreground hover:text-muted-foreground transition-colors cursor-pointer">登录</Link>
            <Link href="/login" className="text-xs text-muted-foreground hover:text-muted-foreground transition-colors cursor-pointer">注册</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
