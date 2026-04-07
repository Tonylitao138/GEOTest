'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { apiFetch } from '@/lib/api';
import { getUser } from '@/lib/auth';
import { CheckCircle, FileEdit, ArrowRight, Check, X, Zap, MapPin, ChevronRight, Plus, PenLine, Target, Crosshair, Globe } from 'lucide-react';
import { CHINA_REGIONS } from '@/lib/china-regions';
import { ModelSelector, usePreferredProviderLabel } from '@/components/ui/model-selector';

const PROVIDER_LABEL_MAP: Record<string, string> = {
  deepseek: 'DeepSeek', qwen: '通义千问', doubao: '豆包',
  wenxin: '文心一言', kimi: 'Kimi', zhipu: '智谱清言', spark: '讯飞星火', hunyuan: '腾讯混元',
};
function getProviderLabel(provider: string, preferred: string): string {
  if (provider) return PROVIDER_LABEL_MAP[provider] || provider;
  return preferred || 'LLM';
}
import { UpgradeModal, isQuotaError } from '@/components/ui/upgrade-modal';

interface KeywordNode {
  id: string;
  level: string;
  keyword: string;
  score?: number;
  children: KeywordNode[];
}

interface SavedKeyword {
  id: string;
  keyword: string;
  level: string;
  score?: number;
}

function collectAllWithScore(nodes: KeywordNode[]): SavedKeyword[] {
  const result: SavedKeyword[] = [];
  function walk(node: KeywordNode) {
    if (node.score != null) {
      result.push({ id: node.id, keyword: node.keyword, level: node.level, score: node.score });
    }
    node.children?.forEach(walk);
  }
  nodes.forEach(walk);
  return result;
}


