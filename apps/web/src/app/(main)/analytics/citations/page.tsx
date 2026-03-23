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
  X,
  Check,
  ChevronDown,
  Bell,
  Layers,
  Clock,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import { apiFetch } from '@/lib/api';

interface PublishedArticle {
  id: string;
  contentTitle: string;
  platform: string;
  publishedAt: string | null;
  status: string;
}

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
  strength?: 'strong' | 'medium' | 'weak' | null;
  matchedPhrase?: string | null;
}

interface Stats {
  totalCitations: number;
  citedArticles: number;
  totalPublished: number;
  citationRate: number;
  byModel: Record<string, number>;
  byStrength?: { strong: number; medium: number; weak: number; unknown: number };
  byContent: Array<{ contentId: string; title: string; citations: number }>;
}

interface UnifiedItem {
  publicationId: string;
  contentId: string;
  contentTitle: string;
  platform: string;
  url: string | null;
  publishedAt: string | null;
  totalCitations: number;
  strengthCounts: { strong: number; medium: number; weak: number };
  indexedModels: string[];
  notIndexedModels: string[];
  hasIndexingData: boolean;
  latestCitationAt: string | null;
}

interface AttributionEvent {
  type: 'publish' | 'citation' | 'indexing';
  hoursAfter: number;
  model?: string;
  strength?: string | null;
  indexed?: boolean;
  label: string;
}

interface AttributionData {
  publicationId: string;
  contentTitle: string;
  publishedAt: string | null;
  totalCitations: number;
  events: AttributionEvent[];
  cumulativeTrend: Array<{ hour: number; citations: number }>;
}

