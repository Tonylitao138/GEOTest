'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  BarChart3,
  Quote,
  FileText,
  Send,
  Beaker,
  ChevronRight,
  Loader2,
  TrendingUp,
  CheckCircle2,
  AlertCircle,
  MessageSquare,
  Globe,
} from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { getUser } from '@/lib/auth';

interface Stats {
  topicTotal: number;
  topicToday: number;
  contentTotal: number;
  contentToday: number;
  pubTotal: number;
  pubToday: number;
  pubSuccess: number;
  pubFailed: number;
  successRate: number;
  galleryCount: number;
  accountCount: number;
}

interface TrendPoint {
  date: string;
  success: number;
  fail: number;
  rate: number;
}

interface Funnel {
  topics: number;
  contents: number;
  published: number;
}

interface WeekDay {
  name: string;
  thisWeek: number;
  lastWeek: number;
}

interface PlatformRate {
  platform: string;
  total: number;
  success: number;
  rate: number;
}

interface DashboardData {
  stats: Stats;
  publishTrend: TrendPoint[];
  funnel: Funnel;
  weekComparison: WeekDay[];
  platformSuccessRate: PlatformRate[];
  quota?: Record<string, { used: number; limit: number }>;
}

interface CitationStats {
  totalCitations: number;
  citedArticles: number;
  totalPublished: number;
  citationRate: number;
  byModel: Record<string, number>;
  byContent: Array<{ contentId: string; title: string; citations: number }>;
}

const MODEL_LABELS: Record<string, string> = {
  deepseek: 'DeepSeek',
  qwen: '通义千问',
  doubao: '豆包',
  wenxin: '文心一言',
  kimi: 'Kimi',
  zhipu: '智谱',
};

const PLATFORM_LABELS: Record<string, string> = {
  zhihu: '知乎', sohu: '搜狐号', toutiao: '今日头条',
  xiaohongshu: '小红书', baijiahao: '百家号', csdn: 'CSDN',
};

