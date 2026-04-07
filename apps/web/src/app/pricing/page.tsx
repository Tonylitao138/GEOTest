'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Check, X, Zap, Shield, Users, ChevronRight, Star } from 'lucide-react';

const PLANS_CONFIG = [
  {
    type: 'FREE',
    name: '免费版',
    desc: '体验完整流程',
    monthlyPrice: 0,
    yearlyPrice: 0,
    highlight: false,
    color: 'border-border',
    btnClass: 'bg-muted text-foreground hover:bg-muted/80',
    badge: null,
    features: {
      articles: '2 篇/月',
      distills: '1 次/月',
      publishes: '2 次/月',
      storage: '100 MB',
      operators: '仅主账号',
      monitoring: '不可用',
      batchGen: false,
      pipeline: false,
      customLlm: false,
      apiAccess: false,
      whiteLabel: false,
      support: '社区',
      sla: false,
    },
  },
  {
    type: 'BASIC',
    name: '基础版',
    desc: '小微企业首选',
    monthlyPrice: 399,
    yearlyPrice: 299,
    highlight: true,
    color: 'border-amber-400',
    btnClass: 'bg-amber-500 text-white hover:bg-amber-600',
    badge: '⭐ 推荐',
    features: {
      articles: '20 篇/月',
      distills: '10 次/月',
      publishes: '60 次/月',
      storage: '500 MB',
      operators: '1 个免费，超出 ¥120/人/月',
      monitoring: '每 24 小时',
      batchGen: '最多 5 篇/次',
      pipeline: true,
      customLlm: false,
      apiAccess: false,
      whiteLabel: false,
      support: '邮件（48h）',
      sla: false,
    },
  },
  {
    type: 'PRO',
    name: '专业版',
    desc: '成长型企业',
    monthlyPrice: 999,
    yearlyPrice: 799,
    highlight: false,
    color: 'border-emerald-400',
    btnClass: 'bg-emerald-500 text-white hover:bg-emerald-600',
    badge: null,
    features: {
      articles: '60 篇/月',
      distills: '30 次/月',
      publishes: '180 次/月',
      storage: '2 GB',
      operators: '3 个免费，超出 ¥100/人/月',
      monitoring: '每 6 小时',
      batchGen: '最多 20 篇/次',
      pipeline: true,
      customLlm: true,
      apiAccess: false,
      whiteLabel: false,
      support: '邮件（24h）',
      sla: false,
    },
  },
  {
    type: 'ULTIMATE',
    name: '旗舰版',
    desc: '大客户/代理商',
    monthlyPrice: 2999,
    yearlyPrice: 2499,
    highlight: false,
    color: 'border-rose-400',
    btnClass: 'bg-rose-500 text-white hover:bg-rose-600',
    badge: null,
    features: {
      articles: '300 篇/月',
      distills: '150 次/月',
      publishes: '900 次/月',
      storage: '10 GB',
      operators: '10 个免费，超出 ¥80/人/月',
      monitoring: '每 2 小时',
      batchGen: '无限',
      pipeline: true,
      customLlm: true,
      apiAccess: '1 万次/月',
      whiteLabel: true,
      support: '1V1（4h 响应）',
      sla: '99.9%',
    },
  },
];

const FEATURE_ROWS = [
  { key: 'articles', label: '文章生成', icon: '📝' },
  { key: 'distills', label: '关键词蒸馏', icon: '🔬' },
  { key: 'publishes', label: '内容发布', icon: '📤' },
  { key: 'storage', label: '存储空间', icon: '💾' },
  { key: 'operators', label: '操作员席位', icon: '👥' },
  { key: 'monitoring', label: '引用监测频率', icon: '📊' },
  { key: 'batchGen', label: '批量生成', icon: '⚡' },
  { key: 'pipeline', label: '一键流水线', icon: '🔗' },
  { key: 'customLlm', label: '自定义 LLM 配置', icon: '🤖' },
  { key: 'apiAccess', label: 'API 访问', icon: '🔌' },
  { key: 'whiteLabel', label: '白标定制', icon: '🏷' },
  { key: 'support', label: '技术支持', icon: '🛟' },
  { key: 'sla', label: 'SLA 保障', icon: '✅' },
];

function FeatureValue({ value }: { value: string | boolean | null }) {
  if (value === false || value === null) {
    return <X size={16} className="text-muted-foreground mx-auto" />;
  }
  if (value === true) {
    return <Check size={16} className="text-emerald-500 mx-auto" />;
  }
  return <span className="text-sm text-foreground">{value}</span>;
}