interface NotificationItem {
  id: string;
  type: string;
  title: string;
  body: string;
  linkUrl?: string | null;
  read: boolean;
  createdAt: string;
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


interface Suggestion {
  type: string;
  priority: 'high' | 'medium' | 'low';
  message: string;
}

interface KeywordCoverageItem {
  keyword: string;
  models: Array<{ model: string; cited: number }>;
  totalCitations: number;
}

interface AdvancedData {
  positionScores: PositionScore[];
  keywordCoverage: KeywordCoverageItem[];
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

const STRENGTH_STYLES: Record<string, { label: string; color: string; dot: string }> = {
  strong: { label: '强命中', color: 'bg-emerald-100 text-emerald-700', dot: 'bg-emerald-500' },
  medium: { label: '中命中', color: 'bg-blue-100 text-blue-700', dot: 'bg-blue-500' },
  weak:   { label: '弱命中', color: 'bg-amber-100 text-amber-700', dot: 'bg-amber-500' },
};

// ==================== 组件 ====================

const PLATFORM_NAMES: Record<string, string> = {
  zhihu: '知乎', sohu: '搜狐号', toutiao: '今日头条',
  xiaohongshu: '小红书', baijiahao: '百家号', csdn: 'CSDN',
};

// ==================== 文章下拉多选组件 ====================
function ArticleDropdown({
  articles,
  loading,
  selected,
  onToggle,
  onSelectAll,
}: {
  articles: PublishedArticle[];
  loading: boolean;
  selected: Set<string>;
  onToggle: (id: string) => void;
  onSelectAll: (ids: string[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');

  const filtered = articles.filter(
    p => !search || p.contentTitle.toLowerCase().includes(search.toLowerCase())
  );
  const allFilteredSelected = filtered.length > 0 && filtered.every(p => selected.has(p.id));

  const selectedTitles = articles
    .filter(p => selected.has(p.id))
    .map(p => p.contentTitle);

  return (
    <div>
      <div className="flex items-center justify-between mb-2">
        <label className="text-xs font-medium text-foreground">选择要监测的文章</label>
        <span className="text-xs text-muted-foreground">已选 {selected.size} 篇</span>
      </div>

      {/* 触发按钮 */}
      <button
        type="button"
        onClick={() => setOpen(v => !v)}
        className="w-full flex items-center justify-between px-3 py-2 border border-border rounded-lg bg-card text-xs hover:bg-muted/40 transition-colors cursor-pointer"
      >
        <span className="truncate text-left text-foreground/80 flex-1 mr-2">
          {loading
            ? '加载中...'
            : selected.size === 0
            ? '请选择文章...'
            : selected.size === 1
            ? selectedTitles[0]
            : `已选 ${selected.size} 篇文章`}
        </span>
        <ChevronDown size={13} className={`text-muted-foreground flex-shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {/* 已选 tag 列表 */}
      {selected.size > 0 && (
        <div className="flex flex-wrap gap-1.5 mt-2">
          {articles.filter(p => selected.has(p.id)).map(p => (
            <span
              key={p.id}
              className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full bg-muted border border-border text-foreground"
            >
              <span className="max-w-[160px] truncate">{p.contentTitle}</span>
              <button
                type="button"
                onClick={() => onToggle(p.id)}
                className="text-muted-foreground hover:text-destructive cursor-pointer ml-0.5"
              >
                <X size={10} />
              </button>
            </span>
          ))}
        </div>
      )}

      {/* 下拉列表 */}
      {open && (
        <div className="mt-1 border border-border rounded-lg bg-card shadow-lg overflow-hidden">
          {/* 搜索框 + 全选 */}
          <div className="flex items-center gap-2 px-3 py-2 border-b border-border">
            <Search size={12} className="text-muted-foreground flex-shrink-0" />
            <input
              autoFocus
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="搜索标题..."
              className="flex-1 text-xs bg-transparent outline-none text-foreground placeholder:text-muted-foreground"
            />
            <button
              type="button"
              onClick={() => onSelectAll(allFilteredSelected ? [] : filtered.map(p => p.id))}
              className="text-[11px] text-foreground hover:text-foreground flex-shrink-0 cursor-pointer"
            >
              {allFilteredSelected ? '取消全选' : '全选'}
            </button>
          </div>

          {/* 选项列表 */}
          <div className="max-h-48 overflow-y-auto divide-y divide-border">
            {loading ? (
              <div className="flex items-center justify-center py-6 text-muted-foreground">
                <Loader2 size={16} className="animate-spin" />
              </div>
            ) : filtered.length === 0 ? (
              <p className="text-xs text-muted-foreground py-4 text-center">
                {articles.length === 0 ? '暂无已发布文章' : '无匹配结果'}
              </p>
            ) : (
              filtered.map(p => {
                const isSelected = selected.has(p.id);
                return (
                  <div
                    key={p.id}
                    onClick={() => onToggle(p.id)}
                    className={`flex items-center gap-2.5 px-3 py-2 cursor-pointer transition-colors ${isSelected ? 'bg-muted' : 'hover:bg-muted/40'}`}
                  >
                    <div className={`w-4 h-4 rounded border-2 flex items-center justify-center flex-shrink-0 ${isSelected ? 'border-foreground bg-foreground' : 'border-border'}`}>
                      {isSelected && <Check size={10} className="text-background" strokeWidth={3} />}
                    </div>
                    <span className="text-xs text-foreground flex-1 truncate">{p.contentTitle}</span>
                    <span className="text-[10px] text-muted-foreground flex-shrink-0">{PLATFORM_NAMES[p.platform] || p.platform}</span>
                    {p.publishedAt && (
                      <span className="text-[10px] text-muted-foreground flex-shrink-0">
                        {new Date(p.publishedAt).toLocaleDateString('zh-CN')}
                      </span>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* 底部关闭 */}
          <div className="px-3 py-2 border-t border-border flex justify-end">
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="text-xs text-muted-foreground hover:text-foreground cursor-pointer"
            >
              确定
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function CitationsPage() {
  const [tab, setTab] = useState<'monitor' | 'analysis' | 'unified' | 'attribution'>('monitor');
  const [stats, setStats] = useState<Stats | null>(null);
  const [trend, setTrend] = useState<TrendPoint[]>([]);
  const [citations, setCitations] = useState<CitationItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [isLoading, setIsLoading] = useState(true);
  const [isChecking, setIsChecking] = useState(false);
  const [checkResult, setCheckResult] = useState<{ message?: string; checked?: number; found?: number } | null>(null);
  const [checkError, setCheckError] = useState<string | null>(null);
  const [filterModel, setFilterModel] = useState('');
  const [filterStrength, setFilterStrength] = useState('');
  const [error, setError] = useState<string | null>(null);

  // 监测面板
  const [showCheckPanel, setShowCheckPanel] = useState(false);
  const [publishedArticles, setPublishedArticles] = useState<PublishedArticle[]>([]);
  const [articlesLoading, setArticlesLoading] = useState(false);
  const [selectedPubIds, setSelectedPubIds] = useState<Set<string>>(new Set());
  const [selectedModels, setSelectedModels] = useState<Set<string>>(new Set());

  const [advData, setAdvData] = useState<AdvancedData | null>(null);
  const [advLoading, setAdvLoading] = useState(false);
  const [advError, setAdvError] = useState<string | null>(null);

  // 一体化
  const [unifiedData, setUnifiedData] = useState<UnifiedItem[] | null>(null);
  const [unifiedLoading, setUnifiedLoading] = useState(false);

  // 效果归因
  const [selectedPubForAttrib, setSelectedPubForAttrib] = useState<string | null>(null);
  const [attribData, setAttribData] = useState<AttributionData | null>(null);
  const [attribLoading, setAttribLoading] = useState(false);

  // 站内通知
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [showNotifications, setShowNotifications] = useState(false);

  const fetchMonitor = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const modelParam = filterModel ? `&model=${filterModel}` : '';
      const strengthParam = filterStrength ? `&strength=${filterStrength}` : '';
      const [statsRes, trendRes, listRes] = await Promise.all([
        apiFetch<Stats>('/citations/stats'),
        apiFetch<{ points: TrendPoint[] }>('/citations/trend?days=30'),
        apiFetch<{ items: CitationItem[]; total: number }>(`/citations?page=${page}&pageSize=20${modelParam}${strengthParam}`),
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
  }, [page, filterModel, filterStrength]);

  const fetchUnified = useCallback(async () => {
    setUnifiedLoading(true);
    try {
      const data = await apiFetch<UnifiedItem[]>('/citations/unified?limit=30');
      setUnifiedData(data);
    } catch {}
    setUnifiedLoading(false);
  }, []);

  const fetchAttribution = useCallback(async (pubId: string) => {
    setAttribLoading(true);
    setAttribData(null);
    try {
      const data = await apiFetch<AttributionData>(`/citations/attribution/${pubId}`);
      setAttribData(data);
    } catch {}
    setAttribLoading(false);
  }, []);

  const fetchNotifications = useCallback(async () => {
    try {
      const data = await apiFetch<{ items: NotificationItem[]; unreadCount: number }>('/notifications');
      setNotifications(data.items);
      setUnreadCount(data.unreadCount);
    } catch {}
  }, []);

  const markAllRead = async () => {
    await apiFetch('/notifications/read-all', { method: 'POST', body: {} });
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    setUnreadCount(0);
  };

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

  useEffect(() => {
    if (tab === 'unified' && !unifiedData) fetchUnified();
  }, [tab, unifiedData, fetchUnified]);

  useEffect(() => {
    fetchNotifications();
  }, [fetchNotifications]);

  const openCheckPanel = async () => {
    setShowCheckPanel(true);
    setCheckResult(null);
    setCheckError(null);
    if (publishedArticles.length > 0) return;
    setArticlesLoading(true);
    try {
      const data = await apiFetch<Array<{ id: string; contentTitle: string; platform: string; publishedAt: string | null; status: string }>>('/publish');
      setPublishedArticles(data.filter((p) => p.status === 'SUCCESS'));
    } catch {}
    setArticlesLoading(false);
  };

  const togglePubId = (id: string) => {
    setSelectedPubIds((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const toggleModel = (id: string) => {
    setSelectedModels((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const handleRunCheck = async () => {
    if (selectedPubIds.size === 0) { setCheckError('请至少选择一篇文章'); return; }
    if (selectedModels.size === 0) { setCheckError('请至少选择一个 AI 模型'); return; }
    setIsChecking(true);
    setCheckResult(null);
    setCheckError(null);
    try {
      const result = await apiFetch<{ message?: string }>('/citations/check', {
        method: 'POST',
        body: {
          publicationIds: Array.from(selectedPubIds),
          models: Array.from(selectedModels),
        },
      });
      setCheckResult(result || { message: '引用监测已启动，约 1–3 分钟完成，请稍后刷新查看结果' });
      setTimeout(() => {
        setShowCheckPanel(false);
        fetchMonitor();
      }, 1500);
      setTimeout(() => fetchMonitor(), 90_000);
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
        <div className="flex items-center gap-4 flex-wrap">
          <h1 className="text-base font-bold text-foreground flex items-center gap-2">
            <Quote size={18} className="text-foreground" />
            引用监测
          </h1>
          <div className="flex bg-muted/80 rounded-lg p-0.5">
            {([
              ['monitor', '引用监测'],
              ['unified', '收录+引用'],
              ['attribution', '效果归因'],
              ['analysis', '高级分析'],
            ] as const).map(([key, label]) => (
              <button
                key={key}
                onClick={() => setTab(key)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-all cursor-pointer ${
                  tab === key ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* 通知铃铛 */}
          <div className="relative">
            <button
              onClick={() => { setShowNotifications(!showNotifications); if (!showNotifications) fetchNotifications(); }}
              className="relative p-2 rounded-lg border border-border hover:bg-muted/50 transition-colors cursor-pointer"
            >
              <Bell size={15} />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 w-4 h-4 bg-destructive text-background text-[9px] font-bold rounded-full flex items-center justify-center">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>
            {showNotifications && (
              <div className="absolute right-0 top-10 w-80 bg-card border border-border rounded-xl shadow-xl z-50 overflow-hidden">
                <div className="flex items-center justify-between px-4 py-3 border-b border-border">
                  <span className="text-xs font-semibold text-foreground">站内通知</span>
                  {unreadCount > 0 && (
                    <button onClick={markAllRead} className="text-xs text-muted-foreground hover:text-foreground cursor-pointer">全部已读</button>
                  )}
                </div>
                <div className="max-h-80 overflow-y-auto divide-y divide-border">
                  {notifications.length === 0 ? (
                    <p className="text-xs text-muted-foreground text-center py-6">暂无通知</p>
                  ) : notifications.map((n) => (
                    <div key={n.id} className={`px-4 py-3 ${!n.read ? 'bg-muted/30' : ''}`}>
                      <div className="flex items-center gap-2 mb-0.5">
                        {!n.read && <span className="w-1.5 h-1.5 bg-blue-500 rounded-full flex-shrink-0" />}
                        <span className="text-xs font-medium text-foreground">{n.title}</span>
                      </div>
                      <p className="text-xs text-muted-foreground leading-relaxed">{n.body}</p>
                      <span className="text-[10px] text-muted-foreground/60 mt-1 block">{new Date(n.createdAt).toLocaleString('zh-CN')}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {tab === 'monitor' && (
            <>
              <button onClick={fetchMonitor} disabled={isLoading} className="flex items-center gap-1.5 px-3 py-2 text-sm border border-border rounded-lg hover:bg-muted/50 transition-colors cursor-pointer disabled:opacity-50">
                <RefreshCw size={14} className={isLoading ? 'animate-spin' : ''} />
                刷新
              </button>
              <button onClick={openCheckPanel} disabled={isChecking} className="flex items-center gap-1.5 px-4 py-2 text-sm text-background bg-foreground rounded-lg hover:bg-foreground/90 transition-colors cursor-pointer disabled:opacity-50">
                <Play size={14} />
                立即监测
              </button>
            </>
          )}
          {tab === 'analysis' && (
            <button onClick={() => { setAdvData(null); fetchAnalysis(); }} disabled={advLoading} className="flex items-center gap-1.5 px-3 py-2 text-sm border border-border rounded-lg hover:bg-muted/50 transition-colors cursor-pointer disabled:opacity-50">
              <RefreshCw size={14} className={advLoading ? 'animate-spin' : ''} />
              刷新
            </button>
          )}
          {tab === 'unified' && (
            <button onClick={() => { setUnifiedData(null); fetchUnified(); }} disabled={unifiedLoading} className="flex items-center gap-1.5 px-3 py-2 text-sm border border-border rounded-lg hover:bg-muted/50 transition-colors cursor-pointer disabled:opacity-50">
              <RefreshCw size={14} className={unifiedLoading ? 'animate-spin' : ''} />
              刷新
            </button>
          )}
        </div>
      </div>

      {/* ==================== 监测配置面板（弹层）==================== */}
      {showCheckPanel && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/40" onClick={() => setShowCheckPanel(false)} />
          <div className="relative bg-card rounded-xl border border-border shadow-2xl w-full max-w-2xl max-h-[85vh] flex flex-col">
            {/* 头部 */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-border flex-shrink-0">
              <h2 className="text-sm font-semibold text-foreground flex items-center gap-2">
                <Crosshair size={15} />
                配置引用监测
              </h2>
              <button onClick={() => setShowCheckPanel(false)} className="text-muted-foreground hover:text-foreground cursor-pointer">
                <X size={16} />
              </button>
            </div>

            <div className="overflow-y-auto flex-1 px-6 py-4 space-y-5">
              {/* 选择文章（下拉菜单） */}
              <ArticleDropdown
                articles={publishedArticles}
                loading={articlesLoading}
                selected={selectedPubIds}
                onToggle={togglePubId}
                onSelectAll={(ids) => setSelectedPubIds(new Set(ids))}
              />

              {/* 选择 AI 模型 */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-xs font-medium text-foreground">选择检测的 AI 模型</label>
                  <button
                    onClick={() => setSelectedModels(selectedModels.size === ALL_MODELS.length ? new Set() : new Set(ALL_MODELS))}
                    className="text-xs text-foreground hover:text-foreground cursor-pointer"
                  >
                    {selectedModels.size === ALL_MODELS.length ? '取消全选' : '全选'}
                  </button>
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {ALL_MODELS.map(id => {
                    const meta = MODEL_LABELS[id];
                    const checked = selectedModels.has(id);
                    return (
                      <button
                        key={id}
                        onClick={() => toggleModel(id)}
                        className={`flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-medium transition-all cursor-pointer ${
                          checked ? 'border-foreground bg-foreground text-background' : 'border-border text-muted-foreground hover:border-foreground/40 hover:text-foreground'
                        }`}
                      >
                        {checked && <Check size={10} strokeWidth={3} />}
                        {meta.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              {!articlesLoading && publishedArticles.length === 0 && (
                <p className="text-xs text-amber-600">暂无已发布成功的文章，请先在「发布」中完成发布后再来监测。</p>
              )}
              {checkError && (
                <p className="text-xs text-destructive">{checkError}</p>
              )}
              {checkResult && (
                <p className="text-xs text-emerald-600 flex items-center gap-1.5">
                  <Check size={12} />
                  {checkResult.message}
                </p>
              )}
            </div>

            {/* 底部操作 */}
            <div className="flex items-center justify-between px-6 py-4 border-t border-border flex-shrink-0">
              <p className="text-xs text-muted-foreground">
                {selectedPubIds.size === 0 || selectedModels.size === 0
                  ? '请至少选择 1 篇文章和 1 个 AI 模型后再开始监测'
                  : '监测在后台执行，约 1-3 分钟完成，完成后刷新查看结果'}
              </p>
              <div className="flex items-center gap-2">
                <button onClick={() => setShowCheckPanel(false)} className="px-4 py-2 text-xs text-muted-foreground hover:text-foreground cursor-pointer">
                  取消
                </button>
                <button
                  onClick={handleRunCheck}
                  disabled={isChecking || selectedPubIds.size === 0 || selectedModels.size === 0}
                  className="flex items-center gap-1.5 px-5 py-2 text-xs text-background bg-foreground rounded-lg hover:bg-foreground/90 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
                >
                  {isChecking ? <Loader2 size={12} className="animate-spin" /> : <Play size={12} />}
                  {isChecking ? '监测中...' : `开始监测（${selectedPubIds.size} 篇 × ${selectedModels.size} 个模型）`}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================== 引用监测 Tab ==================== */}
      {tab === 'monitor' && (
        <>
          {checkResult && (
            <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-lg p-4 text-sm text-emerald-700 flex items-center gap-2">
              <Zap size={16} className="flex-shrink-0" />
              {checkResult.message || `本次监测完成：共检查 ${checkResult.checked} 项，发现 ${checkResult.found} 条引用`}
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

          {/* 引用分级统计（BASIC 及以上才有 strength 数据）*/}
          {stats?.byStrength && (stats.byStrength.strong + stats.byStrength.medium + stats.byStrength.weak) > 0 && (
            <div className="flex items-center gap-3 p-4 bg-card border border-border rounded-xl">
              <span className="text-xs text-muted-foreground font-medium flex-shrink-0">引用分级</span>
              {(['strong', 'medium', 'weak'] as const).map((s) => {
                const st = STRENGTH_STYLES[s];
                const count = stats.byStrength![s];
                if (count === 0) return null;
                return (
                  <button
                    key={s}
                    onClick={() => setFilterStrength(filterStrength === s ? '' : s)}
                    className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
                      filterStrength === s ? st.color + ' border-current' : 'border-border text-muted-foreground hover:' + st.color
                    }`}
                  >
                    <span className={`w-1.5 h-1.5 rounded-full ${st.dot}`} />
                    {st.label} {count}
                  </button>
                );
              })}
              {filterStrength && (
                <button onClick={() => setFilterStrength('')} className="text-xs text-muted-foreground hover:text-foreground cursor-pointer">清除</button>
              )}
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
              <div className="flex items-center gap-2">
                <select
                  value={filterStrength}
                  onChange={(e) => { setFilterStrength(e.target.value); setPage(1); }}
                  className="text-xs border border-border rounded-lg px-2 py-1.5 bg-card text-foreground cursor-pointer focus:outline-none focus:ring-1 focus:ring-foreground"
                  style={{ colorScheme: 'light dark' }}
                >
                  <option value="" className="bg-card text-foreground">全部强度</option>
                  <option value="strong" className="bg-card text-foreground">强命中</option>
                  <option value="medium" className="bg-card text-foreground">中命中</option>
                  <option value="weak" className="bg-card text-foreground">弱命中</option>
                </select>
                <select
                  value={filterModel}
                  onChange={(e) => { setFilterModel(e.target.value); setPage(1); }}
                  className="text-xs border border-border rounded-lg px-2 py-1.5 bg-card text-foreground cursor-pointer focus:outline-none focus:ring-1 focus:ring-foreground"
                  style={{ colorScheme: 'light dark' }}
                >
                  <option value="" className="bg-card text-foreground">全部模型</option>
                  {Object.entries(MODEL_LABELS).map(([key, info]) => (
                    <option key={key} value={key} className="bg-card text-foreground">{info.name}</option>
                  ))}
                </select>
              </div>
            </div>

            {citations.length > 0 ? (
              <div className="space-y-3">
                {citations.map((cit) => {
                  const info = MODEL_LABELS[cit.aiModel] || { name: cit.aiModel, color: 'text-muted-foreground', bg: 'bg-muted' };
                  return (
                    <div key={cit.id} className="p-4 border border-border rounded-lg hover:border-border transition-colors">
                      <div className="flex items-start justify-between gap-4">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 mb-1.5 flex-wrap">
                            <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${info.color} ${info.bg}`}>{info.name}</span>
                            {cit.strength && STRENGTH_STYLES[cit.strength] && (
                              <span className={`text-xs px-2 py-0.5 rounded-full font-medium flex items-center gap-1 ${STRENGTH_STYLES[cit.strength].color}`}>
                                <span className={`w-1.5 h-1.5 rounded-full ${STRENGTH_STYLES[cit.strength].dot}`} />
                                {STRENGTH_STYLES[cit.strength].label}
                              </span>
                            )}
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

      {/* ==================== 收录+引用一体化 Tab ==================== */}
      {tab === 'unified' && (
        <div className="space-y-4">
          {unifiedLoading && <div className="flex items-center justify-center h-40"><Loader2 size={28} className="animate-spin text-foreground" /></div>}
          {!unifiedLoading && unifiedData && unifiedData.length === 0 && (
            <div className="flex flex-col items-center justify-center py-16 text-muted-foreground/60">
              <Layers size={40} strokeWidth={1} />
              <p className="text-sm mt-3">暂无发布记录</p>
            </div>
          )}
          {unifiedData && unifiedData.map((item) => (
            <div key={item.publicationId} className="bg-card border border-border rounded-xl p-5">
              <div className="flex items-start justify-between gap-4">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-sm font-medium text-foreground truncate">{item.contentTitle}</span>
                    <span className="text-xs text-muted-foreground flex-shrink-0">{PLATFORM_NAMES[item.platform] || item.platform}</span>
                  </div>
                  <div className="flex items-center gap-3 text-xs text-muted-foreground">
                    {item.publishedAt && <span>发布于 {new Date(item.publishedAt).toLocaleDateString('zh-CN')}</span>}
                    {item.url && <a href={item.url} target="_blank" rel="noreferrer" className="flex items-center gap-1 hover:text-foreground"><ExternalLink size={11} />查看原文</a>}
                  </div>
                </div>
                <button
                  onClick={() => {
                    setSelectedPubForAttrib(item.publicationId);
                    setTab('attribution');
                    fetchAttribution(item.publicationId);
                  }}
                  className="text-xs px-3 py-1.5 border border-border rounded-lg hover:bg-muted/50 transition-colors cursor-pointer flex-shrink-0 flex items-center gap-1"
                >
                  <Clock size={12} />
                  归因时间轴
                </button>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-4">
                {/* 引用分级 */}
                <div className="space-y-2">
                  <div className="text-xs font-medium text-foreground">引用情况 <span className="text-muted-foreground font-normal">共 {item.totalCitations} 次</span></div>
                  {item.totalCitations === 0 ? (
                    <p className="text-xs text-muted-foreground">暂无引用数据</p>
                  ) : (
                    <div className="flex gap-2 flex-wrap">
                      {(['strong', 'medium', 'weak'] as const).map((s) => {
                        const count = item.strengthCounts[s];
                        if (count === 0) return null;
                        const st = STRENGTH_STYLES[s];
                        return (
                          <span key={s} className={`flex items-center gap-1 text-xs px-2 py-0.5 rounded-full ${st.color}`}>
                            <span className={`w-1.5 h-1.5 rounded-full ${st.dot}`} />
                            {st.label} × {count}
                          </span>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* 收录状态 */}
                <div className="space-y-2">
                  <div className="text-xs font-medium text-foreground">收录状态</div>
                  {!item.hasIndexingData ? (
                    <p className="text-xs text-muted-foreground">未验证收录</p>
                  ) : (
                    <div className="flex gap-2 flex-wrap">
                      {item.indexedModels.map((m) => (
                        <span key={m} className="flex items-center gap-1 text-xs px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700">
                          <CheckCircle2 size={10} />{MODEL_LABELS[m]?.name || m}
                        </span>
                      ))}
                      {item.notIndexedModels.map((m) => (
                        <span key={m} className="flex items-center gap-1 text-xs px-2 py-0.5 rounded-full bg-muted text-muted-foreground">
                          <XCircle size={10} />{MODEL_LABELS[m]?.name || m}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ==================== 效果归因时间轴 Tab ==================== */}
      {tab === 'attribution' && (
        <div className="space-y-4">
          {/* 选择发布记录 */}
          {!selectedPubForAttrib && (
            <div className="bg-card border border-border rounded-xl p-6 space-y-3">
              <p className="text-sm text-muted-foreground">请先在「收录+引用」Tab 中点击某篇文章的「归因时间轴」，或从下方选择：</p>
              {unifiedData && unifiedData.map((item) => (
                <button
                  key={item.publicationId}
                  onClick={() => { setSelectedPubForAttrib(item.publicationId); fetchAttribution(item.publicationId); }}
                  className="w-full text-left px-4 py-3 border border-border rounded-lg hover:bg-muted/50 transition-colors cursor-pointer text-sm text-foreground"
                >
                  {item.contentTitle} <span className="text-muted-foreground text-xs ml-2">{PLATFORM_NAMES[item.platform] || item.platform}</span>
                </button>
              ))}
              {!unifiedData && <button onClick={fetchUnified} className="text-xs text-muted-foreground hover:text-foreground cursor-pointer">加载发布记录</button>}
            </div>
          )}

          {attribLoading && <div className="flex items-center justify-center h-40"><Loader2 size={28} className="animate-spin text-foreground" /></div>}

          {attribData && (
            <div className="space-y-4">
              <div className="flex items-center gap-3">
                <button onClick={() => { setSelectedPubForAttrib(null); setAttribData(null); }} className="text-xs text-muted-foreground hover:text-foreground cursor-pointer">← 重新选择</button>
                <h2 className="text-sm font-semibold text-foreground">{attribData.contentTitle}</h2>
                <span className="text-xs text-muted-foreground">共 {attribData.totalCitations} 次引用</span>
              </div>

              {/* 累积趋势折线（简化版，用 flex bars） */}
              {attribData.cumulativeTrend.length > 1 && (
                <div className="bg-card border border-border rounded-xl p-5">
                  <h3 className="text-xs font-semibold text-foreground mb-4">引用数累积曲线（发布后小时数）</h3>
                  <div className="flex items-end gap-3 h-24">
                    {attribData.cumulativeTrend.map((pt) => {
                      const maxC = Math.max(...attribData.cumulativeTrend.map((p) => p.citations), 1);
                      const h = (pt.citations / maxC) * 100;
                      return (
                        <div key={pt.hour} className="flex-1 flex flex-col items-center gap-1 group relative">
                          <div className="absolute -top-5 text-[10px] text-muted-foreground opacity-0 group-hover:opacity-100 whitespace-nowrap">
                            +{pt.hour}h · {pt.citations}次
                          </div>
                          <div className="w-full bg-blue-500/80 rounded-t-sm" style={{ height: `${Math.max(h, 4)}%` }} />
                          <span className="text-[9px] text-muted-foreground">{pt.hour}h</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* 时间轴事件 */}
              <div className="bg-card border border-border rounded-xl p-5">
                <h3 className="text-xs font-semibold text-foreground mb-4">事件时间轴</h3>
                <div className="relative pl-6 space-y-4">
                  <div className="absolute left-2 top-0 bottom-0 w-px bg-border" />
                  {attribData.events.map((evt, i) => {
                    const dotColor = evt.type === 'publish' ? 'bg-foreground' :
                      evt.type === 'citation' ? (evt.strength ? STRENGTH_STYLES[evt.strength]?.dot || 'bg-blue-500' : 'bg-blue-500') :
                      evt.indexed ? 'bg-emerald-500' : 'bg-muted-foreground';
                    return (
                      <div key={i} className="relative flex items-start gap-3">
                        <div className={`absolute -left-[18px] w-3 h-3 rounded-full border-2 border-card ${dotColor} flex-shrink-0 mt-0.5`} />
                        <div>
                          <div className="text-xs font-medium text-foreground">{evt.label}</div>
                          <div className="text-[10px] text-muted-foreground">发布后 {evt.hoursAfter} 小时</div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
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


              {/* 关键词跨模型引用覆盖 */}
              {advData.keywordCoverage.length > 0 && (
                <div className="bg-card rounded-lg p-6 shadow-sm border border-border">
                  <h2 className="text-sm font-bold text-foreground mb-1 flex items-center gap-2">
                    <Crosshair size={16} className="text-foreground/80" />
                    关键词引用覆盖
                  </h2>
                  <p className="text-xs text-muted-foreground mb-4">每个关键词在各 AI 模型中被引用的次数</p>
                  <div className="space-y-3">
                    {advData.keywordCoverage.map((kw) => (
                      <div key={kw.keyword} className="p-4 border border-border rounded-lg">
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-sm font-medium text-foreground">{kw.keyword}</span>
                          <span className="text-xs text-muted-foreground">共 {kw.totalCitations} 次引用</span>
                        </div>
                        <div className="flex gap-2 flex-wrap">
                          {kw.models.map((m) => {
                            const info = MODEL_LABELS[m.model] || { name: m.model, bg: 'bg-muted', color: 'text-muted-foreground' };
                            return (
                              <span key={m.model} className={`text-xs px-3 py-1 rounded-lg ${info.bg} ${info.color}`}>
                                {info.name} · {m.cited} 次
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
