'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import LoginModal from '@/components/LoginModal';

const NAV_LINKS = [
  { label: '核心功能', href: '#features' },
  { label: '工作流程', href: '#workflow' },
  { label: '价格方案', href: '#pricing' },
];

const STATS = [
  { value: '8+', label: '国产大模型', sub: 'DeepSeek · 豆包 · 通义等' },
  { value: '6', label: '发布平台', sub: '知乎 · 头条 · 小红书等' },
  { value: '3min', label: '生成一篇文章', sub: '从关键词到发布就绪' },
  { value: '3级', label: '引用强度分层', sub: '强 / 中 / 弱精准量化' },
];

const FEATURES = [
  {
    num: '01',
    title: '智能关键词蒸馏',
    desc: '三层关键词体系（行业词→中长词→长尾词），AI 分析用户意图生成真实提问场景，支持精准锚定与泛化探索两种蒸馏模式。',
    tags: ['三层关键词体系', '意图分析', '两种模式'],
    accent: '#9ecfee',
    accentBg: 'rgba(158,207,238,0.07)',
    accentBorder: 'rgba(158,207,238,0.15)',
  },
  {
    num: '02',
    title: 'AI 内容生成引擎',
    desc: '8 家国产大模型自由切换，基于向量知识库 RAG 精准引用企业资料，内置 GEO 指令模板，批量产出 Schema.org 结构化文章。',
    tags: ['8 模型切换', 'RAG 知识库', 'Schema.org'],
    accent: '#b8cce8',
    accentBg: 'rgba(184,204,232,0.07)',
    accentBorder: 'rgba(184,204,232,0.15)',
  },
  {
    num: '03',
    title: '向量知识库 RAG',
    desc: '上传产品文档、案例、图库，经 Qdrant 向量化存储，内容生成时自动召回最相关企业资料，消除 AI 幻觉，确保品牌信息准确。',
    tags: ['Qdrant 向量检索', '幻觉消除', '品牌一致性'],
    accent: '#8ecfb8',
    accentBg: 'rgba(142,207,184,0.07)',
    accentBorder: 'rgba(142,207,184,0.15)',
  },
  {
    num: '04',
    title: '多平台智能发布',
    desc: '浏览器插件在本地执行发布，覆盖知乎、今日头条、小红书、搜狐、百家号、CSDN，账号密码不离本地，零风控风险。安装后自动配对，无需手动配置。',
    tags: ['6 大平台', '安装即配对', '零风控风险'],
    accent: '#d4b89a',
    accentBg: 'rgba(212,184,154,0.07)',
    accentBorder: 'rgba(212,184,154,0.15)',
  },
  {
    num: '05',
    title: 'AI 引用强度监测',
    desc: '定期向 DeepSeek、豆包、通义、Kimi 等 8 大模型发起真实提问，检测品牌内容是否被引用，区分强/中/弱三级引用强度与引用位置。',
    tags: ['8 大模型检测', '强/中/弱三级', '引用位置追踪'],
    accent: '#d4c48a',
    accentBg: 'rgba(212,196,138,0.07)',
    accentBorder: 'rgba(212,196,138,0.15)',
  },
  {
    num: '06',
    title: '质检 & GEO 诊断',
    desc: '发布前自动评分：原创性 ≥80、无敏感词、GEO 适配度三项通过方可入队。支持对任意 URL 或文本进行 GEO 适配度深度诊断。',
    tags: ['三项自动评分', 'PASS/FAIL 判定', 'URL/文本诊断'],
    accent: '#c4aed4',
    accentBg: 'rgba(196,174,212,0.07)',
    accentBorder: 'rgba(196,174,212,0.15)',
  },
];

const WORKFLOW_STEPS = [
  { num: '01', title: '配置企业与产品', desc: '填写企业信息、产品线、官网，上传知识库文档，AI 写作时自动调用专属品牌资料。' },
  { num: '02', title: '关键词蒸馏选题', desc: '输入核心关键词，AI 生成三层词库与真实提问场景，一键批量创建内容选题。' },
  { num: '03', title: 'AI 批量生成文章', desc: '切换 8 家国产大模型，RAG 知识库召回，套用 GEO 指令模板，批量产出结构化文章。' },
  { num: '04', title: '自动质检入队', desc: '系统对原创性、敏感词、GEO 适配度三项评分，PASS 后进入发布队列，无需逐篇人工审核。' },
  { num: '05', title: '「直见通」插件发布', desc: '安装浏览器插件后自动配对，一键将内容推送至知乎、头条、小红书等 6 大平台，账号密码全程不离本地。' },
  { num: '06', title: 'AI 引用监测迭代', desc: '系统定期向 8 大模型发起真实提问，量化品牌引用强度与位置，驱动关键词与内容持续迭代。' },
];

