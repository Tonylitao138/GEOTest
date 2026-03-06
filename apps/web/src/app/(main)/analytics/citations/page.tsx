'use client';

import { useState, useEffect, useCallback } from 'react';
import {
  Quote,
  Loader2,
  AlertCircle,
  Play,
  BarChart3,
  FileText,
  TrendingUp,
  Search,
  ExternalLink,
  RefreshCw,
  Zap,
  Target,
  Lightbulb,
  Award,
  Crosshair,
} from 'lucide-react';
import { apiFetch } from '@/lib/api';

// ==================== 类型 ====================

interface CitationItem {
  id: string;
  aiModel: string;
  queryKeyword: string;
  citationPosition: number | null;
  citationContext: string | null;
  similarity: number | null;
  detectedAt: string;
  contentTitle: string;
  publicationUrl: string | null;
  platform: string;
}

interface Stats {
  totalCitations: number;
  citedArticles: number;
  totalPublished: number;
  citationRate: number;
  byModel: Record<string, number>;
  byContent: Array<{ contentId: string; title: string; citations: number }>;
}

interface TrendPoint {
  date: string;
  total: number;
  byModel: Record<string, number>;
}

interface PositionScore {
  publicationId: string;
  contentTitle: string;
  scores: Array<{ model: string; position: number | null; positionScore: number; similarity: number | null }>;
  avgScore: number;
  grade: 'A' | 'B' | 'C' | 'D' | 'F';
}

interface CompetitorItem {
  keyword: string;
  models: Array<{ model: string; cited: number; coverage: number }>;
  totalCitations: number;
}

interface Suggestion {
  type: string;
  priority: 'high' | 'medium' | 'low';
  message: string;
}

interface AdvancedData {
  positionScores: PositionScore[];
  competitorAnalysis: CompetitorItem[];
  suggestions: Suggestion[];
}

const MODEL_LABELS: Record<string, { name: string; color: string; bg: string }> = {
  deepseek: { name: 'DeepSeek', color: 'text-foreground', bg: 'bg-muted' },
  qwen: { name: '通义千问', color: 'text-foreground', bg: 'bg-muted/50' },
  doubao: { name: '豆包', color: 'text-orange-600', bg: 'bg-orange-50' },
  wenxin: { name: '文心一言', color: 'text-teal-600', bg: 'bg-teal-50' },
  kimi: { name: 'Kimi', color: 'text-cyan-600', bg: 'bg-muted' },
  zhipu: { name: '智谱清言', color: 'text-indigo-600', bg: 'bg-indigo-50' },
  spark: { name: '讯飞星火', color: 'text-destructive', bg: 'bg-destructive/10' },
  hunyuan: { name: '腾讯混元', color: 'text-emerald-600', bg: 'bg-emerald-50' },
};

const ALL_MODELS = Object.keys(MODEL_LABELS);

const GRADE_STYLES: Record<string, string> = {
  A: 'bg-emerald-100 text-emerald-700',
  B: 'bg-muted/80 text-foreground',
  C: 'bg-amber-100 text-amber-700',
  D: 'bg-orange-100 text-orange-700',
  F: 'bg-red-100 text-destructive',
};

const PRIORITY_STYLES: Record<string, { label: string; color: string }> = {
  high: { label: '高', color: 'bg-destructive/10 text-destructive' },
  medium: { label: '中', color: 'bg-muted text-amber-600' },
  low: { label: '低', color: 'bg-muted text-muted-foreground' },
};

// ==================== 组件 ====================

