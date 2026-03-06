'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import {
  RefreshCw,
  ChevronDown,
  PenSquare,
  FileText,
  Send,
  Building2,
  TrendingUp,
  TrendingDown,
  FileEdit,
  CheckCircle,
  Target,
  ImageIcon,
  Globe,
  BarChart3,
  Loader2,
  AlertCircle,
  Check,
  Beaker,
  Crown,
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  Line,
  ComposedChart,
} from 'recharts';
import { apiFetch } from '@/lib/api';

interface DashboardData {
  stats: {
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
  };
  publishTrend: { date: string; success: number; fail: number; rate: number }[];
  funnel: { topics: number; contents: number; published: number };
  weekComparison: { name: string; thisWeek: number; lastWeek: number }[];
  accounts: { id: string; platform: string; displayName: string; status: string; lastUsedAt: string | null }[];
  platformSuccessRate: { platform: string; total: number; success: number; rate: number }[];
  quickStart: { company: boolean; keywords: boolean; content: boolean; account: boolean; published: boolean };
  quota: {
    planType: string;
    planName: string;
    isLifetime: boolean;
    articles: { used: number; limit: number };
    distills: { used: number; limit: number };
    publishes: { used: number; limit: number };
    storageMB: number;
    maxSubAccounts: number;
    citationMonitor: boolean;
  } | null;
}

const PLATFORM_LABELS: Record<string, string> = {
  zhihu: '知乎',
  xiaohongshu: '小红书',
  douyin: '抖音',
  sohu: '搜狐',
  toutiao: '今日头条',
  baijiahao: '百家号',
  weixin: '微信公众号',
};

const STATUS_LABELS: Record<string, { text: string; color: string }> = {
  CONNECTED: { text: '已连接', color: 'text-emerald-600 bg-emerald-500/10' },
  PENDING: { text: '待验证', color: 'text-yellow-600 bg-yellow-50' },
  EXPIRED: { text: '已过期', color: 'text-destructive bg-destructive/10' },
  BANNED: { text: '已封禁', color: 'text-destructive bg-destructive/10' },
};