// 首页套餐与后端 planType 的映射
const PRICING_PLAN_TYPE: Record<string, string> = {
  '基础版': 'BASIC',
  '专业版': 'PRO',
  '旗舰版': 'ULTIMATE',
};

const FREE_PLAN = {
  name: '免费试用',
  tag: '永久免费',
  desc: '无需信用卡，注册即用',
  features: [
    '文章生成 2 篇/月',
    '关键词蒸馏 1 次/月',
    '内容发布 2 次/月',
    '存储 100 MB',
    '内容质检（原创性/敏感词/GEO）',
  ],
};

const PRICING = [
  {
    name: '基础版',
    price: '¥399',
    priceYear: '¥299',
    period: '/月',
    tag: '小微企业首选',
    desc: '完整核心流程，快速起步',
    cta: '立即开始',
    highlight: false,
    features: [
      '文章生成 20 篇/月',
      '关键词蒸馏 10 次/月',
      '内容发布 60 次/月',
      '批量生成（最多 5 篇/批）',
      '一键流水线',
      '引用监测（每 24 小时）+ 强/中/弱分级',
      'GEO 评分（总分 + 等级）',
      '存储 500 MB',
      '1 个操作员席位',
    ],
    missing: ['高级引用分析', 'GEO 评分扣分明细', 'URL/文本 GEO 诊断', 'API 接入'],
  },
  {
    name: '专业版',
    price: '¥999',
    priceYear: '¥799',
    period: '/月',
    tag: '成长型企业',
    desc: '基础版全部功能，加上深度分析',
    cta: '立即开始',
    highlight: true,
    features: [
      '文章生成 60 篇/月',
      '关键词蒸馏 30 次/月',
      '内容发布 180 次/月',
      '批量生成（最多 20 篇/批）',
      '一键流水线',
      '引用监测（每 6 小时）+ 强/中/弱分级',
      '高级引用分析 + 效果归因时间轴',
      '72h 提醒监测',
      'GEO 评分完整版（含扣分明细）',
      'URL/文本 GEO 诊断（10 次/月）',
      '收录+引用一体化看板',
      '存储 2 GB',
      '3 个操作员席位',
    ],
    missing: ['72h 自动监测', 'API 接入', '白标定制'],
  },
  {
    name: '旗舰版',
    price: '¥2,999',
    priceYear: '¥2,499',
    period: '/月',
    tag: '大客户/代理商',
    desc: '专业版全部功能，加上自动化与定制扩展',
    cta: '立即开始',
    highlight: false,
    features: [
      '文章生成 300 篇/月',
      '关键词蒸馏 150 次/月',
      '内容发布 900 次/月',
      '批量生成（不限篇数）',
      '一键流水线',
      '引用监测（每 2 小时）+ 72h 自动',
      '高级引用分析 + 效果归因 + 强/中/弱分级',
      'GEO 评分 + URL/文本诊断（不限次）',
      '收录+引用一体化看板',
      'API 接入（1 万次/月）',
      '白标定制',
      '存储 10 GB',
      '10 个操作员席位',
    ],
    missing: [],
  },
];

const AI_ENGINES = [
  { name: 'DeepSeek', tag: '深度求索', color: '#9ecfee' },
  { name: '豆包', tag: '字节跳动', color: '#b8cce8' },
  { name: '通义千问', tag: '阿里云', color: '#8ecfb8' },
  { name: '文心一言', tag: '百度', color: '#d4b89a' },
  { name: 'Kimi', tag: 'Moonshot AI', color: '#d4c48a' },
  { name: '智谱清言', tag: '智谱 AI', color: '#c4aed4' },
  { name: '讯飞星火', tag: '科大讯飞', color: '#8ec8d8' },
  { name: '腾讯混元', tag: '腾讯云', color: '#9ecfb8' },
];

const PLATFORMS = ['知乎', '今日头条', '小红书', '搜狐号', '百家号', 'CSDN'];