export default function CitationsPage() {
  const [tab, setTab] = useState<'monitor' | 'analysis'>('monitor');
  const [stats, setStats] = useState<Stats | null>(null);
  const [trend, setTrend] = useState<TrendPoint[]>([]);
  const [citations, setCitations] = useState<CitationItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [isLoading, setIsLoading] = useState(true);
  const [isChecking, setIsChecking] = useState(false);
  const [checkResult, setCheckResult] = useState<{ checked: number; found: number } | null>(null);
  const [checkError, setCheckError] = useState<string | null>(null);
  const [filterModel, setFilterModel] = useState('');
  const [selectedModels, setSelectedModels] = useState<Set<string>>(new Set(ALL_MODELS));
  const [showModelPicker, setShowModelPicker] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [advData, setAdvData] = useState<AdvancedData | null>(null);
  const [advLoading, setAdvLoading] = useState(false);
  const [advError, setAdvError] = useState<string | null>(null);

  const fetchMonitor = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const modelParam = filterModel ? `&model=${filterModel}` : '';
      const [statsRes, trendRes, listRes] = await Promise.all([
        apiFetch<Stats>('/citations/stats'),
        apiFetch<{ points: TrendPoint[] }>('/citations/trend?days=30'),
        apiFetch<{ items: CitationItem[]; total: number }>(`/citations?page=${page}&pageSize=20${modelParam}`),
      ]);
      setStats(statsRes);
      setTrend(trendRes.points);
      setCitations(listRes.items);
      setTotal(listRes.total);
    } catch (err: any) {
      setError(err.message || '加载失败');
    } finally {
      setIsLoading(false);
    }
  }, [page, filterModel]);

  const fetchAnalysis = useCallback(async () => {
    setAdvLoading(true);
    setAdvError(null);
    try {
      const data = await apiFetch<AdvancedData>('/citations/analysis');
      setAdvData(data);
    } catch (err: any) {
      setAdvError(err.message || '加载失败');
    } finally {
      setAdvLoading(false);
    }
  }, []);

  useEffect(() => {
    if (tab === 'monitor') fetchMonitor();
  }, [tab, fetchMonitor]);

  useEffect(() => {
    if (tab === 'analysis' && !advData) fetchAnalysis();
  }, [tab, advData, fetchAnalysis]);

  const toggleModel = (id: string) => {
    setSelectedModels((prev) => {
      const next = new Set(prev);
      if (next.has(id)) { if (next.size > 1) next.delete(id); }
      else next.add(id);
      return next;
    });
  };

  const handleRunCheck = async () => {
    setIsChecking(true);
    setCheckResult(null);
    setCheckError(null);
    try {
      const result = await apiFetch<{ checked: number; found: number }>('/citations/check', {
        method: 'POST',
        body: { models: Array.from(selectedModels) },
      });
      setCheckResult(result);
      fetchMonitor();
    } catch (err: any) {
      setCheckError(err.message || '监测失败');
    } finally {
      setIsChecking(false);
    }
  };

  if (isLoading && !stats && tab === 'monitor') {
    return (
      <div className="flex items-center justify-center h-[60vh]">
        <Loader2 size={32} className="animate-spin text-foreground" />
      </div>
    );
  }

  const maxTrend = Math.max(...trend.map((p) => p.total), 1);
  const totalPages = Math.ceil(total / 20);

  return (
    <div className="space-y-6 max-w-[1200px] mx-auto">

      {/* 标题 + Tab + 操作 */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-6">
          <div>
            <h1 className="text-base font-bold text-foreground flex items-center gap-2">
              <Quote size={18} className="text-foreground" />
              引用监测
            </h1>
          </div>
          <div className="flex bg-muted/80 rounded-lg p-0.5">
            <button
              onClick={() => setTab('monitor')}
              className={`px-4 py-1.5 text-sm font-medium rounded-md transition-all cursor-pointer ${
                tab === 'monitor' ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              引用监测
            </button>
            <button
              onClick={() => setTab('analysis')}
              className={`px-4 py-1.5 text-sm font-medium rounded-md transition-all cursor-pointer ${
                tab === 'analysis' ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              高级分析
            </button>
          </div>
        </div>
        {tab === 'monitor' && (
          <div className="flex items-center gap-3">
            <button
              onClick={fetchMonitor}
              disabled={isLoading}
              className="flex items-center gap-1.5 px-3 py-2 text-sm border border-border rounded-lg hover:bg-muted/50 transition-colors cursor-pointer disabled:opacity-50"
            >
              <RefreshCw size={14} className={isLoading ? 'animate-spin' : ''} />
              刷新
            </button>
            <div className="relative">
              <button
                onClick={() => setShowModelPicker(!showModelPicker)}
                className="flex items-center gap-1.5 px-3 py-2 text-sm border border-border rounded-lg hover:bg-muted/50 transition-colors cursor-pointer"
              >
                <Crosshair size={14} />
                AI 引擎 ({selectedModels.size}/{ALL_MODELS.length})
              </button>
              {showModelPicker && (
                <div className="absolute right-0 top-full mt-1 z-20 bg-card border border-border rounded-lg shadow-lg p-3 w-56">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-medium text-muted-foreground">选择检测引擎</span>
                    <button
                      onClick={() => setSelectedModels(selectedModels.size === ALL_MODELS.length ? new Set([ALL_MODELS[0]]) : new Set(ALL_MODELS))}
                      className="text-xs text-foreground hover:text-foreground cursor-pointer"
                    >
                      {selectedModels.size === ALL_MODELS.length ? '只选第一个' : '全选'}
                    </button>
                  </div>
                  <div className="space-y-1">
                    {ALL_MODELS.map((id) => {
                      const meta = MODEL_LABELS[id];
                      const checked = selectedModels.has(id);
                      return (
                        <label key={id} className={`flex items-center gap-2 px-2 py-1.5 rounded-lg cursor-pointer transition-colors ${checked ? 'bg-muted' : 'hover:bg-muted/50/50'}`}>
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleModel(id)}
                            className="rounded border-border text-foreground focus:ring-foreground cursor-pointer"
                          />
                          <span className={`text-xs px-1.5 py-0.5 rounded ${meta.bg} ${meta.color}`}>{meta.name}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
            <button
              onClick={() => { setShowModelPicker(false); handleRunCheck(); }}
              disabled={isChecking}
              className="flex items-center gap-1.5 px-4 py-2 text-sm text-background bg-foreground text-background rounded-lg hover:bg-foreground/90 transition-colors cursor-pointer disabled:opacity-50"
            >
              {isChecking ? <Loader2 size={14} className="animate-spin" /> : <Play size={14} />}
              {isChecking ? '监测中...' : '立即监测'}
            </button>
          </div>
        )}
        {tab === 'analysis' && (
          <button
            onClick={() => { setAdvData(null); fetchAnalysis(); }}
            disabled={advLoading}
            className="flex items-center gap-1.5 px-3 py-2 text-sm border border-border rounded-lg hover:bg-muted/50 transition-colors cursor-pointer disabled:opacity-50"
          >
            <RefreshCw size={14} className={advLoading ? 'animate-spin' : ''} />
            刷新分析
          </button>
        )}
      </div>

      {/* ==================== 引用监测 Tab ==================== */}
      {tab === 'monitor' && (
        <>
          {checkResult && (
            <div className="bg-muted border border-border rounded-lg p-4 text-sm text-foreground flex items-center gap-2">
              <Zap size={16} />
              本次监测完成：共检查 {checkResult.checked} 项，发现 {checkResult.found} 条引用
            </div>
          )}
          {checkError && (
            <div className="bg-destructive/10 border border-destructive/20 rounded-lg p-4 text-sm text-destructive">
              <div className="flex items-center gap-2 mb-1">
                <AlertCircle size={16} />
                <span className="font-medium">监测失败</span>
              </div>
              <p className="text-xs text-destructive select-all break-all">{checkError}</p>
            </div>
          )}

          {/* 统计卡片 */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="bg-card rounded-lg p-5 shadow-sm border border-border text-center">
              <div className="text-3xl font-bold text-foreground">{stats?.totalCitations || 0}</div>
              <div className="text-xs text-muted-foreground mt-2">总引用次数</div>
            </div>
            <div className="bg-card rounded-lg p-5 shadow-sm border border-border text-center">
              <div className="text-3xl font-bold text-emerald-500">{stats?.citedArticles || 0}</div>
              <div className="text-xs text-muted-foreground mt-2">被引用文章</div>
            </div>
            <div className="bg-card rounded-lg p-5 shadow-sm border border-border text-center">
              <div className="text-3xl font-bold text-foreground">{stats?.totalPublished || 0}</div>
              <div className="text-xs text-muted-foreground mt-2">已发布文章</div>
            </div>
            <div className="bg-card rounded-lg p-5 shadow-sm border border-border text-center">
              <div className="text-3xl font-bold text-foreground/80">{stats?.citationRate || 0}%</div>
              <div className="text-xs text-muted-foreground mt-2">引用率</div>
            </div>
          </div>

          {/* 模型分布 */}
          {stats && Object.keys(stats.byModel).length > 0 && (
            <div className="bg-card rounded-lg p-6 shadow-sm border border-border">
              <h2 className="text-sm font-bold text-foreground mb-4 flex items-center gap-2">
                <BarChart3 size={16} className="text-muted-foreground" />
                各模型引用分布
              </h2>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                {Object.entries(stats.byModel).map(([model, count]) => {
                  const info = MODEL_LABELS[model] || { name: model, color: 'text-muted-foreground', bg: 'bg-muted' };
                  const pct = stats.totalCitations > 0 ? Math.round((count / stats.totalCitations) * 100) : 0;
                  return (
                    <div key={model} className={`p-4 rounded-lg ${info.bg}`}>
                      <div className="flex items-center justify-between mb-2">
                        <span className={`text-sm font-medium ${info.color}`}>{info.name}</span>
                        <span className="text-sm font-bold text-foreground">{count}</span>
                      </div>
                      <div className="w-full h-1.5 bg-card/60 rounded-full overflow-hidden">
                        <div className="h-full bg-current rounded-full opacity-40" style={{ width: `${pct}%` }} />
                      </div>
                      <span className="text-xs text-muted-foreground mt-1 block">{pct}%</span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* 趋势图 */}
          {trend.length > 0 && trend.some((p) => p.total > 0) && (
            <div className="bg-card rounded-lg p-6 shadow-sm border border-border">
              <h2 className="text-sm font-bold text-foreground mb-4 flex items-center gap-2">
                <TrendingUp size={16} className="text-muted-foreground" />
                近 30 天引用趋势
              </h2>
              <div className="flex items-end gap-[2px] h-32">
                {trend.map((p) => {
                  const h = (p.total / maxTrend) * 100;
                  return (
                    <div key={p.date} className="flex-1 flex flex-col items-center gap-1 group relative">
                      <div className="absolute -top-6 left-1/2 -translate-x-1/2 bg-gray-800 text-background text-xs px-2 py-0.5 rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap z-10">
                        {p.date.slice(5)} · {p.total}次
                      </div>
                      <div
                        className="w-full bg-foreground text-background/30 hover:bg-foreground text-background transition-colors rounded-t-sm cursor-pointer"
                        style={{ height: `${Math.max(h, 2)}%` }}
                      />
                    </div>
                  );
                })}
              </div>
              <div className="flex justify-between mt-2">
                <span className="text-xs text-muted-foreground/60">{trend[0]?.date.slice(5)}</span>
                <span className="text-xs text-muted-foreground/60">{trend[trend.length - 1]?.date.slice(5)}</span>
              </div>
            </div>
          )}

          {/* 引用排行 */}
          {stats && stats.byContent.length > 0 && (
            <div className="bg-card rounded-lg p-6 shadow-sm border border-border">
              <h2 className="text-sm font-bold text-foreground mb-4 flex items-center gap-2">
                <FileText size={16} className="text-muted-foreground" />
                引用排行 TOP 10
              </h2>
              <div className="space-y-2">
                {stats.byContent.map((item, i) => (
                  <div key={item.contentId} className="flex items-center gap-3 p-3 rounded-lg hover:bg-muted/50 transition-colors">
                    <div className={`w-7 h-7 rounded-md flex items-center justify-center text-xs font-bold ${
                      i === 0 ? 'bg-amber-100 text-amber-600' :
                      i === 1 ? 'bg-muted/80 text-muted-foreground' :
                      i === 2 ? 'bg-orange-50 text-orange-600' : 'bg-muted text-muted-foreground'
                    }`}>
                      {i + 1}
                    </div>
                    <span className="text-sm text-foreground flex-1 truncate">{item.title}</span>
                    <span className="text-sm font-medium text-foreground">{item.citations} 次</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 引用明细列表 */}
          <div className="bg-card rounded-lg p-6 shadow-sm border border-border">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-bold text-foreground flex items-center gap-2">
                <Search size={16} className="text-muted-foreground" />
                引用明细
                <span className="text-xs text-muted-foreground font-normal">共 {total} 条</span>
              </h2>
              <select
                value={filterModel}
                onChange={(e) => { setFilterModel(e.target.value); setPage(1); }}
                className="text-xs border border-border rounded-lg px-2 py-1.5 bg-card cursor-pointer focus:outline-none focus:ring-1 focus:ring-foreground"
              >
                <option value="">全部模型</option>
                {Object.entries(MODEL_LABELS).map(([key, info]) => (
                  <option key={key} value={key}>{info.name}</option>
                ))}
              </select>
            </div>

            {citations.length > 0 ? (
              <div className="space-y-3">
                {citations.map((cit) => {
                  const info = MODEL_LABELS[cit.aiModel] || { name: cit.aiModel, color: 'text-muted-foreground', bg: 'bg-muted' };
                  return (
                    <div key={cit.id} className="p-4 border border-border rounded-lg hover:border-border transition-colors">
                      <div className="flex items-start justify-between gap-4">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 mb-1.5">
                            <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${info.color} ${info.bg}`}>{info.name}</span>
                            <span className="text-xs text-muted-foreground">{new Date(cit.detectedAt).toLocaleString('zh-CN')}</span>
                            {cit.similarity !== null && (
                              <span className={`text-xs px-1.5 py-0.5 rounded ${cit.similarity >= 0.5 ? 'bg-emerald-500/10 text-emerald-600' : 'bg-muted text-amber-600'}`}>
                                匹配度 {Math.round(cit.similarity * 100)}%
                              </span>
                            )}
                          </div>
                          <p className="text-sm font-medium text-foreground truncate">{cit.contentTitle}</p>
                          <p className="text-xs text-muted-foreground mt-1">
                            查询关键词：<span className="text-muted-foreground">{cit.queryKeyword}</span>
                            {cit.citationPosition !== null && <span className="ml-2">· 引用位置：前 {cit.citationPosition}%</span>}
                          </p>
                          {cit.citationContext && (
                            <div className="mt-2 p-3 bg-muted rounded-lg text-xs text-muted-foreground leading-relaxed border-l-2 border-foreground/30">
                              &ldquo;...{cit.citationContext}...&rdquo;
                            </div>
                          )}
                        </div>
                        {cit.publicationUrl && (
                          <a href={cit.publicationUrl} target="_blank" rel="noopener noreferrer" className="text-muted-foreground/60 hover:text-foreground transition-colors flex-shrink-0">
                            <ExternalLink size={14} />
                          </a>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center py-12 text-muted-foreground/60">
                <Quote size={40} strokeWidth={1} />
                <p className="text-sm mt-3">暂无引用数据</p>
                <p className="text-xs mt-1">点击右上角「立即监测」开始检测</p>
              </div>
            )}

            {totalPages > 1 && (
              <div className="flex items-center justify-center gap-2 mt-6">
                <button onClick={() => setPage(Math.max(1, page - 1))} disabled={page <= 1} className="px-3 py-1.5 text-xs border border-border rounded-lg hover:bg-muted/50 transition-colors cursor-pointer disabled:opacity-30">上一页</button>
                <span className="text-xs text-muted-foreground">{page} / {totalPages}</span>
                <button onClick={() => setPage(Math.min(totalPages, page + 1))} disabled={page >= totalPages} className="px-3 py-1.5 text-xs border border-border rounded-lg hover:bg-muted/50 transition-colors cursor-pointer disabled:opacity-30">下一页</button>
              </div>
            )}
          </div>
        </>
      )}

      {/* ==================== 高级分析 Tab ==================== */}
      {tab === 'analysis' && (
        <>
          {advLoading && (
            <div className="flex items-center justify-center h-[40vh]">
              <Loader2 size={32} className="animate-spin text-foreground" />
            </div>
          )}

          {advError && (
            <div className="bg-destructive/10 border border-destructive/20 rounded-lg p-4 text-sm text-destructive">
              <div className="flex items-center gap-2 mb-1"><AlertCircle size={16} /><span className="font-medium">加载失败</span></div>
              <p className="text-xs text-destructive select-all break-all">{advError}</p>
            </div>
          )}

          {advData && !advLoading && (
            <>
              {/* 优化建议 */}
              {advData.suggestions.length > 0 && (
                <div className="bg-card rounded-lg p-6 shadow-sm border border-border">
                  <h2 className="text-sm font-bold text-foreground mb-4 flex items-center gap-2">
                    <Lightbulb size={16} className="text-foreground/80" />
                    优化建议
                  </h2>
                  <div className="space-y-3">
                    {advData.suggestions.map((s, i) => {
                      const pStyle = PRIORITY_STYLES[s.priority] || PRIORITY_STYLES.low;
                      return (
                        <div key={i} className="flex items-start gap-3 p-4 bg-muted rounded-lg">
                          <span className={`text-xs px-2 py-0.5 rounded-full font-medium flex-shrink-0 mt-0.5 ${pStyle.color}`}>
                            {pStyle.label}
                          </span>
                          <p className="text-sm text-foreground leading-relaxed">{s.message}</p>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* 文章评分 */}
              {advData.positionScores.length > 0 && (
                <div className="bg-card rounded-lg p-6 shadow-sm border border-border">
                  <h2 className="text-sm font-bold text-foreground mb-4 flex items-center gap-2">
                    <Award size={16} className="text-emerald-500" />
                    文章引用评分
                    <span className="text-xs text-muted-foreground font-normal">综合引用位置和匹配度</span>
                  </h2>
                  <div className="space-y-3">
                    {advData.positionScores.map((item) => (
                      <div key={item.publicationId} className="p-4 border border-border rounded-lg">
                        <div className="flex items-center justify-between mb-3">
                          <p className="text-sm font-medium text-foreground flex-1 truncate mr-4">{item.contentTitle}</p>
                          <div className="flex items-center gap-2 flex-shrink-0">
                            <span className="text-sm font-bold text-foreground">{item.avgScore}分</span>
                            <span className={`text-xs px-2 py-0.5 rounded-full font-bold ${GRADE_STYLES[item.grade] || 'bg-muted/80 text-muted-foreground'}`}>
                              {item.grade}
                            </span>
                          </div>
                        </div>
                        <div className="flex gap-2 flex-wrap">
                          {item.scores.map((s, j) => {
                            const info = MODEL_LABELS[s.model] || { name: s.model, bg: 'bg-muted', color: 'text-muted-foreground' };
                            return (
                              <div key={j} className={`text-xs px-3 py-1.5 rounded-lg ${info.bg}`}>
                                <span className={`font-medium ${info.color}`}>{info.name}</span>
                                <span className="text-muted-foreground ml-1.5">{s.positionScore}分</span>
                                {s.position !== null && <span className="text-muted-foreground/60 ml-1">· 位置前{s.position}%</span>}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* 关键词覆盖 */}
              {advData.competitorAnalysis.length > 0 && (
                <div className="bg-card rounded-lg p-6 shadow-sm border border-border">
                  <h2 className="text-sm font-bold text-foreground mb-4 flex items-center gap-2">
                    <Crosshair size={16} className="text-foreground/80" />
                    关键词模型覆盖
                    <span className="text-xs text-muted-foreground font-normal">各关键词在不同模型中的引用情况</span>
                  </h2>
                  <div className="space-y-3">
                    {advData.competitorAnalysis.map((kw) => (
                      <div key={kw.keyword} className="p-4 border border-border rounded-lg">
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-sm font-medium text-foreground">{kw.keyword}</span>
                          <span className="text-xs text-foreground font-medium">{kw.totalCitations} 次引用</span>
                        </div>
                        <div className="flex gap-2 flex-wrap">
                          {kw.models.map((m) => {
                            const info = MODEL_LABELS[m.model] || { name: m.model, bg: 'bg-muted', color: 'text-muted-foreground' };
                            return (
                              <span key={m.model} className={`text-xs px-3 py-1 rounded-lg ${info.bg} ${info.color}`}>
                                {info.name} · {m.cited}次
                              </span>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* 空状态 */}
              {advData.positionScores.length === 0 && advData.suggestions.length === 0 && (
                <div className="bg-card rounded-lg p-12 shadow-sm border border-border flex flex-col items-center text-muted-foreground/60">
                  <Target size={48} strokeWidth={1} />
                  <p className="text-sm mt-3">暂无分析数据</p>
                  <p className="text-xs mt-1">请先在「引用监测」中运行一次检测</p>
                </div>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}