export default function KeywordsPage() {
  const router = useRouter();
  const { productId } = useParams<{ productId: string }>();
  const [tree, setTree] = useState<KeywordNode[]>([]);
  const [product, setProduct] = useState<{ name: string; description?: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [optimizing, setOptimizing] = useState(false);
  const [error, setError] = useState('');
  const [showUpgrade, setShowUpgrade] = useState(false);
  const [basket, setBasket] = useState<SavedKeyword[]>([]);
  const [autoCount, setAutoCount] = useState(10);
  const [showAutoPanel, setShowAutoPanel] = useState(false);
  const [autoProgress, setAutoProgress] = useState('');
  const [regionType, setRegionType] = useState<'all' | 'region'>(() => {
    try {
      const r = JSON.parse(localStorage.getItem(`kw_region_${productId}`) || '{}');
      return r.regionType || 'all';
    } catch { return 'all'; }
  });
  const [selProvince, setSelProvince] = useState<string>(() => {
    try {
      return JSON.parse(localStorage.getItem(`kw_region_${productId}`) || '{}').province || '';
    } catch { return ''; }
  });
  const [selCity, setSelCity] = useState<string>(() => {
    try {
      return JSON.parse(localStorage.getItem(`kw_region_${productId}`) || '{}').city || '';
    } catch { return ''; }
  });
  const [selDistrict, setSelDistrict] = useState<string>(() => {
    try {
      return JSON.parse(localStorage.getItem(`kw_region_${productId}`) || '{}').district || '';
    } catch { return ''; }
  });

  const [manualInput, setManualInput] = useState('');
  const [showManualPanel, setShowManualPanel] = useState(false);
  const [distillMode, setDistillMode] = useState<'focused' | 'broad'>('focused');
  const [distillProvider, setDistillProvider] = useState('');
  const preferredLabel = usePreferredProviderLabel();

  const selectedProvinceData = CHINA_REGIONS.find((r) => r.name === selProvince);
  const selectedCityData = selectedProvinceData?.children?.find((c) => c.name === selCity);

  function getRegionValue(): string {
    if (regionType === 'all') return '';
    const parts: string[] = [];
    if (selProvince) parts.push(selProvince);
    if (selCity) parts.push(selCity);
    if (selDistrict) parts.push(selDistrict);
    return parts.join('');
  }

  const distillJobKey = `distill_job_${productId}`;

  useEffect(() => {
    if (!getUser()) { router.replace('/login'); return; }
    sessionStorage.setItem('last_keyword_product', productId);
    const saved = localStorage.getItem(`kw_basket_${productId}`);
    if (saved) {
      try { setBasket(JSON.parse(saved)); } catch {}
    }
    loadKeywords();
    resumeDistillJob();
  }, [router, productId]);

  useEffect(() => {
    if (basket.length > 0) {
      localStorage.setItem(`kw_basket_${productId}`, JSON.stringify(basket));
    } else {
      localStorage.removeItem(`kw_basket_${productId}`);
    }
  }, [basket, productId]);

  useEffect(() => {
    localStorage.setItem(`kw_region_${productId}`, JSON.stringify({
      regionType, province: selProvince, city: selCity, district: selDistrict,
    }));
  }, [regionType, selProvince, selCity, selDistrict, productId]);

  async function loadKeywords() {
    try {
      const [kwData, prodData] = await Promise.all([
        apiFetch<{ tree: KeywordNode[] }>(`/keywords/${productId}`),
        apiFetch<{ id: string; name: string; description?: string }[]>('/company/products').catch(() => null),
      ]);
      setTree(kwData.tree);
      if (prodData) {
        const p = prodData.find((x) => x.id === productId);
        if (p) setProduct({ name: p.name, description: p.description });
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function resumeDistillJob() {
    const pendingJobId = sessionStorage.getItem(distillJobKey);
    if (!pendingJobId) return;
    try {
      const check = await apiFetch<{ status: string }>(`/jobs/${pendingJobId}`);
      if (check.status === 'completed' || check.status === 'failed') {
        sessionStorage.removeItem(distillJobKey);
        if (check.status === 'completed') await loadKeywords();
        return;
      }
      setOptimizing(true);
      setAutoProgress('恢复蒸馏进度...');
      await pollJob(pendingJobId);
      await loadKeywords();
      setAutoProgress('');
    } catch (err: any) {
      setError(err.message);
      setAutoProgress('');
    } finally {
      setOptimizing(false);
      sessionStorage.removeItem(distillJobKey);
    }
  }

  async function pollJob(jobId: string): Promise<void> {
    const maxPoll = 90;
    for (let i = 0; i < maxPoll; i++) {
      await new Promise((r) => setTimeout(r, 2000));
      try {
        const res = await apiFetch<{ status: string; progress: number; error?: string }>(`/jobs/${jobId}`);
        const pct = res.progress ?? 0;
        if (res.status === 'completed') { sessionStorage.removeItem(distillJobKey); setAutoProgress(''); return; }
        if (res.status === 'failed') { sessionStorage.removeItem(distillJobKey); throw new Error(res.error || '蒸馏任务失败，请检查LLM配置'); }
        if (pct < 30) setAutoProgress('正在分析行业语义...');
        else if (pct < 70) setAutoProgress(`${getProviderLabel(distillProvider, preferredLabel)} 生成关键词中...`);
        else if (pct < 90) setAutoProgress('交叉验证评分修正中...');
        else setAutoProgress('即将完成...');
      } catch (err: any) {
        if (err instanceof Error && (err.message.includes('蒸馏任务失败') || err.message.includes('LLM'))) throw err;
      }
    }
    sessionStorage.removeItem(distillJobKey);
    throw new Error('蒸馏超时（3分钟），请检查后端LLM服务是否正常');
  }

  async function handleOptimize() {
    setOptimizing(true);
    setError('');
    setAutoProgress(`${getProviderLabel(distillProvider, preferredLabel)} 正在蒸馏关键词，后台处理中...`);
    try {
      const region = getRegionValue();
      const res = await apiFetch<{ jobId: string }>('/keywords/distill', { method: 'POST', body: { productId, region: region || undefined, mode: distillMode, provider: distillProvider || undefined } });
      sessionStorage.setItem(distillJobKey, res.jobId);
      pollJob(res.jobId)
        .then(() => loadKeywords())
        .catch((err: Error) => {
          if (isQuotaError(err.message)) { setShowUpgrade(true); } else { setError(err.message); }
        })
        .finally(() => { setOptimizing(false); setAutoProgress(''); sessionStorage.removeItem(distillJobKey); });
    } catch (err: any) {
      if (isQuotaError(err.message)) { setShowUpgrade(true); } else { setError(err.message); }
      setAutoProgress('');
      setOptimizing(false);
    }
  }

  const toggleBasket = useCallback((node: KeywordNode) => {
    setBasket((prev) => {
      const exists = prev.some((k) => k.keyword === node.keyword);
      if (exists) return prev.filter((k) => k.keyword !== node.keyword);
      if (prev.length >= 40) return prev;
      return [...prev, { id: node.id, keyword: node.keyword, level: node.level, score: node.score }];
    });
  }, []);

  const highScoreIds = tree.flatMap((n) => {
    const ids: string[] = [];
    function walk(node: KeywordNode) {
      if (node.score != null && node.score >= 0.7) ids.push(node.id);
      node.children?.forEach(walk);
    }
    walk(n);
    return ids;
  });

  function addAllHighScore() {
    const all = collectAllWithScore(tree);
    const high = all.filter((k) => k.score != null && k.score >= 0.7);
    setBasket((prev) => {
      const existingKws = new Set(prev.map((k) => k.keyword));
      const newItems = high.filter((k) => !existingKws.has(k.keyword));
      return [...prev, ...newItems].slice(0, 40);
    });
  }

  function removeFromBasket(keyword: string) {
    setBasket((prev) => prev.filter((k) => k.keyword !== keyword));
  }

  function clearBasket() {
    setBasket([]);
  }

  async function handleAutoSelect() {
    setShowAutoPanel(false);
    setOptimizing(true);
    setError('');
    const collected: SavedKeyword[] = [];
    const seenKeywords = new Set(basket.map((k) => k.keyword));
    const target = autoCount;
    const maxRounds = 10;

    try {
      for (let round = 1; round <= maxRounds; round++) {
        setAutoProgress(`第 ${round} 轮蒸馏中，已获得 ${collected.length}/${target} 个高分词...`);

        const region = getRegionValue();
        const distillRes = await apiFetch<{ jobId: string }>('/keywords/distill', { method: 'POST', body: { productId, region: region || undefined, mode: distillMode, provider: distillProvider || undefined } });
        setAutoProgress(`第 ${round} 轮蒸馏中，等待 ${getProviderLabel(distillProvider, preferredLabel)} 生成...（已获得 ${collected.length}/${target}）`);
        await pollJob(distillRes.jobId);

        const freshData = await apiFetch<{ tree: KeywordNode[] }>(`/keywords/${productId}`);
        setTree(freshData.tree);

        const all = collectAllWithScore(freshData.tree);
        for (const kw of all) {
          if (kw.score != null && kw.score >= 0.9 && !seenKeywords.has(kw.keyword)) {
            collected.push(kw);
            seenKeywords.add(kw.keyword);
            if (collected.length >= target) break;
          }
        }

        if (collected.length >= target) break;
      }

      setBasket((prev) => [...prev, ...collected].slice(0, 40));
      setAutoProgress('');

      if (collected.length < target) {
        setError(`经过多轮蒸馏，共获得 ${collected.length} 个90分以上词条（目标 ${target} 个），已全部选入`);
      }
    } catch (err: any) {
      if (isQuotaError(err.message)) { setShowUpgrade(true); } else { setError(err.message); }
      setAutoProgress('');
    } finally {
      setOptimizing(false);
    }
  }

  function handleGoToTopics() {
    sessionStorage.setItem('selected_keywords', JSON.stringify(basket));
    sessionStorage.setItem('selected_product_id', productId);
    router.push('/topics');
  }

  function handleManualAdd() {
    const raw = manualInput.trim();
    if (!raw) return;
    const keywords = raw.split(/[,，、\n\r]+/).map(s => s.trim()).filter(Boolean);
    if (keywords.length === 0) return;
    setBasket((prev) => {
      const existingKws = new Set(prev.map(k => k.keyword));
      const newItems: SavedKeyword[] = [];
      for (const kw of keywords) {
        if (!existingKws.has(kw) && prev.length + newItems.length < 40) {
          newItems.push({ id: `manual_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, keyword: kw, level: 'MANUAL' });
          existingKws.add(kw);
        }
      }
      return [...prev, ...newItems];
    });
    setManualInput('');
  }

  const levelLabels: Record<string, string> = {
    INDUSTRY: '行业大词',
    MID: '中间词',
    LONGTAIL: '长尾词',
    MANUAL: '自定义',
  };

  const levelColors: Record<string, string> = {
    INDUSTRY: 'bg-muted text-foreground border-border',
    MID: 'bg-amber-100 text-amber-700 border-amber-200',
    LONGTAIL: 'bg-green-100 text-emerald-600 border-emerald-500/20',
    MANUAL: 'bg-muted text-foreground border-border',
  };

  function scoreColor(score: number) {
    if (score >= 0.8) return 'text-emerald-600 bg-emerald-500/10';
    if (score >= 0.6) return 'text-amber-600 bg-muted';
    return 'text-muted-foreground bg-muted';
  }

  function renderNode(node: KeywordNode, depth: number = 0) {
    const inBasket = basket.some((k) => k.keyword === node.keyword);
    const isHighScore = node.score != null && node.score >= 0.7;
    return (
      <div key={node.id} style={{ marginLeft: depth * 24 }} className="mb-0.5">
        <div
          onClick={() => toggleBasket(node)}
          className={`flex items-center gap-2.5 py-2 px-3 rounded-lg cursor-pointer transition-all ${inBasket ? 'bg-muted border border-foreground/20' : 'hover:bg-muted/50 border border-transparent'}`}
        >
          <div className={`w-4.5 h-4.5 rounded flex items-center justify-center flex-shrink-0 border transition-colors ${inBasket ? 'bg-foreground text-background border-foreground' : 'border-border bg-card'}`}>
            {inBasket && <Check size={12} className="text-background" strokeWidth={3} />}
          </div>
          <span className={`text-xs px-1.5 py-0.5 rounded border ${levelColors[node.level] || 'bg-muted/80 text-muted-foreground border-border'}`}>
            {levelLabels[node.level] || node.level}
          </span>
          <span className="text-sm text-foreground">{node.keyword}</span>
          {node.score != null && (
            <span className={`text-xs px-1.5 py-0.5 rounded font-medium ${scoreColor(node.score)}`}>
              {(node.score * 100).toFixed(0)}分
              {isHighScore && ' ★'}
            </span>
          )}
        </div>
        {node.children?.map((child) => renderNode(child, depth + 1))}
      </div>
    );
  }

  if (loading) return <div className="flex items-center justify-center min-h-screen text-muted-foreground">加载中...</div>;

  return (
    <>
      {showUpgrade && <UpgradeModal onClose={() => setShowUpgrade(false)} />}
    <div className="space-y-6 max-w-5xl mx-auto pb-24">
      <div className="flex items-center gap-4">
        <button onClick={() => router.push('/company')} className="text-sm text-muted-foreground hover:text-foreground cursor-pointer">← 返回</button>
        <h1 className="text-xl font-semibold text-foreground">关键词蒸馏</h1>
      </div>

      {product && (
        <div className="flex items-center gap-3 px-4 py-3 rounded-lg bg-muted/60 border border-border">
          <div className="flex-shrink-0 w-7 h-7 rounded-md bg-muted border border-border flex items-center justify-center">
            <Target size={13} className="text-muted-foreground" />
          </div>
          <div className="min-w-0">
            <p className="text-xs text-muted-foreground leading-none mb-1">当前优化目标</p>
            <p className="text-sm font-semibold text-foreground truncate">{product.name}</p>
          </div>
        </div>
      )}

      <div className="p-3 rounded-lg bg-muted/50 border border-border text-xs text-muted-foreground leading-relaxed space-y-1">
        <p>蒸馏会根据你的<span className="text-foreground font-medium">行业 + 产品名称 + 业务描述 + 知识库</span>，自动生成三级关键词树（行业大词 → 中间词 → 长尾词）。</p>
        <p>选入收藏篮的关键词将直接用于下一步：<span className="text-foreground font-medium">话题标题必须包含这些词，文章正文中也会按策略分布这些关键词</span>。</p>
      </div>

      {error && <div className="p-3 rounded-md bg-destructive/10 border border-destructive/20 text-sm text-destructive">{error}</div>}

      {/* 地区选择 */}
      <div className="bg-card rounded-lg border border-border p-4 space-y-3">
        <div className="flex items-center gap-2 text-sm font-medium text-foreground">
          <MapPin size={15} className="text-foreground" />
          目标地区
          <span className="text-xs text-muted-foreground font-normal">（选定地区后，蒸馏的关键词会融入地域特征，提升本地AI搜索收录率）</span>
        </div>
        <div className="flex items-center gap-3 flex-wrap">
          <label className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-sm cursor-pointer transition-colors ${regionType === 'all' ? 'border-foreground bg-muted text-foreground' : 'border-border text-muted-foreground hover:border-border'}`}>
            <input type="radio" name="region" checked={regionType === 'all'} onChange={() => { setRegionType('all'); setSelProvince(''); setSelCity(''); setSelDistrict(''); }} className="hidden" />
            全国
          </label>
          <label className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-sm cursor-pointer transition-colors ${regionType === 'region' ? 'border-foreground bg-muted text-foreground' : 'border-border text-muted-foreground hover:border-border'}`}>
            <input type="radio" name="region" checked={regionType === 'region'} onChange={() => setRegionType('region')} className="hidden" />
            选择地区
          </label>
        </div>

        {regionType === 'region' && (
          <div className="space-y-2.5">
            {/* 省/直辖市 */}
            <div>
              <div className="text-xs text-muted-foreground mb-1.5">省 / 直辖市 / 自治区</div>
              <div className="flex flex-wrap gap-1.5">
                {CHINA_REGIONS.map((r) => (
                  <button
                    key={r.name}
                    onClick={() => { setSelProvince(r.name); setSelCity(''); setSelDistrict(''); }}
                    className={`px-2.5 py-1 text-xs rounded-md border cursor-pointer transition-colors ${selProvince === r.name ? 'border-foreground bg-foreground text-background' : 'border-border text-muted-foreground hover:border-foreground/30 hover:text-foreground'}`}
                  >
                    {r.name}
                  </button>
                ))}
              </div>
            </div>

            {/* 市 */}
            {selectedProvinceData?.children && selectedProvinceData.children.length > 0 && (
              <div>
                <div className="flex items-center gap-1 text-xs text-muted-foreground mb-1.5">
                  <ChevronRight size={12} />
                  {selProvince} - 选择城市
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {selectedProvinceData.children.map((city) => (
                    <button
                      key={city.name}
                      onClick={() => { setSelCity(city.name); setSelDistrict(''); }}
                      className={`px-2.5 py-1 text-xs rounded-md border cursor-pointer transition-colors ${selCity === city.name ? 'border-emerald-500 bg-emerald-500 text-background' : 'border-border text-muted-foreground hover:border-emerald-300 hover:text-emerald-600'}`}
                    >
                      {city.name}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* 区/县 */}
            {selectedCityData?.children && selectedCityData.children.length > 0 && (
              <div>
                <div className="flex items-center gap-1 text-xs text-muted-foreground mb-1.5">
                  <ChevronRight size={12} />
                  {selCity} - 选择区/县（可选）
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {selectedCityData.children.map((dist) => (
                    <button
                      key={dist.name}
                      onClick={() => setSelDistrict(selDistrict === dist.name ? '' : dist.name)}
                      className={`px-2.5 py-1 text-xs rounded-md border cursor-pointer transition-colors ${selDistrict === dist.name ? 'border-amber-500 bg-amber-500/10 text-amber-600 font-medium' : 'border-border text-muted-foreground hover:border-amber-300 hover:text-amber-600'}`}
                    >
                      {dist.name}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {getRegionValue() && (
          <div className="flex items-center gap-1.5 text-xs text-foreground mt-1">
            <MapPin size={12} />
            当前目标地区：<span className="font-medium">{[selProvince, selCity, selDistrict].filter(Boolean).join(' > ')}</span>
            <span className="text-muted-foreground ml-1">— 蒸馏结果将包含地域关键词</span>
          </div>
        )}
      </div>

      {/* 两种方法并列说明 */}
      <div className="grid grid-cols-2 gap-4">

        {/* 方法一：手动填入 */}
        <div className="rounded-lg border border-border bg-card overflow-hidden flex flex-col">
          <div className="px-4 py-3 border-b border-border bg-muted/30">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold px-1.5 py-0.5 rounded bg-foreground text-background">方法一</span>
              <div className="flex items-center gap-1.5 font-medium text-sm text-foreground">
                <PenLine size={14} />
                直接填入关键词
              </div>
            </div>
            <p className="text-xs text-muted-foreground mt-1.5 leading-snug">已确定目标关键词，直接加入收藏篮，跳过 AI 蒸馏步骤。</p>
          </div>
          <div className="px-4 py-3 flex-1 flex flex-col gap-2">
            <textarea
              value={manualInput}
              onChange={(e) => setManualInput(e.target.value)}
              placeholder="每行或逗号分隔，例如：&#10;成都办公室装修, 办公空间设计方案"
              rows={3}
              className="w-full px-3 py-2 text-sm border border-border rounded-lg focus:outline-none focus:ring-1 focus:ring-foreground/50 resize-none placeholder:text-muted-foreground/60"
            />
            <button
              onClick={handleManualAdd}
              disabled={!manualInput.trim() || basket.length >= 40}
              className="w-full px-4 py-2 rounded-lg bg-foreground text-background text-sm font-medium hover:bg-foreground/90 disabled:opacity-40 transition-colors cursor-pointer flex items-center justify-center gap-1.5"
            >
              <Plus size={14} />
              加入收藏篮
            </button>
            {basket.length >= 40 && <p className="text-xs text-amber-600">收藏篮已满（40条上限）</p>}
          </div>
        </div>

        {/* 方法二：AI 蒸馏 */}
        <div className="rounded-lg border border-border bg-card overflow-hidden flex flex-col">
          <div className="px-4 py-3 border-b border-border bg-muted/30">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold px-1.5 py-0.5 rounded bg-foreground text-background">方法二</span>
              <div className="flex items-center gap-1.5 font-medium text-sm text-foreground">
                <Zap size={14} />
                AI 自动蒸馏
              </div>
            </div>
            <p className="text-xs text-muted-foreground mt-1.5 leading-snug">由 AI 根据产品和行业自动生成三级关键词树，从中选词加入收藏篮。</p>
          </div>
          <div className="px-4 py-3 flex-1 flex flex-col gap-3">
            {/* 蒸馏模式 */}
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => setDistillMode('focused')}
                className={`flex items-start gap-2.5 p-2.5 rounded-lg border text-left transition-colors cursor-pointer ${distillMode === 'focused' ? 'border-foreground bg-muted' : 'border-border hover:bg-muted/40'}`}
              >
                <Crosshair size={13} className={`mt-0.5 flex-shrink-0 ${distillMode === 'focused' ? 'text-foreground' : 'text-muted-foreground'}`} />
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className={`text-xs font-semibold ${distillMode === 'focused' ? 'text-foreground' : 'text-muted-foreground'}`}>精准锚定</span>
                    {distillMode === 'focused' && <span className="text-[10px] px-1 py-0.5 rounded bg-foreground text-background">已选</span>}
                  </div>
                  <p className="text-[11px] text-muted-foreground leading-snug mt-0.5">产品词贯穿全树，词词指向转化。适合已有明确产品词的场景。</p>
                </div>
              </button>
              <button
                type="button"
                onClick={() => setDistillMode('broad')}
                className={`flex items-start gap-2.5 p-2.5 rounded-lg border text-left transition-colors cursor-pointer ${distillMode === 'broad' ? 'border-foreground bg-muted' : 'border-border hover:bg-muted/40'}`}
              >
                <Globe size={13} className={`mt-0.5 flex-shrink-0 ${distillMode === 'broad' ? 'text-foreground' : 'text-muted-foreground'}`} />
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className={`text-xs font-semibold ${distillMode === 'broad' ? 'text-foreground' : 'text-muted-foreground'}`}>泛化探索</span>
                    {distillMode === 'broad' && <span className="text-[10px] px-1 py-0.5 rounded bg-foreground text-background">已选</span>}
                  </div>
                  <p className="text-[11px] text-muted-foreground leading-snug mt-0.5">以行业为出发点，广泛探索长尾词。适合内容矩阵布局、市场探索。</p>
                </div>
              </button>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-xs text-muted-foreground">使用模型</span>
              <ModelSelector value={distillProvider} onChange={setDistillProvider} />
            </div>
            <button onClick={handleOptimize} disabled={optimizing} className="w-full px-4 py-2 rounded-lg bg-indigo-500 text-white text-sm font-medium hover:bg-indigo-600 disabled:opacity-50 transition-colors cursor-pointer">
              {optimizing ? '蒸馏中...' : tree.length > 0 ? '重新蒸馏' : '开始蒸馏 →'}
            </button>
          </div>
        </div>

      </div>

      <p className="text-xs text-muted-foreground text-center">两种方法可同时使用，收藏篮里的词混合后一起用于生成话题和文章</p>

      {autoProgress && (
        <div className="flex items-center gap-2 p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-sm text-emerald-600">
          <svg className="animate-spin h-4 w-4 text-emerald-500 flex-shrink-0" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" /><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" /></svg>
          <div className="flex flex-col">
            <span>{autoProgress}</span>
            <span className="text-xs text-emerald-600/80">预计 1-3 分钟，可离开本页稍后刷新查看。</span>
          </div>
        </div>
      )}

      {/* 已收藏词条篮 */}
      {basket.length > 0 && (
        <div className="bg-muted border border-foreground/20 rounded-lg p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-medium text-foreground">
              <CheckCircle size={15} />
              已收藏词条（{basket.length}/40）
            </div>
            <button onClick={clearBasket} className="text-xs text-muted-foreground hover:text-destructive cursor-pointer">清空全部</button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {basket.map((kw) => (
              <span key={kw.keyword} className={`inline-flex items-center gap-1 text-xs pl-2 pr-1 py-1 rounded-md bg-card border ${kw.level === 'MANUAL' ? 'border-border text-foreground' : 'border-foreground/20 text-foreground'}`}>
                {kw.level === 'MANUAL' && <PenLine size={9} className="text-foreground" />}
                {kw.keyword}
                {kw.score != null && (
                  <span className={`text-[10px] font-medium ${kw.score >= 0.8 ? 'text-emerald-600' : kw.score >= 0.6 ? 'text-amber-600' : 'text-muted-foreground'}`}>
                    {(kw.score * 100).toFixed(0)}
                  </span>
                )}
                <button onClick={() => removeFromBasket(kw.keyword)} className="ml-0.5 p-0.5 rounded hover:bg-red-100 text-muted-foreground hover:text-destructive cursor-pointer">
                  <X size={10} />
                </button>
              </span>
            ))}
          </div>
          <p className="text-xs text-foreground">支持自定义词条与蒸馏词条混合使用，重新蒸馏不会清除已收藏内容</p>
        </div>
      )}

      {tree.length === 0 ? (
        <p className="text-sm text-muted-foreground py-8 text-center">暂无关键词，点击上方按钮开始蒸馏</p>
      ) : (
        <>
          <div className="flex items-center gap-3 text-sm flex-wrap">
            {highScoreIds.length > 0 && (
              <button onClick={addAllHighScore} className="text-amber-600 hover:text-amber-700 font-medium cursor-pointer">
                一键选入高分词（≥70分，共{highScoreIds.length}个）
              </button>
            )}
            <div className="relative">
              <button onClick={() => setShowAutoPanel(!showAutoPanel)} className="flex items-center gap-1 text-emerald-600 hover:text-emerald-600 font-medium cursor-pointer">
                <Zap size={13} /> 自动选取Top N
              </button>
              {showAutoPanel && (
                <div className="absolute top-8 left-0 bg-card border border-border rounded-lg shadow-lg p-4 z-20 w-64 space-y-3">
                  <div className="text-sm font-medium text-foreground">按评分从高到低自动选取</div>
                  <div className="flex items-center gap-2">
                    <label className="text-xs text-muted-foreground">数量：</label>
                    <input
                      type="number"
                      min={1}
                      max={40}
                      value={autoCount}
                      onChange={(e) => setAutoCount(Math.min(40, Math.max(1, Number(e.target.value) || 1)))}
                      className="w-16 px-2 py-1 text-sm border border-border rounded-md focus:outline-none focus:ring-1 focus:ring-green-500/50"
                    />
                    <span className="text-xs text-muted-foreground">条（上限40）</span>
                  </div>
                  <div className="flex gap-2">
                    <button onClick={handleAutoSelect} className="flex-1 px-3 py-1.5 text-xs font-medium text-background bg-emerald-500/100 rounded-md hover:bg-green-600 cursor-pointer">
                      确认选入
                    </button>
                    <button onClick={() => setShowAutoPanel(false)} className="px-3 py-1.5 text-xs text-muted-foreground bg-muted/80 rounded-md hover:bg-muted/50 cursor-pointer">
                      取消
                    </button>
                  </div>
                </div>
              )}
            </div>
            {basket.length > 0 && (
              <span className="text-muted-foreground ml-auto">已选 <span className="font-semibold text-foreground">{basket.length}</span>/40</span>
            )}
          </div>

          <div className="border border-border rounded-lg p-4 bg-card shadow-sm">
            {tree.map((node) => renderNode(node))}
          </div>

          {tree.length > 0 && (
            <div className="bg-muted border border-border rounded-lg p-4 text-sm text-muted-foreground space-y-2">
              <div className="font-medium text-foreground">如何使用关键词？</div>
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center gap-2">
                  <span>1. 分数含义：</span>
                  <span className="inline-flex items-center gap-1 text-xs font-medium px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-600">80+ ★ 优先选用</span>
                  <span className="inline-flex items-center gap-1 text-xs font-medium px-1.5 py-0.5 rounded bg-muted text-amber-600">60~79 可以选用</span>
                  <span className="inline-flex items-center gap-1 text-xs font-medium px-1.5 py-0.5 rounded bg-muted/80 text-muted-foreground">&lt;60 收录概率低</span>
                </div>
                <div>2. 点击词条即可选入/移出，重新蒸馏不会丢失已选词条</div>
                <div>3. 点击「自动选取Top N」由系统按评分自动挑选最优词条</div>
              </div>
            </div>
          )}
        </>
      )}

      {basket.length > 0 && (
        <div className="fixed bottom-0 left-0 right-0 bg-card border-t border-border shadow-lg z-50">
          <div className="max-w-5xl mx-auto px-6 py-4 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <CheckCircle size={18} className="text-foreground" />
              <span className="text-sm text-foreground">
                收藏篮中 <span className="font-semibold text-foreground">{basket.length}</span> 个关键词
              </span>
            </div>
            <button
              onClick={handleGoToTopics}
              className="flex items-center gap-2 px-5 py-2.5 rounded-lg bg-indigo-500 text-white text-sm font-medium hover:bg-indigo-600 transition-colors shadow-none cursor-pointer"
            >
              <FileEdit size={16} />
              下一步：生成话题与文章
              <ArrowRight size={14} />
            </button>
          </div>
        </div>
      )}
    </div>
    </>
  );
}