export default function Home() {
  const router = useRouter();
  const [scrolled, setScrolled] = useState(false);
  const [visible, setVisible] = useState<Record<string, boolean>>({});
  const [showDashboardBtn, setShowDashboardBtn] = useState(false);
  const [showLoginModal, setShowLoginModal] = useState(false);
  const [billingYear, setBillingYear] = useState(false);

  const sectionRefs = useRef<Record<string, HTMLElement | null>>({});
  const setRef = useCallback((id: string) => (el: HTMLElement | null) => {
    sectionRefs.current[id] = el;
  }, []);

  useEffect(() => {
    const token = localStorage.getItem('accessToken');
    const fromDashboard = new URLSearchParams(window.location.search).get('from') === 'dashboard';
    if (token) {
      if (fromDashboard) setShowDashboardBtn(true);
      else { router.replace('/dashboard'); return; }
    }

    setVisible(v => ({ ...v, hero: true }));
    const onScroll = () => setScrolled(window.scrollY > 20);
    window.addEventListener('scroll', onScroll);

    const ids = ['features', 'workflow', 'pricing', 'cta', 'engines'];
    const observers: IntersectionObserver[] = [];
    ids.forEach(id => {
      const el = sectionRefs.current[id];
      if (!el) return;
      const obs = new IntersectionObserver(
        ([e]) => { if (e.isIntersecting) { setVisible(v => ({ ...v, [id]: true })); obs.disconnect(); } },
        { threshold: 0, rootMargin: '0px 0px -60px 0px' }
      );
      obs.observe(el);
      observers.push(obs);
    });

    return () => { window.removeEventListener('scroll', onScroll); observers.forEach(o => o.disconnect()); };
  }, [router]);

  const v = visible;

  return (
    <div id="top" className="min-h-screen antialiased" style={{ background: '#0d0d0d', color: '#f0f0f0' }}>
      <style>{`
        html { scroll-behavior: smooth; }

        @keyframes fadeUp {
          from { opacity: 0; transform: translateY(24px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        @keyframes scaleIn {
          from { opacity: 0; transform: scale(0.95); }
          to   { opacity: 1; transform: scale(1); }
        }
        @keyframes shimmer {
          0%   { background-position: -200% center; }
          100% { background-position:  200% center; }
        }
        @keyframes float {
          0%, 100% { transform: translateY(0); }
          50%       { transform: translateY(-10px); }
        }
        @keyframes pulse-dot {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.4; }
        }

        .anim-up   { animation: fadeUp   0.6s cubic-bezier(0.22,1,0.36,1) both; }
        .anim-in   { animation: scaleIn  0.55s cubic-bezier(0.22,1,0.36,1) both; }
        .d1 { animation-delay: 0.06s; } .d2 { animation-delay: 0.12s; }
        .d3 { animation-delay: 0.18s; } .d4 { animation-delay: 0.24s; }
        .d5 { animation-delay: 0.30s; } .d6 { animation-delay: 0.36s; }

        .shimmer-text {
          background: linear-gradient(100deg, #ffffff 0%, #999 40%, #ffffff 60%, #999 100%);
          background-size: 200% auto;
          -webkit-background-clip: text;
          -webkit-text-fill-color: transparent;
          background-clip: text;
          animation: shimmer 4s linear infinite;
        }

        .accent-text {
          background: linear-gradient(135deg, #3ec6d8 0%, #7ee8f5 55%, #d8f6fa 100%);
          -webkit-background-clip: text;
          -webkit-text-fill-color: transparent;
          background-clip: text;
        }

        .primary-btn {
          background: #3ec6d8;
          color: #0d0d0d;
          font-weight: 600;
          transition: background 0.2s, transform 0.15s, box-shadow 0.2s;
        }
        .primary-btn:hover {
          background: #5dd1e1;
          transform: translateY(-1px);
          box-shadow: 0 8px 24px rgba(62,198,216,0.28);
        }
        .primary-btn:active { transform: translateY(0); }

        .ghost-btn {
          border: 1px solid rgba(255,255,255,0.15);
          color: rgba(255,255,255,0.7);
          transition: border-color 0.2s, color 0.2s, background 0.2s;
        }
        .ghost-btn:hover {
          border-color: rgba(255,255,255,0.35);
          color: #ffffff;
          background: rgba(255,255,255,0.04);
        }

        .card {
          background: rgba(255,255,255,0.03);
          border: 1px solid rgba(255,255,255,0.08);
          transition: border-color 0.2s, transform 0.2s, box-shadow 0.2s;
        }
        .card:hover {
          border-color: rgba(255,255,255,0.16);
          transform: translateY(-2px);
          box-shadow: 0 12px 32px rgba(0,0,0,0.4);
        }

        .highlight-card {
          background: rgba(255,255,255,0.05);
          border: 1px solid rgba(255,255,255,0.2);
          box-shadow: 0 0 0 1px rgba(255,255,255,0.06), 0 20px 48px rgba(0,0,0,0.5);
        }

        .dot-pulse { animation: pulse-dot 2s ease-in-out infinite; }

        .divider { border-top: 1px solid rgba(255,255,255,0.06); }

        @media (prefers-reduced-motion: reduce) {
          *, *::before, *::after { animation: none !important; transition: none !important; }
        }
      `}</style>

      {/* ── Navbar ── */}
      <header
        className="fixed top-0 left-0 right-0 z-50 transition-all duration-300"
        style={{
          background: scrolled ? 'rgba(13,13,13,0.9)' : 'transparent',
          backdropFilter: scrolled ? 'blur(20px)' : 'none',
          borderBottom: scrolled ? '1px solid rgba(255,255,255,0.07)' : '1px solid transparent',
        }}
      >
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          <a href="#top" className="flex items-center gap-2.5 cursor-pointer">
            <div className="w-7 h-7 rounded-md flex items-center justify-center" style={{ background: '#ffffff' }}>
              <svg viewBox="0 0 24 24" fill="none" className="w-4 h-4" stroke="#0d0d0d" strokeWidth="2.5">
                <path strokeLinecap="round" strokeLinejoin="round" d="M9.663 17h4.673M12 3v1m6.364 1.636-.707.707M21 12h-1M4 12H3m3.343-5.657-.707-.707m2.828 9.9a5 5 0 1 1 7.072 0l-.548.547A3.374 3.374 0 0 0 14 18.469V19a2 2 0 1 1-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
              </svg>
            </div>
            <span className="font-bold text-base tracking-tight text-white">智荐通</span>
            <span className="text-[10px] font-medium px-1.5 py-0.5 rounded" style={{ background: 'rgba(255,255,255,0.1)', color: 'rgba(255,255,255,0.5)' }}>GEO</span>
          </a>

          <nav className="hidden md:flex items-center gap-8">
            {NAV_LINKS.map(l => (
              <a key={l.href} href={l.href} className="text-sm transition-colors duration-200 cursor-pointer hover:text-white" style={{ color: 'rgba(255,255,255,0.45)' }}>{l.label}</a>
            ))}
          </nav>

          <div className="flex items-center gap-3">
            {showDashboardBtn ? (
              <Link href="/dashboard" className="primary-btn px-4 py-2 rounded-lg text-sm cursor-pointer">进入工作台</Link>
            ) : (
              <>
                <button onClick={() => setShowLoginModal(true)} className="text-sm cursor-pointer hover:text-white transition-colors" style={{ color: 'rgba(255,255,255,0.45)', background: 'none', border: 'none', padding: 0 }}>登录</button>
                <button onClick={() => setShowLoginModal(true)} className="primary-btn px-4 py-2 rounded-lg text-sm cursor-pointer" style={{ border: 'none' }}>免费开始</button>
              </>
            )}
          </div>
        </div>
      </header>

      {/* ── Hero ── */}
      <section className="relative pt-36 pb-28 px-6 overflow-hidden">
        {/* subtle grid */}
        <div className="pointer-events-none absolute inset-0 -z-10" style={{
          backgroundImage: 'linear-gradient(rgba(255,255,255,0.025) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,0.025) 1px,transparent 1px)',
          backgroundSize: '72px 72px',
        }} />
        {/* glow */}
        <div className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 w-[800px] h-[400px] -z-10"
          style={{ background: 'radial-gradient(ellipse at top, rgba(62,198,216,0.07) 0%, transparent 60%)' }} />

        <div className="max-w-4xl mx-auto text-center">
          <div className={v.hero ? 'anim-up' : 'invisible'}>
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-medium mb-10"
              style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', color: 'rgba(255,255,255,0.5)' }}>
              <span className="dot-pulse w-1.5 h-1.5 rounded-full inline-block" style={{ background: '#8ecfb8' }} />
              基于普林斯顿大学 GEO 研究方法论 · 支持 8 大国产 AI 引擎
            </div>
          </div>

          <h1 className={`text-5xl md:text-7xl font-black tracking-tight leading-[1.1] mb-6 ${v.hero ? 'anim-up d1' : 'invisible'}`}>
            <span className="text-white">让品牌在</span>{' '}
            <span className="accent-text">AI 时代</span>
            <br />
            <span className="text-white">被主动推荐</span>
          </h1>

          <p className={`text-lg max-w-2xl mx-auto mb-10 leading-relaxed ${v.hero ? 'anim-up d2' : 'invisible'}`} style={{ color: 'rgba(255,255,255,0.42)' }}>
            智荐通是专为中国市场打造的 GEO 平台。关键词蒸馏、RAG 内容生成、自动质检、多平台发布、AI 引用强度监测，
            完整闭环让品牌在 DeepSeek、豆包、通义等 8 大模型中被持续引用。
          </p>

          <div className={`flex flex-col sm:flex-row items-center justify-center gap-3 ${v.hero ? 'anim-up d3' : 'invisible'}`}>
            <button
              onClick={!showDashboardBtn ? () => setShowLoginModal(true) : undefined}
              className={`primary-btn px-8 py-3.5 rounded-xl text-sm ${!showDashboardBtn ? 'cursor-pointer' : 'cursor-default opacity-40'}`}
              style={{ border: 'none' }}
            >
              免费开始使用 →
            </button>
            <a href="#workflow" className="ghost-btn px-8 py-3.5 rounded-xl text-sm cursor-pointer">查看工作流程</a>
          </div>

          <p className={`mt-4 text-xs ${v.hero ? 'anim-up d4' : 'invisible'}`} style={{ color: 'rgba(255,255,255,0.2)' }}>
            免费版永久可用 · 无需信用卡 · 3 分钟完成第一篇文章
          </p>
        </div>

        {/* Stats */}
        <div className={`max-w-3xl mx-auto mt-20 grid grid-cols-2 md:grid-cols-4 gap-px ${v.hero ? 'anim-up d5' : 'invisible'}`}
          style={{ background: 'rgba(255,255,255,0.07)', borderRadius: '12px', overflow: 'hidden' }}>
          {STATS.map(s => (
            <div key={s.label} className="text-center p-6" style={{ background: '#0d0d0d' }}>
              <div className="text-2xl font-black mb-1 shimmer-text">{s.value}</div>
              <div className="text-sm font-medium mb-0.5 text-white">{s.label}</div>
              <div className="text-xs" style={{ color: 'rgba(255,255,255,0.3)' }}>{s.sub}</div>
            </div>
          ))}
        </div>
      </section>

      {/* ── Features ── */}
      <section ref={setRef('features')} id="features" className="py-24 px-6 divider">
        <div className="max-w-6xl mx-auto">
          <div className={`mb-16 ${v.features ? 'anim-up' : 'invisible'}`}>
            <p className="text-xs font-medium tracking-widest uppercase mb-3" style={{ color: 'rgba(255,255,255,0.3)' }}>核心功能</p>
            <h2 className="text-3xl md:text-4xl font-bold text-white">全流程 GEO 优化能力</h2>
            <p className="mt-3 text-base max-w-xl" style={{ color: 'rgba(255,255,255,0.4)' }}>从关键词到引用监测，六大核心模块无缝衔接，构建品牌 AI 曝光的完整闭环</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {FEATURES.map((f, i) => (
              <div key={f.num} className={`card rounded-xl p-6 cursor-default ${v.features ? `anim-up d${Math.min(i + 1, 6)}` : 'invisible'}`}>
                <div className="flex items-center gap-3 mb-4">
                  <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded" style={{ background: f.accentBg, color: f.accent, border: `1px solid ${f.accentBorder}` }}>{f.num}</span>
                  <h3 className="font-semibold text-sm text-white">{f.title}</h3>
                </div>
                <p className="text-sm leading-relaxed mb-5" style={{ color: 'rgba(255,255,255,0.38)' }}>{f.desc}</p>
                <div className="flex flex-wrap gap-1.5">
                  {f.tags.map(t => (
                    <span key={t} className="text-[11px] px-2 py-0.5 rounded-full" style={{ background: f.accentBg, color: f.accent, border: `1px solid ${f.accentBorder}` }}>{t}</span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── AI Engines + Platforms ── */}
      <section ref={setRef('engines')} className="py-20 px-6 divider" style={{ background: 'rgba(255,255,255,0.015)' }}>
        <div className="max-w-5xl mx-auto">
          <div className={`grid md:grid-cols-2 gap-10 items-start ${v.engines ? 'anim-in' : 'invisible'}`}>
            <div>
              <p className="text-xs font-medium tracking-widest uppercase mb-3" style={{ color: 'rgba(255,255,255,0.3)' }}>支持的 AI 引擎</p>
              <div className="grid grid-cols-2 gap-2.5">
                {AI_ENGINES.map(m => (
                  <div key={m.name} className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg cursor-default"
                    style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.07)' }}>
                    <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: m.color }} />
                    <div>
                      <div className="text-sm font-medium text-white">{m.name}</div>
                      <div className="text-[11px]" style={{ color: 'rgba(255,255,255,0.35)' }}>{m.tag}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <div>
              <p className="text-xs font-medium tracking-widest uppercase mb-3" style={{ color: 'rgba(255,255,255,0.3)' }}>支持发布平台</p>
              <div className="grid grid-cols-3 gap-2.5 mb-8">
                {PLATFORMS.map(p => (
                  <div key={p} className="flex items-center justify-center px-2 py-2.5 rounded-lg text-sm font-medium cursor-default"
                    style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.07)', color: 'rgba(255,255,255,0.65)' }}>
                    {p}
                  </div>
                ))}
              </div>
              <div className="p-4 rounded-xl" style={{ background: 'rgba(142,207,184,0.06)', border: '1px solid rgba(142,207,184,0.15)' }}>
                <p className="text-xs font-semibold mb-1" style={{ color: '#8ecfb8' }}>浏览器插件发布</p>
                <p className="text-xs leading-relaxed" style={{ color: 'rgba(255,255,255,0.4)' }}>安装插件后回到本页自动配对，在本地浏览器执行发布，账号密码不经任何服务器。支持 Chrome、Edge、360、QQ 等主流浏览器。</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── Workflow ── */}
      <section ref={setRef('workflow')} id="workflow" className="py-24 px-6 divider">
        <div className="max-w-5xl mx-auto">
          <div className={`mb-16 ${v.workflow ? 'anim-up' : 'invisible'}`}>
            <p className="text-xs font-medium tracking-widest uppercase mb-3" style={{ color: 'rgba(255,255,255,0.3)' }}>工作流程</p>
            <h2 className="text-3xl md:text-4xl font-bold text-white">六步完成 GEO 全链路</h2>
            <p className="mt-3 text-base" style={{ color: 'rgba(255,255,255,0.4)' }}>从零到品牌被 AI 引用，最快 3 分钟完成第一篇文章</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {WORKFLOW_STEPS.map((step, i) => (
              <div key={step.num} className={`card rounded-xl p-5 cursor-default ${v.workflow ? `anim-up d${Math.min(i + 1, 6)}` : 'invisible'}`}>
                <div className="text-3xl font-black mb-3 shimmer-text">{step.num}</div>
                <h3 className="font-semibold text-sm mb-2 text-white">{step.title}</h3>
                <p className="text-sm leading-relaxed" style={{ color: 'rgba(255,255,255,0.38)' }}>{step.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Pricing ── */}
      <section ref={setRef('pricing')} id="pricing" className="py-24 px-6 divider" style={{ background: 'rgba(255,255,255,0.015)' }}>
        <div className="max-w-5xl mx-auto">
          <div className={`mb-4 ${v.pricing ? 'anim-up' : 'invisible'}`}>
            <p className="text-xs font-medium tracking-widest uppercase mb-3" style={{ color: 'rgba(255,255,255,0.3)' }}>价格方案</p>
            <h2 className="text-3xl md:text-4xl font-bold text-white">灵活的使用方案</h2>
            <p className="mt-3 text-base" style={{ color: 'rgba(255,255,255,0.4)' }}>从初创到大客户，找到适合你的方案</p>
          </div>

          {/* 月/年切换 */}
          <div className={`flex items-center mb-10 ${v.pricing ? 'anim-up d1' : 'invisible'}`}>
            <div className="flex items-center p-1 rounded-xl" style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)' }}>
              <button
                onClick={() => setBillingYear(false)}
                className="text-sm px-5 py-2 rounded-lg transition-all cursor-pointer font-medium"
                style={!billingYear
                  ? { background: '#ffffff', color: '#0d0d0d', boxShadow: '0 1px 4px rgba(0,0,0,0.3)' }
                  : { color: 'rgba(255,255,255,0.4)', background: 'transparent' }}
              >月付</button>
              <button
                onClick={() => setBillingYear(true)}
                className="text-sm px-5 py-2 rounded-lg transition-all cursor-pointer font-medium flex items-center gap-2"
                style={billingYear
                  ? { background: '#ffffff', color: '#0d0d0d', boxShadow: '0 1px 4px rgba(0,0,0,0.3)' }
                  : { color: 'rgba(255,255,255,0.4)', background: 'transparent' }}
              >
                年付
                <span className="text-[10px] px-1.5 py-0.5 rounded font-semibold" style={{ background: '#1a7a5e', color: '#d4f5eb' }}>省 25%</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-5 items-start">
            {/* 免费试用列 —— 仅展示，无交互 */}
            <div className={`relative rounded-2xl p-7 flex flex-col cursor-default card ${v.pricing ? 'anim-up' : 'invisible'}`}
              style={{ opacity: 0.78 }}>
              <div className="mb-5">
                <div className="text-xs font-medium mb-1.5" style={{ color: 'rgba(255,255,255,0.4)' }}>{FREE_PLAN.tag}</div>
                <h3 className="text-lg font-bold text-white mb-1">{FREE_PLAN.name}</h3>
                <p className="text-xs leading-relaxed" style={{ color: 'rgba(255,255,255,0.35)' }}>{FREE_PLAN.desc}</p>
              </div>
              <div className="flex items-baseline gap-1 mb-6">
                <span className="text-4xl font-black text-white">¥0</span>
                <span className="text-sm" style={{ color: 'rgba(255,255,255,0.35)' }}>/月</span>
              </div>
              {/* 无按钮，仅占位 */}
              <div className="mb-6 h-10 flex items-center">
                <span className="text-xs" style={{ color: 'rgba(255,255,255,0.25)' }}>注册即自动获得</span>
              </div>
              <div className="space-y-2.5 flex-1">
                {FREE_PLAN.features.map(f => (
                  <div key={f} className="flex items-start gap-2 text-xs">
                    <svg viewBox="0 0 12 12" fill="currentColor" className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" style={{ color: 'rgba(255,255,255,0.3)' }}>
                      <path fillRule="evenodd" d="M10.28 2.28a.75.75 0 0 0-1.06 0L4.5 7 2.78 5.28a.75.75 0 0 0-1.06 1.06l2.25 2.25a.75.75 0 0 0 1.06 0l5.25-5.25a.75.75 0 0 0 0-1.06Z" clipRule="evenodd" />
                    </svg>
                    <span style={{ color: 'rgba(255,255,255,0.35)' }}>{f}</span>
                  </div>
                ))}
              </div>
            </div>
            {PRICING.map((plan, i) => (
              <div
                key={plan.name}
                className={`relative rounded-2xl p-7 flex flex-col transition-all duration-200 cursor-default ${plan.highlight ? 'highlight-card' : 'card'} ${v.pricing ? `anim-up d${Math.min(i + 2, 6)}` : 'invisible'}`}
              >
                {plan.highlight && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2 text-[11px] font-semibold px-3 py-1 rounded-full text-black" style={{ background: '#ffffff' }}>
                    推荐
                  </div>
                )}

                <div className="mb-5">
                  <div className="text-xs font-medium mb-1.5" style={{ color: 'rgba(255,255,255,0.4)' }}>{plan.tag}</div>
                  <h3 className="text-lg font-bold text-white mb-1">{plan.name}</h3>
                  <p className="text-xs leading-relaxed" style={{ color: 'rgba(255,255,255,0.35)' }}>{plan.desc}</p>
                </div>

                <div className="flex items-baseline gap-1 mb-2">
                  <span className="text-4xl font-black text-white">{billingYear ? plan.priceYear : plan.price}</span>
                  <span className="text-sm" style={{ color: 'rgba(255,255,255,0.35)' }}>{plan.period}</span>
                </div>
                {billingYear && (
                  <p className="text-xs mb-5" style={{ color: 'rgba(255,255,255,0.28)' }}>月付 {plan.price}/月</p>
                )}

                <button
                  onClick={() => {
                    const planType = PRICING_PLAN_TYPE[plan.name];
                    if (planType) {
                      sessionStorage.setItem('pendingPlan', planType);
                      sessionStorage.setItem('pendingBillingCycle', billingYear ? 'yearly' : 'monthly');
                    }
                    if (showDashboardBtn) {
                      router.push('/account?upgrade=1');
                    } else {
                      setShowLoginModal(true);
                    }
                  }}
                  className={`w-full py-2.5 rounded-xl text-sm font-medium mb-6 transition-all cursor-pointer ${plan.highlight ? 'primary-btn' : 'ghost-btn'}`}
                  style={!plan.highlight ? { border: '1px solid rgba(255,255,255,0.15)' } : { border: 'none' }}
                >
                  {plan.cta}
                </button>

                <div className="space-y-2.5 flex-1">
                  {plan.features.map(f => (
                    <div key={f} className="flex items-start gap-2 text-xs">
                      <svg viewBox="0 0 12 12" fill="currentColor" className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" style={{ color: plan.highlight ? '#ffffff' : 'rgba(255,255,255,0.5)' }}>
                        <path fillRule="evenodd" d="M10.28 2.28a.75.75 0 0 0-1.06 0L4.5 7 2.78 5.28a.75.75 0 0 0-1.06 1.06l2.25 2.25a.75.75 0 0 0 1.06 0l5.25-5.25a.75.75 0 0 0 0-1.06Z" clipRule="evenodd" />
                      </svg>
                      <span style={{ color: plan.highlight ? 'rgba(255,255,255,0.75)' : 'rgba(255,255,255,0.45)' }}>{f}</span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>

          <p className={`mt-6 text-xs text-center ${v.pricing ? 'anim-up' : 'invisible'}`} style={{ color: 'rgba(255,255,255,0.2)' }}>
            免费版永久可用（2 篇/月），可随时升级或购买加油包 · 年付享优惠
          </p>
        </div>
      </section>

      {/* ── CTA ── */}
      {!showDashboardBtn && (
        <section ref={setRef('cta')} className="py-24 px-6 divider">
          <div className="max-w-2xl mx-auto text-center">
            <div className={v.cta ? 'anim-in' : 'invisible'}>
              <h2 className="text-3xl md:text-4xl font-bold mb-4 text-white">立即开启你的 GEO 之旅</h2>
              <p className="mb-8 text-base" style={{ color: 'rgba(255,255,255,0.4)' }}>免费版永久可用，无需绑定信用卡，3 分钟完成第一篇 AI 优化文章</p>
              <button
                onClick={() => setShowLoginModal(true)}
                className="primary-btn inline-flex items-center gap-2 px-8 py-3.5 rounded-xl text-sm cursor-pointer"
                style={{ border: 'none' }}
              >
                免费开始使用
                <svg viewBox="0 0 16 16" fill="currentColor" className="w-3.5 h-3.5">
                  <path fillRule="evenodd" d="M2 8a.75.75 0 0 1 .75-.75h8.69L8.22 4.03a.75.75 0 0 1 1.06-1.06l4.25 4.25a.75.75 0 0 1 0 1.06L9.28 12.53a.75.75 0 1 1-1.06-1.06l3.22-3.22H2.75A.75.75 0 0 1 2 8Z" clipRule="evenodd" />
                </svg>
              </button>
            </div>
          </div>
        </section>
      )}

      {/* ── Footer ── */}
      <footer className="py-10 px-6 divider">
        <div className="max-w-6xl mx-auto flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <div className="w-5 h-5 rounded flex items-center justify-center" style={{ background: '#ffffff' }}>
              <svg viewBox="0 0 24 24" fill="none" className="w-3 h-3" stroke="#0d0d0d" strokeWidth="2.5">
                <path strokeLinecap="round" strokeLinejoin="round" d="M9.663 17h4.673M12 3v1m6.364 1.636-.707.707M21 12h-1M4 12H3m3.343-5.657-.707-.707m2.828 9.9a5 5 0 1 1 7.072 0l-.548.547A3.374 3.374 0 0 0 14 18.469V19a2 2 0 1 1-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
              </svg>
            </div>
            <span className="text-sm font-semibold text-white">智荐通</span>
          </div>
          <div className="text-center md:text-left">
            <p className="text-xs" style={{ color: 'rgba(255,255,255,0.2)' }}>© 2026 智荐通. 让品牌在 AI 时代被主动推荐。</p>
            <a href="https://beian.miit.gov.cn/" target="_blank" rel="noopener noreferrer" className="text-[11px] hover:underline" style={{ color: 'rgba(255,255,255,0.15)' }}>蜀ICP备2026014861号</a>
          </div>
          {!showDashboardBtn && (
            <div className="flex gap-5">
              <button onClick={() => setShowLoginModal(true)} className="text-xs cursor-pointer hover:text-white transition-colors" style={{ color: 'rgba(255,255,255,0.3)', background: 'none', border: 'none', padding: 0 }}>登录</button>
              <button onClick={() => setShowLoginModal(true)} className="text-xs cursor-pointer hover:text-white transition-colors" style={{ color: 'rgba(255,255,255,0.3)', background: 'none', border: 'none', padding: 0 }}>注册</button>
            </div>
          )}
        </div>
      </footer>

      {showLoginModal && <LoginModal onClose={() => setShowLoginModal(false)} />}
    </div>
  );
}