export default function AnalyticsPage() {
  const router = useRouter();
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [citationStats, setCitationStats] = useState<CitationStats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!getUser()) { router.replace('/login'); return; }
    loadData();
  }, [router]);

  async function loadData() {
    try {
      const [dashData, citeData] = await Promise.all([
        apiFetch<DashboardData>('/dashboard/overview').catch(() => null),
        apiFetch<CitationStats>('/citations/stats').catch(() => null),
      ]);
      if (dashData) setDashboard(dashData);
      if (citeData) setCitationStats(citeData);
    } catch {} finally {
      setLoading(false);
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-[60vh]">
        <Loader2 size={32} className="animate-spin text-foreground" />
      </div>
    );
  }

  const s = dashboard?.stats;
  const trend = dashboard?.publishTrend || [];
  const funnel = dashboard?.funnel;
  const week = dashboard?.weekComparison || [];
  const platforms = dashboard?.platformSuccessRate || [];
  const trendMax = Math.max(...trend.map(t => t.success + t.fail), 1);

  return (
    <div className="space-y-6 max-w-[1200px] mx-auto">
      <h1 className="text-base font-bold text-foreground flex items-center gap-2">
        <BarChart3 size={18} className="text-foreground" />
        数据看板
      </h1>

      {/* 概览卡片 */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <StatCard icon={<MessageSquare size={18} />} iconColor="text-indigo-500" value={s?.topicTotal || 0} label="话题总数" sub={s?.topicToday ? `今日 +${s.topicToday}` : undefined} />
        <StatCard icon={<FileText size={18} />} iconColor="text-blue-500" value={s?.contentTotal || 0} label="文章总数" sub={s?.contentToday ? `今日 +${s.contentToday}` : undefined} />
        <StatCard icon={<Send size={18} />} iconColor="text-emerald-500" value={s?.pubSuccess || 0} label="发布成功" sub={`共 ${s?.pubTotal || 0} 次 · 成功率 ${s?.successRate || 0}%`} />
        <StatCard icon={<Quote size={18} />} iconColor="text-amber-500" value={citationStats?.totalCitations || 0} label="AI 引用次数" sub={citationStats?.citedArticles ? `${citationStats.citedArticles} 篇被引用` : undefined} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* 发布趋势 */}
        <div className="bg-card rounded-lg p-5 border border-border shadow-sm">
          <h2 className="text-sm font-bold text-foreground mb-4 flex items-center gap-2">
            <TrendingUp size={14} className="text-indigo-500" /> 近 30 天发布趋势
          </h2>
          {trend.length > 0 ? (
            <div className="flex items-end gap-[3px] h-[120px]">
              {trend.slice(-30).map((t, i) => {
                const total = t.success + t.fail;
                const h = total > 0 ? Math.max((total / trendMax) * 100, 4) : 0;
                const successH = total > 0 ? (t.success / total) * h : 0;
                return (
                  <div key={i} className="flex-1 flex flex-col justify-end items-center group relative" title={`${t.date}：成功 ${t.success}，失败 ${t.fail}`}>
                    <div className="w-full rounded-t" style={{ height: `${h}%`, minHeight: total > 0 ? '3px' : '0' }}>
                      <div className="w-full bg-emerald-400 rounded-t" style={{ height: `${successH}%`, minHeight: t.success > 0 ? '2px' : '0' }} />
                      <div className="w-full bg-red-300 border-t border-border/50" style={{ height: `${h - successH}%`, minHeight: t.fail > 0 ? '2px' : '0' }} />
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="text-xs text-muted-foreground text-center py-8">暂无发布数据</p>
          )}
          {trend.length > 0 && (
            <div className="flex items-center gap-4 mt-3 text-[10px] text-muted-foreground">
              <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-sm bg-emerald-400 inline-block" /> 成功</span>
              <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-sm bg-red-300 inline-block" /> 失败</span>
            </div>
          )}
        </div>

        {/* 转化漏斗 */}
        <div className="bg-card rounded-lg p-5 border border-border shadow-sm">
          <h2 className="text-sm font-bold text-foreground mb-4 flex items-center gap-2">
            <Beaker size={14} className="text-purple-500" /> 近 30 天内容转化漏斗
          </h2>
          {funnel ? (
            <div className="space-y-3">
              <FunnelBar label="话题生成" value={funnel.topics} max={Math.max(funnel.topics, 1)} color="bg-blue-500" textColor="text-background" />
              <FunnelBar label="文章生成" value={funnel.contents} max={Math.max(funnel.topics, 1)} color="bg-indigo-500" textColor="text-background" />
              <FunnelBar label="发布成功" value={funnel.published} max={Math.max(funnel.topics, 1)} color="bg-emerald-500" textColor="text-background" />
              <div className="text-[11px] text-muted-foreground mt-2">
                话题→文章 {funnel.topics > 0 ? Math.round((funnel.contents / funnel.topics) * 100) : 0}%
                {' · '}
                文章→发布 {funnel.contents > 0 ? Math.round((funnel.published / funnel.contents) * 100) : 0}%
              </div>
            </div>
          ) : (
            <p className="text-xs text-muted-foreground text-center py-8">暂无数据</p>
          )}
        </div>

        {/* 本周 vs 上周 */}
        <div className="bg-card rounded-lg p-5 border border-border shadow-sm">
          <h2 className="text-sm font-bold text-foreground mb-4">周环比对比</h2>
          {week.length > 0 ? (
            <div className="space-y-2">
              {week.map((d) => {
                const max = Math.max(...week.map(w => Math.max(w.thisWeek, w.lastWeek)), 1);
                return (
                  <div key={d.name} className="flex items-center gap-3 text-xs">
                    <span className="w-8 text-muted-foreground text-right">{d.name}</span>
                    <div className="flex-1 flex gap-1 items-center">
                      <div className="h-3 bg-indigo-500 rounded-sm" style={{ width: `${(d.thisWeek / max) * 100}%`, minWidth: d.thisWeek > 0 ? '4px' : '0' }} />
                      <span className="text-[10px] text-foreground">{d.thisWeek}</span>
                    </div>
                    <div className="flex-1 flex gap-1 items-center">
                      <div className="h-3 bg-indigo-100 rounded-sm" style={{ width: `${(d.lastWeek / max) * 100}%`, minWidth: d.lastWeek > 0 ? '4px' : '0' }} />
                      <span className="text-[10px] text-muted-foreground">{d.lastWeek}</span>
                    </div>
                  </div>
                );
              })}
              <div className="flex items-center gap-4 mt-2 text-[10px] text-muted-foreground">
                <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-sm bg-indigo-500 inline-block" /> 本周</span>
                <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-sm bg-indigo-100 inline-block" /> 上周</span>
              </div>
            </div>
          ) : (
            <p className="text-xs text-muted-foreground text-center py-8">暂无数据</p>
          )}
        </div>

        {/* 平台发布成功率 */}
        <div className="bg-card rounded-lg p-5 border border-border shadow-sm">
          <h2 className="text-sm font-bold text-foreground mb-4 flex items-center gap-2">
            <Globe size={14} className="text-blue-500" /> 平台发布成功率
          </h2>
          {platforms.length > 0 ? (
            <div className="space-y-3">
              {platforms.map((p) => (
                <div key={p.platform} className="flex items-center gap-3">
                  <span className="text-xs w-16 text-muted-foreground truncate">{PLATFORM_LABELS[p.platform] || p.platform}</span>
                  <div className="flex-1 h-5 bg-muted border border-border/50 rounded-full overflow-hidden">
                    <div className="h-full bg-emerald-400 rounded-full flex items-center justify-end pr-2" style={{ width: `${Math.max(p.rate, 5)}%` }}>
                      {p.rate > 20 && <span className="text-[9px] text-background font-medium">{p.rate}%</span>}
                    </div>
                  </div>
                  <span className="text-[10px] text-muted-foreground w-16 text-right">{p.success}/{p.total}</span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-muted-foreground text-center py-8">暂无发布数据</p>
          )}
        </div>
      </div>

      {/* 引用监测卡片 */}
      <div className="bg-card rounded-lg p-6 border border-border shadow-sm">
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-sm font-bold text-foreground flex items-center gap-2">
            <Quote size={16} className="text-amber-500" />
            AI 引用监测
          </h2>
          <Link
            href="/analytics/citations"
            className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors cursor-pointer font-medium"
          >
            查看详情 <ChevronRight size={12} />
          </Link>
        </div>

        {citationStats && citationStats.totalCitations > 0 ? (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-4">
              <div className="p-4 bg-amber-50 rounded-lg text-center">
                <div className="text-xl font-bold text-amber-600">{citationStats.totalCitations}</div>
                <div className="text-xs text-amber-600/70 mt-1">引用次数</div>
              </div>
              <div className="p-4 bg-emerald-50 rounded-lg text-center">
                <div className="text-xl font-bold text-emerald-600">{citationStats.citedArticles}</div>
                <div className="text-xs text-emerald-600/70 mt-1">被引用文章</div>
              </div>
              <div className="p-4 bg-blue-50 rounded-lg text-center">
                <div className="text-xl font-bold text-blue-600">{citationStats.citationRate}%</div>
                <div className="text-xs text-blue-600/70 mt-1">引用率</div>
              </div>
            </div>

            {Object.keys(citationStats.byModel).length > 0 && (
              <div className="flex items-center gap-3 flex-wrap">
                {Object.entries(citationStats.byModel).map(([model, count]) => (
                  <span key={model} className="text-xs px-3 py-1.5 bg-muted border border-border/50 rounded-full text-muted-foreground">
                    {MODEL_LABELS[model] || model}：{count}
                  </span>
                ))}
              </div>
            )}

            {citationStats.byContent.length > 0 && (
              <div className="space-y-2">
                {citationStats.byContent.slice(0, 3).map((item, i) => (
                  <div key={item.contentId} className="flex items-center gap-3 p-3 rounded-lg hover:bg-muted/50 transition-colors border border-transparent hover:border-border/50">
                    <div className={`w-6 h-6 rounded flex items-center justify-center text-xs font-bold ${
                      i === 0 ? 'bg-amber-100 text-amber-600' : 'bg-muted border border-border/50 text-muted-foreground'
                    }`}>
                      {i + 1}
                    </div>
                    <span className="text-sm text-foreground flex-1 truncate">{item.title}</span>
                    <span className="text-xs font-medium text-muted-foreground">{item.citations} 次</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center py-8 text-muted-foreground/60">
            <Quote size={36} strokeWidth={1} />
            <p className="text-sm mt-3">暂无引用数据</p>
            <Link
              href="/analytics/citations"
              className="text-xs text-foreground hover:text-foreground mt-2 cursor-pointer"
            >
              前往引用监测页面开始检测 &rarr;
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}

function StatCard({ icon, iconColor, value, label, sub }: { icon: React.ReactNode; iconColor: string; value: number; label: string; sub?: string }) {
  return (
    <div className="bg-card rounded-lg p-5 border border-border text-center">
      <div className={`${iconColor} mx-auto mb-2`}>{icon}</div>
      <div className="text-2xl font-bold text-foreground">{value}</div>
      <div className="text-xs text-muted-foreground mt-1">{label}</div>
      {sub && <div className="text-[10px] text-muted-foreground mt-0.5">{sub}</div>}
    </div>
  );
}

function FunnelBar({ label, value, max, color, textColor }: { label: string; value: number; max: number; color: string; textColor?: string }) {
  const pct = max > 0 ? (value / max) * 100 : 0;
  return (
    <div className="flex items-center gap-3">
      <span className="text-xs text-muted-foreground w-16">{label}</span>
      <div className="flex-1 h-6 bg-muted rounded overflow-hidden">
        <div className={`h-full ${color} rounded flex items-center pl-2`} style={{ width: `${Math.max(pct, 3)}%` }}>
          {pct > 15 && <span className="text-[10px] text-white font-medium">{value}</span>}
        </div>
      </div>
      {pct <= 15 && <span className="text-xs text-foreground font-medium">{value}</span>}
    </div>
  );
}