export default function PricingPage() {
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'yearly'>('yearly');

  return (
    <div className="min-h-screen bg-background">
      {/* 顶部导航 */}
      <header className="border-b border-border bg-card/80 backdrop-blur-sm sticky top-0 z-10">
        <div className="max-w-6xl mx-auto px-6 h-14 flex items-center justify-between">
          <Link href="/" className="text-base font-bold text-foreground">智荐通</Link>
          <div className="flex items-center gap-3">
            <Link href="/login" className="text-sm text-muted-foreground hover:text-foreground">登录</Link>
            <Link
              href="/login"
              className="px-4 py-1.5 text-sm bg-foreground text-background rounded-lg hover:bg-foreground/90 transition-colors"
            >
              免费开始
            </Link>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-6 py-16">
        {/* 标题区 */}
        <div className="text-center mb-12">
          <h1 className="text-4xl font-bold text-foreground mb-4">
            让您的品牌在 AI 搜索中无处不在
          </h1>
          <p className="text-lg text-muted-foreground max-w-2xl mx-auto mb-8">
            从豆包到 DeepSeek，8 个 AI 大模型全覆盖，2-3 个月见效
            <br />
            比人工 SEO 服务便宜 90%，比纯 AI 写作工具更专业
          </p>

          {/* 月付/年付切换 */}
          <div className="inline-flex items-center gap-1 bg-muted p-1 rounded-xl">
            <button
              onClick={() => setBillingCycle('monthly')}
              className={`px-5 py-2 rounded-lg text-sm font-medium transition-all cursor-pointer ${
                billingCycle === 'monthly'
                  ? 'bg-card text-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              月付
            </button>
            <button
              onClick={() => setBillingCycle('yearly')}
              className={`flex items-center gap-2 px-5 py-2 rounded-lg text-sm font-medium transition-all cursor-pointer ${
                billingCycle === 'yearly'
                  ? 'bg-card text-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              年付
              <span className="text-xs px-1.5 py-0.5 rounded-full font-semibold" style={{ background: '#1a7a5e', color: '#d4f5eb' }}>省 25%</span>
            </button>
          </div>
        </div>

        {/* 套餐卡片 */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5 mb-16">
          {PLANS_CONFIG.map((plan) => {
            const price = billingCycle === 'yearly' ? plan.yearlyPrice : plan.monthlyPrice;
            return (
              <div
                key={plan.type}
                className={`relative bg-card rounded-xl border-2 p-6 flex flex-col ${plan.color} ${
                  plan.highlight ? 'shadow-lg scale-[1.02]' : ''
                }`}
              >
                {plan.badge && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                    <span className="px-3 py-1 bg-amber-500 text-white text-xs font-medium rounded-full whitespace-nowrap">
                      {plan.badge}
                    </span>
                  </div>
                )}

                <div className="mb-6">
                  <h3 className="text-lg font-bold text-foreground mb-1">{plan.name}</h3>
                  <p className="text-xs text-muted-foreground mb-4">{plan.desc}</p>
                  {price === 0 ? (
                    <div>
                      <span className="text-3xl font-bold text-foreground">免费</span>
                    </div>
                  ) : (
                    <div>
                      <span className="text-3xl font-bold text-foreground">¥{price}</span>
                      <span className="text-sm text-muted-foreground">/月</span>
                      {billingCycle === 'yearly' && (
                        <p className="text-xs text-muted-foreground mt-1">年付 ¥{price * 12}</p>
                      )}
                    </div>
                  )}
                </div>

                <Link
                  href={price === 0 ? '/login' : '/login?upgrade=true'}
                  className={`w-full py-2.5 text-sm font-medium rounded-lg text-center transition-colors ${plan.btnClass}`}
                >
                  {price === 0 ? '免费注册' : '立即开通'}
                </Link>
              </div>
            );
          })}
        </div>

        {/* 功能对比表 */}
        <div className="bg-card rounded-xl border border-border overflow-hidden mb-16">
          <div className="p-6 border-b border-border">
            <h2 className="text-lg font-bold text-foreground">功能详细对比</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-border">
                  <th className="text-left p-4 text-sm font-medium text-muted-foreground w-48">功能</th>
                  {PLANS_CONFIG.map((plan) => (
                    <th key={plan.type} className={`p-4 text-center text-sm font-bold ${plan.highlight ? 'bg-amber-50' : ''}`}>
                      {plan.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {FEATURE_ROWS.map((row, idx) => (
                  <tr key={row.key} className={`border-b border-border/50 ${idx % 2 === 0 ? '' : 'bg-muted/20'}`}>
                    <td className="p-4 text-sm text-foreground">
                      <span className="mr-2">{row.icon}</span>
                      {row.label}
                    </td>
                    {PLANS_CONFIG.map((plan) => (
                      <td key={plan.type} className={`p-4 text-center ${plan.highlight ? 'bg-amber-50/50' : ''}`}>
                        <FeatureValue value={(plan.features as any)[row.key]} />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* 席位定价说明 */}
        <div className="bg-card rounded-xl border border-border p-8 mb-16">
          <div className="flex items-center gap-3 mb-6">
            <Users size={20} className="text-foreground" />
            <h2 className="text-lg font-bold text-foreground">席位定价说明</h2>
          </div>
          <div className="grid grid-cols-3 gap-6">
            <div className="text-center p-5 border border-border rounded-lg">
              <div className="text-2xl font-bold text-foreground mb-1">¥120</div>
              <div className="text-sm font-medium text-foreground mb-1">基础版操作员</div>
              <div className="text-xs text-muted-foreground">/人/月，含配额共享</div>
            </div>
            <div className="text-center p-5 border border-emerald-200 bg-emerald-50/50 rounded-lg">
              <div className="text-2xl font-bold text-foreground mb-1">¥100</div>
              <div className="text-sm font-medium text-foreground mb-1">专业版操作员</div>
              <div className="text-xs text-muted-foreground">/人/月，批量优惠</div>
            </div>
            <div className="text-center p-5 border border-border rounded-lg">
              <div className="text-2xl font-bold text-foreground mb-1">¥80</div>
              <div className="text-sm font-medium text-foreground mb-1">旗舰版操作员</div>
              <div className="text-xs text-muted-foreground">/人/月，大客户优惠</div>
            </div>
          </div>
          <p className="text-xs text-muted-foreground mt-4 text-center">
            主账号（OWNER）免费 · 操作员席位按套餐赠送，超出按人/月额外计费
          </p>
        </div>

        {/* FAQ */}
        <div className="mb-16">
          <h2 className="text-xl font-bold text-foreground text-center mb-8">常见问题</h2>
          <div className="grid grid-cols-2 gap-5">
            {[
              {
                q: 'GEO 多久能见效？',
                a: '基础版用户持续使用 2-3 个月（累计发布 40-60 篇内容）后，品牌词在 AI 搜索中的引用率可达 10-15%。专业版用户 1-2 个月即可见效。',
              },
              {
                q: '如何选择套餐？',
                a: '1-3 人小团队推荐基础版（¥299/月）；需要快速起量推荐专业版；代理商或大客户推荐旗舰版。免费版可先体验完整流程。',
              },
              {
                q: '可以随时升级吗？',
                a: '可以。您可以随时升级套餐，费用按天折算立即生效。降级需在当前计费周期结束前申请，下一周期生效。',
              },
              {
                q: '配额用完了怎么办？',
                a: '可购买加量包（小加油包 ¥49/30 篇起），按需付费，当月有效；或直接升级到更高套餐获得更多配额。',
              },
              {
                q: '席位如何计费？',
                a: '主账号免费。额外操作员按月计费（基础版 ¥120/人/月，专业版 ¥100/人/月，旗舰版 ¥80/人/月）。',
              },
              {
                q: '支持哪些支付方式？',
                a: '支持微信支付、支付宝。企业用户可联系我们开通对公转账。',
              },
            ].map((item) => (
              <div key={item.q} className="bg-card border border-border rounded-lg p-5">
                <h3 className="text-sm font-bold text-foreground mb-2">{item.q}</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">{item.a}</p>
              </div>
            ))}
          </div>
        </div>

        {/* CTA */}
        <div className="text-center bg-gradient-to-r from-amber-50 to-orange-50 rounded-xl border border-amber-200 p-12">
          <div className="flex items-center justify-center gap-2 mb-3">
            <Star size={20} className="text-amber-500" />
            <h2 className="text-2xl font-bold text-foreground">立即开始您的 GEO 之旅</h2>
            <Star size={20} className="text-amber-500" />
          </div>
          <p className="text-muted-foreground mb-6">免费版永久可用 · 无需信用卡 · 随时可升级</p>
          <div className="flex items-center justify-center gap-4">
            <Link
              href="/login"
              className="flex items-center gap-2 px-8 py-3 text-sm font-medium text-white bg-amber-500 rounded-lg hover:bg-amber-600 transition-colors"
            >
              <Zap size={16} />
              免费体验
            </Link>
            <Link
              href="/login?upgrade=true"
              className="flex items-center gap-2 px-8 py-3 text-sm font-medium text-foreground bg-card border border-border rounded-lg hover:bg-muted transition-colors"
            >
              查看套餐
              <ChevronRight size={16} />
            </Link>
          </div>
        </div>
      </main>

      <footer className="border-t border-border mt-16 py-8">
        <div className="max-w-6xl mx-auto px-6 text-center text-sm text-muted-foreground">
          © 2026 智荐通 · GEO 自动化营销系统
          <br />
          <a href="https://beian.miit.gov.cn/" target="_blank" rel="noopener noreferrer" className="text-xs text-muted-foreground/50 hover:underline">蜀ICP备2026014861号</a>
        </div>
      </footer>
    </div>
  );
}
