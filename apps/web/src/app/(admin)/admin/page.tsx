'use client';

import { useState, useEffect, useCallback } from 'react';
import { Users, Building2, FileText, Send, CreditCard, Cpu, TrendingUp, Crown } from 'lucide-react';
import { apiFetch } from '@/lib/api';

interface Stats {
  users: { total: number; today: number; month: number; paid: number };
  business: { companies: number; articles: number; publications: number; successPublications: number };
  revenue: { totalOrders: number; monthRevenueCents: number };
  system: { llmCalls7d: number };
  planDistribution: { plan: string; count: number }[];
}

interface TrendItem { date: string; count: number }
interface RevTrendItem { date: string; cents: number; count: number }

const PLAN_LABELS: Record<string, string> = {
  FREE: '免费版', REFERRAL: '推荐版',
  BASIC: '基础版', PRO: '专业版', ULTIMATE: '旗舰版',
  SPECIAL: '特殊账户',
};

const PLAN_COLORS: Record<string, string> = {
  FREE: 'bg-gray-400', REFERRAL: 'bg-muted',
  BASIC: 'bg-amber-400', PRO: 'bg-emerald-400', ULTIMATE: 'bg-rose-400',
  SPECIAL: 'bg-foreground',
};

export default function AdminDashboard() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [userTrend, setUserTrend] = useState<TrendItem[]>([]);
  const [revTrend, setRevTrend] = useState<RevTrendItem[]>([]);
  const [paidOnly, setPaidOnly] = useState(true);
  const [loadError, setLoadError] = useState('');

  const fetchData = useCallback(() => {
    Promise.all([
      apiFetch<Stats>(`/admin/stats?paid_only=${paidOnly}`),
      apiFetch<TrendItem[]>('/admin/stats/user-trend'),
      apiFetch<RevTrendItem[]>('/admin/stats/revenue-trend'),
    ]).then(([s, ut, rt]) => {
      setStats(s);
      setUserTrend(ut);
      setRevTrend(rt);
      setLoadError('');
    }).catch(() => {
      setStats(null);
      setLoadError('数据加载失败，请刷新重试');
    });
  }, [paidOnly]);

  useEffect(() => { fetchData(); }, [fetchData]);

  if (loadError) {
    return <div className="flex items-center justify-center h-64 text-destructive">{loadError}</div>;
  }
  if (!stats) {
    return <div className="flex items-center justify-center h-64 text-muted-foreground">加载中…</div>;
  }

  const cards = [
    { label: '总用户', value: stats.users.total, unit: '人', sub: `今日 +${stats.users.today} 人`, icon: Users, color: 'text-foreground' },
    { label: '付费用户', value: stats.users.paid, unit: '人', sub: `转化率 ${stats.users.total > 0 ? ((stats.users.paid / stats.users.total) * 100).toFixed(1) : 0}%`, icon: Crown, color: 'text-amber-400' },
    { label: '企业数', value: stats.business.companies, unit: '家', icon: Building2, color: 'text-emerald-400' },
    { label: '总文章', value: stats.business.articles, unit: '篇', icon: FileText, color: 'text-foreground' },
    { label: '发布成功', value: stats.business.successPublications, unit: '次', sub: `共发起 ${stats.business.publications} 次`, icon: Send, color: 'text-foreground' },
    { label: '本月收入', value: `¥${(stats.revenue.monthRevenueCents / 100).toFixed(0)}`, unit: '', sub: `共 ${stats.revenue.totalOrders} 笔订单`, icon: CreditCard, color: 'text-rose-400' },
    { label: '7 天 LLM 调用', value: stats.system.llmCalls7d, unit: '次', icon: Cpu, color: 'text-orange-400' },
    { label: '本月新增', value: stats.users.month, unit: '人', icon: TrendingUp, color: 'text-teal-400' },
  ];

  const maxUserTrend = Math.max(...userTrend.map((d) => d.count), 1);
  const maxRevTrend = Math.max(...revTrend.map((d) => d.cents), 1);

  const totalPlanUsers = stats.planDistribution.reduce((s, p) => s + p.count, 0) || 1;

  return (
    <div className="space-y-6 max-w-[1200px]">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold text-foreground">运营总览</h1>
        <button
          onClick={() => setPaidOnly(!paidOnly)}
          className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer border ${
            paidOnly
              ? 'bg-amber-900/50 border-amber-700 text-amber-300'
              : 'bg-muted border-border text-muted-foreground'
          }`}
        >
          <Crown size={12} />
          {paidOnly ? '仅付费用户数据' : '全部数据'}
        </button>
      </div>

      {/* 指标卡片 */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <div key={card.label} className="bg-card border border-border rounded-lg p-4">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs text-muted-foreground">{card.label}</span>
                <Icon size={16} className={card.color} />
              </div>
              <div className="text-2xl font-bold text-foreground">
                {card.value}
                {card.unit && <span className="text-sm font-normal text-muted-foreground ml-1">{card.unit}</span>}
              </div>
              {card.sub && <p className="text-xs text-muted-foreground mt-1">{card.sub}</p>}
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* 注册趋势 */}
        <div className="bg-card border border-border rounded-lg p-5">
          <h3 className="text-sm font-medium text-muted-foreground/60 mb-4">7 天注册趋势</h3>
          <div className="flex items-end gap-1.5 h-32">
            {userTrend.map((d) => (
              <div key={d.date} className="flex-1 flex flex-col items-center gap-1">
                <span className="text-[10px] text-muted-foreground">{d.count}</span>
                <div
                  className="w-full bg-foreground text-background/80 rounded-t"
                  style={{ height: `${(d.count / maxUserTrend) * 100}%`, minHeight: d.count > 0 ? '4px' : '1px' }}
                />
                <span className="text-[10px] text-muted-foreground">{d.date.slice(5)}</span>
              </div>
            ))}
          </div>
        </div>

        {/* 收入趋势 */}
        <div className="bg-card border border-border rounded-lg p-5">
          <h3 className="text-sm font-medium text-muted-foreground/60 mb-4">7 天收入趋势</h3>
          <div className="flex items-end gap-1.5 h-32">
            {revTrend.map((d) => (
              <div key={d.date} className="flex-1 flex flex-col items-center gap-1">
                <span className="text-[10px] text-muted-foreground">¥{(d.cents / 100).toFixed(0)}</span>
                <div
                  className="w-full bg-destructive/80 rounded-t"
                  style={{ height: `${(d.cents / maxRevTrend) * 100}%`, minHeight: d.cents > 0 ? '4px' : '1px' }}
                />
                <span className="text-[10px] text-muted-foreground">{d.date.slice(5)}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* 套餐分布 */}
      <div className="bg-card border border-border rounded-lg p-5">
        <h3 className="text-sm font-medium text-muted-foreground/60 mb-4">用户套餐分布</h3>
        <div className="flex h-6 rounded-full overflow-hidden bg-muted">
          {stats.planDistribution.map((p) => (
            <div
              key={p.plan}
              className={`${PLAN_COLORS[p.plan] || 'bg-muted0'} transition-all`}
              style={{ width: `${(p.count / totalPlanUsers) * 100}%` }}
              title={`${PLAN_LABELS[p.plan] || p.plan}: ${p.count}`}
            />
          ))}
        </div>
        <div className="flex flex-wrap gap-4 mt-3">
          {stats.planDistribution.map((p) => (
            <div key={p.plan} className="flex items-center gap-1.5">
              <div className={`w-2.5 h-2.5 rounded-full ${PLAN_COLORS[p.plan] || 'bg-muted0'}`} />
              <span className="text-xs text-muted-foreground">{PLAN_LABELS[p.plan] || p.plan}</span>
              <span className="text-xs text-muted-foreground">{p.count} 人</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