export default function DashboardPage() {
  const [timeRange, setTimeRange] = useState('30');
  const [showTimeDropdown, setShowTimeDropdown] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<DashboardData | null>(null);
  const [lastUpdate, setLastUpdate] = useState('');

  const fetchData = useCallback(async (showRefresh = false) => {
    if (showRefresh) setIsRefreshing(true);
    else setIsLoading(true);
    setError(null);

    try {
      const result = await apiFetch<DashboardData>(`/dashboard/overview?days=${timeRange}`);
      setData(result);
      const now = new Date();
      setLastUpdate(`${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}:${now.getSeconds().toString().padStart(2, '0')}`);
    } catch (err: any) {
      setError(err.message || '加载失败');
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, [timeRange]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const timeRangeLabel = timeRange === '7' ? '最近7天' : timeRange === '30' ? '最近30天' : '最近90天';

  const quickStartSteps = [
    { step: 1, title: '设置转化目标', desc: '添加企业信息，文章自动引用', link: '/company', done: data?.quickStart.company },
    { step: 2, title: '关键词蒸馏', desc: '输入关键词，AI生成话题', link: '/keywords/distill', done: data?.quickStart.keywords },
    { step: 3, title: '生成文章', desc: '选择话题，批量生成文章', link: '/topics', done: data?.quickStart.content },
    { step: 4, title: '配置发布平台', desc: '登录目标平台，保存Cookie', link: '/publish/accounts', done: data?.quickStart.account },
    { step: 5, title: '创建发布任务', desc: '选文章和平台，自动发布', link: '/publish', done: data?.quickStart.published },
  ];

  const stats = data?.stats;
  const quickStats = [
    { label: '选题总数', value: stats?.topicTotal ?? 0, icon: Target, color: 'text-indigo-500', bg: 'bg-indigo-50', today: stats?.topicToday ?? 0 },
    { label: '文章总数', value: stats?.contentTotal ?? 0, icon: FileEdit, color: 'text-blue-500', bg: 'bg-blue-50', today: stats?.contentToday ?? 0 },
    { label: '发布任务', value: stats?.pubTotal ?? 0, icon: Send, color: 'text-purple-500', bg: 'bg-purple-50', today: stats?.pubToday ?? 0 },
    { label: '发布成功率', value: `${stats?.successRate ?? 0}%`, icon: CheckCircle, color: 'text-emerald-500', bg: 'bg-emerald-50', today: stats?.pubSuccess ?? 0, todayLabel: '成功' },
    { label: '图片数量', value: stats?.galleryCount ?? 0, icon: ImageIcon, color: 'text-amber-500', bg: 'bg-amber-50' },
    { label: '平台账号', value: stats?.accountCount ?? 0, icon: Globe, color: 'text-rose-500', bg: 'bg-rose-50' },
  ];

  const funnel = data?.funnel ?? { topics: 0, contents: 0, published: 0 };
  const funnelStages = [
    { name: '生成选题', value: funnel.topics, color: 'bg-blue-500', width: '100%' },
    { name: '生成文章', value: funnel.contents, color: 'bg-indigo-500', width: '75%' },
    { name: '发布成功', value: funnel.published, color: 'bg-emerald-500', width: '50%' },
  ];

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-[60vh]">
        <div className="flex flex-col items-center gap-3">
          <Loader2 size={32} className="animate-spin text-foreground" />
          <span className="text-sm text-muted-foreground">加载中...</span>
        </div>
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="flex items-center justify-center h-[60vh]">
        <div className="flex flex-col items-center gap-3 text-center">
          <AlertCircle size={32} className="text-destructive" />
          <span className="text-sm text-muted-foreground">{error}</span>
          <button onClick={() => fetchData()} className="text-sm text-foreground hover:text-foreground cursor-pointer">
            重试
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-[1200px] mx-auto">

      {/* 快速开始（5步） */}
      <div className="bg-card rounded-lg p-6 border border-border shadow-sm">
        <div className="flex items-center justify-between gap-6 overflow-x-auto pb-2">
          {quickStartSteps.map((item, idx, arr) => {
            const isNextStep = !item.done && (idx === 0 || arr[idx - 1].done);
            return (
            <div key={item.step} className="flex items-center flex-shrink-0">
              <div className="flex flex-col items-center min-w-[140px] text-center group">
                <div className={`w-8 h-8 rounded-full text-xs font-bold flex items-center justify-center mb-3 transition-colors ${
                  item.done
                    ? 'bg-foreground text-background'
                    : isNextStep
                      ? 'bg-indigo-500/15 text-indigo-600 ring-1 ring-indigo-300'
                      : 'bg-muted text-muted-foreground'
                }`}>
                  {item.done ? <Check size={14} /> : item.step}
                </div>
                <h4 className={`text-sm font-semibold mb-1 ${isNextStep ? 'text-indigo-600' : 'text-foreground'}`}>{item.title}</h4>
                <p className="text-xs text-muted-foreground mb-4">{item.desc}</p>
                <Link
                  href={item.link}
                  className={`text-xs px-4 py-1.5 rounded-full whitespace-nowrap transition-colors cursor-pointer border ${
                    item.done
                      ? 'bg-background border-border text-muted-foreground'
                      : isNextStep
                        ? 'bg-indigo-500 text-white hover:bg-indigo-600 border-transparent shadow-none'
                        : 'bg-muted border-border text-muted-foreground hover:bg-muted/70'
                  }`}
                >
                  {item.done ? '已完成' : isNextStep ? '下一步 →' : '去设置'}
                </Link>
              </div>
              {idx < arr.length - 1 && (
                <div className={`w-8 h-px mx-2 flex-shrink-0 ${item.done ? 'bg-indigo-200' : 'bg-muted/50'}`} />
              )}
            </div>
            );
          })}
        </div>
      </div>

      {/* 数据工作台头部 */}
      <div className="bg-card rounded-lg px-6 py-5 border border-border shadow-sm">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-md bg-muted flex items-center justify-center border border-border/50">
              <BarChart3 size={16} className="text-foreground" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-foreground">数据工作台</h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                实时监控 · 数据分析 · 运营决策
                {lastUpdate && (
                  <span className="inline-flex items-center ml-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-foreground animate-pulse mr-1"></span>
                    最后更新: {lastUpdate}
                  </span>
                )}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="relative">
              <button
                onClick={() => setShowTimeDropdown(!showTimeDropdown)}
                className="flex items-center gap-1.5 px-3 py-1.5 text-sm border border-border rounded-md hover:bg-muted/50 transition-colors cursor-pointer text-foreground"
              >
                {timeRangeLabel}
                <ChevronDown size={14} className="text-muted-foreground" />
              </button>
              {showTimeDropdown && (
                <div className="absolute right-0 top-full mt-1 bg-card border border-border rounded-md shadow-lg z-20 py-1 min-w-[120px]">
                  {['7', '30', '90'].map(v => (
                    <button
                      key={v}
                      className="w-full text-left px-3 py-1.5 text-sm text-foreground hover:bg-muted transition-colors cursor-pointer"
                      onClick={() => { setTimeRange(v); setShowTimeDropdown(false); }}
                    >
                      最近{v}天
                    </button>
                  ))}
                </div>
              )}
            </div>
            <button
              onClick={() => fetchData(true)}
              disabled={isRefreshing}
              className="flex items-center gap-1.5 px-3 py-1.5 text-sm text-background bg-foreground rounded-md hover:bg-foreground/90 transition-colors cursor-pointer disabled:opacity-50"
            >
              <RefreshCw size={14} className={isRefreshing ? 'animate-spin' : ''} />
              刷新数据
            </button>
          </div>
        </div>
      </div>

      {/* 快捷操作 + 统计卡片 */}
      <div className="bg-card rounded-lg px-6 py-5 border border-border shadow-sm">
        <div className="flex items-center justify-between mb-5">
          <h3 className="text-sm font-semibold text-foreground">快捷操作</h3>
          <div className="flex items-center gap-2">
            <Link href="/topics" className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm text-background bg-foreground rounded-md hover:bg-foreground/90 transition-colors cursor-pointer">
              <PenSquare size={14} /> 新建选题
            </Link>
            <Link href="/content" className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm border border-border text-foreground rounded-md hover:bg-muted/50 transition-colors cursor-pointer">
              <FileText size={14} /> 文章管理
            </Link>
            <Link href="/publish" className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm border border-border text-foreground rounded-md hover:bg-muted/50 transition-colors cursor-pointer">
              <Send size={14} /> 发布任务
            </Link>
            <Link href="/company" className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm border border-border text-foreground rounded-md hover:bg-muted/50 transition-colors cursor-pointer">
              <Building2 size={14} /> 转化目标
            </Link>
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
          {quickStats.map((stat, i) => {
            const Icon = stat.icon;
            return (
              <div key={i} className="border border-border/50 rounded-md p-4 hover:border-border transition-colors cursor-default group bg-background">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs text-muted-foreground">{stat.label}</span>
                  <div className={`${stat.color}`}>
                    <Icon size={14} />
                  </div>
                </div>
                <p className="text-2xl font-semibold text-foreground tracking-tight">{stat.value}</p>
                {stat.today !== undefined && (
                  <div className="flex items-center gap-1 mt-2">
                    <span className="text-[10px] text-muted-foreground">
                      今日 {stat.todayLabel || ''} +{stat.today}
                    </span>
                    {stat.today > 0 ? (
                      <TrendingUp size={10} className={stat.color} />
                    ) : (
                      <TrendingDown size={10} className="text-muted-foreground/50" />
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* 套餐用量 */}
      {data?.quota && (
        <div className="bg-card rounded-lg px-6 py-5 border border-border shadow-sm">
          <div className="flex items-center justify-between mb-5">
            <div className="flex items-center gap-2">
              <Crown size={16} className="text-foreground" />
              <span className="text-sm font-semibold text-foreground">{data.quota.planName}</span>
              <span className="text-xs px-2 py-0.5 rounded-full bg-muted text-muted-foreground border border-border/50">
                {data.quota.isLifetime ? '一次性额度' : '本月配额'}
              </span>
            </div>
            <Link href="/account" className="text-xs text-foreground/70 hover:text-foreground transition-colors cursor-pointer font-medium">
              管理套餐 &rarr;
            </Link>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {[
              { label: '文章生成', icon: FileText, ...data.quota.articles },
              { label: '关键词蒸馏', icon: Beaker, ...data.quota.distills },
              { label: '发布次数', icon: Send, ...data.quota.publishes },
            ].map((q, i) => {
              const Icon = q.icon;
              const isUnlimited = q.limit === -1;
              const pct = isUnlimited ? 0 : q.limit > 0 ? Math.min((q.used / q.limit) * 100, 100) : 0;
              const isDanger = !isUnlimited && q.limit > 0 && pct >= 100;
              const isWarning = !isUnlimited && q.limit > 0 && pct >= 80;
              return (
                <div key={i}>
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <Icon size={14} className="text-muted-foreground" />
                      <span className="text-sm text-foreground">{q.label}</span>
                    </div>
                    <p className={`text-xs ${isDanger ? 'text-destructive font-medium' : 'text-muted-foreground'}`}>
                      {q.used} / {isUnlimited ? '不限' : q.limit}
                    </p>
                  </div>
                  {isUnlimited ? (
                    <div className="w-full h-1.5 bg-muted rounded-full overflow-hidden">
                      <div className="h-full bg-indigo-200 w-full" />
                    </div>
                  ) : (
                    <div className="w-full h-1.5 bg-muted rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${isDanger ? 'bg-red-400' : isWarning ? 'bg-amber-400' : 'bg-indigo-500'}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 数据分析与趋势 标题 */}
      <div className="flex items-center gap-2 pt-2">
        <BarChart3 size={16} className="text-muted-foreground" />
        <h3 className="text-sm font-semibold text-foreground">数据分析与趋势</h3>
      </div>

      {/* 发布趋势 + 内容转化漏斗 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-card rounded-lg p-5 border border-border shadow-sm">
          <h4 className="text-sm font-semibold text-foreground mb-4">发布趋势分析</h4>
          <div className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={data?.publishTrend ?? []} margin={{ top: 5, right: 10, left: -10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
                <XAxis dataKey="date" tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} tickLine={false} axisLine={false} />
                <YAxis yAxisId="left" tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} tickLine={false} axisLine={false} />
                <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} tickLine={false} axisLine={false} tickFormatter={(v: number) => `${v}%`} />
                <Tooltip
                  contentStyle={{ backgroundColor: 'var(--card)', borderRadius: 6, border: '1px solid var(--border)', boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }}
                  itemStyle={{ color: 'var(--foreground)' }}
                  labelStyle={{ fontWeight: 600, marginBottom: 4, color: 'var(--muted-foreground)' }}
                />
                <Legend iconType="square" iconSize={8} wrapperStyle={{ fontSize: 12, paddingTop: 8, color: 'var(--muted-foreground)' }} />
                <Bar yAxisId="left" dataKey="success" name="成功" fill="#34d399" radius={[2, 2, 0, 0]} barSize={12} />
                <Bar yAxisId="left" dataKey="fail" name="失败" fill="#fca5a5" radius={[2, 2, 0, 0]} barSize={12} />
                <Line yAxisId="right" type="step" dataKey="rate" name="成功率" stroke="#94a3b8" strokeWidth={2} dot={false} strokeDasharray="4 4" />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-card rounded-lg p-5 border border-border shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h4 className="text-sm font-semibold text-foreground">内容转化漏斗</h4>
            <span className="text-xs text-muted-foreground">{timeRangeLabel}</span>
          </div>
          <div className="flex flex-col items-center justify-center h-[240px] gap-1">
            {funnelStages.map((stage, i) => {
              return (
                <div key={i} className="flex items-center justify-center" style={{ width: stage.width }}>
                  <div
                    className={`w-full text-center py-4 transition-all hover:opacity-90 cursor-default ${stage.color} text-white`}
                    style={{
                      clipPath: i === funnelStages.length - 1
                        ? 'polygon(8% 0%, 92% 0%, 85% 100%, 15% 100%)'
                        : 'polygon(0% 0%, 100% 0%, 92% 100%, 8% 100%)',
                    }}
                  >
                    <span className="block text-xs opacity-80">{stage.name}</span>
                    <span className="block text-lg font-semibold mt-0.5">{stage.value}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* 周环比 + 平台账号状态 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-card rounded-lg p-5 border border-border shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h4 className="text-sm font-semibold text-foreground">周环比对比</h4>
            <div className="flex items-center gap-3 text-xs text-muted-foreground">
              {(() => {
                const tw = data?.weekComparison?.reduce((s, d) => s + d.thisWeek, 0) ?? 0;
                const lw = data?.weekComparison?.reduce((s, d) => s + d.lastWeek, 0) ?? 0;
                const pct = lw > 0 ? Math.round(((tw - lw) / lw) * 100) : tw > 0 ? 100 : 0;
                return <span className={pct > 0 ? 'text-foreground' : pct < 0 ? 'text-muted-foreground' : ''}>
                  环比 {pct > 0 ? '+' : ''}{pct}%
                </span>;
              })()}
            </div>
          </div>
          <div className="h-[220px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data?.weekComparison ?? []} margin={{ top: 5, right: 10, left: -10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} tickLine={false} axisLine={false} />
                <YAxis tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} tickLine={false} axisLine={false} />
                <Tooltip contentStyle={{ backgroundColor: 'var(--card)', borderRadius: 6, border: '1px solid var(--border)', boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }} />
                <Legend iconType="square" iconSize={8} wrapperStyle={{ fontSize: 12, paddingTop: 8, color: 'var(--muted-foreground)' }} />
                <Bar dataKey="thisWeek" name="本周" fill="#6366f1" radius={[2, 2, 0, 0]} barSize={16} />
                <Bar dataKey="lastWeek" name="上周" fill="#e0e7ff" radius={[2, 2, 0, 0]} barSize={16} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-card rounded-lg p-5 border border-border shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h4 className="text-sm font-semibold text-foreground">平台账号状态</h4>
            <Link href="/publish/accounts" className="text-xs text-muted-foreground hover:text-foreground cursor-pointer transition-colors">
              管理账号 &rarr;
            </Link>
          </div>
          {data?.accounts && data.accounts.length > 0 ? (
            <div className="space-y-2 max-h-[220px] overflow-y-auto pr-1">
              {data.accounts.map((acc) => {
                // Adapt status labels to monochrome design
                const isConnected = acc.status === 'CONNECTED';
                const statusColor = isConnected 
                  ? 'bg-foreground text-background' 
                  : 'bg-muted text-muted-foreground border border-border';
                const statusText = STATUS_LABELS[acc.status]?.text || acc.status;
                
                return (
                  <div key={acc.id} className="flex items-center justify-between p-3 border border-border/50 rounded-md bg-background hover:border-border transition-colors">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-md bg-muted flex items-center justify-center border border-border/50">
                        <Globe size={14} className="text-foreground/70" />
                      </div>
                      <div>
                        <p className="text-sm font-medium text-foreground">{acc.displayName}</p>
                        <p className="text-xs text-muted-foreground">{PLATFORM_LABELS[acc.platform] || acc.platform}</p>
                      </div>
                    </div>
                    <span className={`text-[10px] px-2 py-0.5 rounded font-medium ${statusColor}`}>
                      {statusText}
                    </span>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center h-[200px] text-muted-foreground border border-dashed border-border rounded-md">
              <Globe size={32} strokeWidth={1} className="mb-3 opacity-50" />
              <p className="text-sm">暂无账号数据</p>
              <Link href="/publish/accounts" className="text-xs text-foreground mt-2 border border-border px-3 py-1 rounded-md hover:bg-muted transition-colors cursor-pointer">
                去授权账号
              </Link>
            </div>
          )}
        </div>
      </div>

      {/* 平台发布成功率 */}
      <div className="bg-card rounded-lg p-5 border border-border shadow-sm">
        <h4 className="text-sm font-semibold text-foreground mb-4">平台发布成功率</h4>
        {data?.platformSuccessRate && data.platformSuccessRate.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {data.platformSuccessRate.map((p) => (
              <div key={p.platform} className="border border-border/50 bg-background rounded-md p-4">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-sm font-medium text-foreground">{PLATFORM_LABELS[p.platform] || p.platform}</span>
                  <span className={`text-sm font-mono font-medium ${p.rate >= 80 ? 'text-foreground' : 'text-muted-foreground'}`}>
                    {p.rate}%
                  </span>
                </div>
                <div className="w-full h-1.5 bg-muted rounded-full overflow-hidden">
                  <div
                    className="h-full bg-emerald-400 rounded-full transition-all duration-500"
                    style={{ width: `${p.rate}%` }}
                  />
                </div>
                <p className="text-[10px] text-muted-foreground mt-2">
                  成功 {p.success} <span className="opacity-50 mx-1">/</span> 总计 {p.total}
                </p>
              </div>
            ))}
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center h-[120px] text-muted-foreground border border-dashed border-border rounded-md">
            <BarChart3 size={24} strokeWidth={1} className="opacity-50" />
            <p className="text-sm mt-3">暂无发布数据</p>
          </div>
        )}
      </div>
    </div>
  );
}
