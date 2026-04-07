'use client';

import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { apiFetch } from '@/lib/api';
import { getUser } from '@/lib/auth';
import { FileEdit, Check, Loader2, AlertCircle, ArrowRight, KeyRound } from 'lucide-react';
import { ModelSelector, usePreferredProviderLabel } from '@/components/ui/model-selector';
import { UpgradeModal, isQuotaError } from '@/components/ui/upgrade-modal';

const PROVIDER_LABEL: Record<string, string> = {
  deepseek: 'DeepSeek', qwen: '通义千问', doubao: '豆包',
  wenxin: '文心一言', kimi: 'Kimi', zhipu: '智谱清言', spark: '讯飞星火', hunyuan: '腾讯混元',
};
function providerLabel(provider: string) {
  return provider ? (PROVIDER_LABEL[provider] || provider) : 'LLM';
}

interface QuotaInfo { used: number; limit: number; remaining: number; }


interface Topic {
  id: string;
  title: string;
  angle?: string;
  estimatedScore?: number;
  status: string;
  createdAt: string;
}

interface Product { id: string; name: string; }

interface SelectedKeyword {
  id: string;
  keyword: string;
  level: string;
  score?: number;
}

const angleLabels: Record<string, string> = {
  problem_solving: '问题解决',
  comparison: '对比分析',
  case_study: '案例研究',
  data_insight: '数据洞察',
};

export default function GenerateArticlePage() {
  const router = useRouter();
  const mountedRef = useRef(true);
  useEffect(() => { return () => { mountedRef.current = false; }; }, []);
  const [step, setStep] = useState(1);
  const [products, setProducts] = useState<Product[]>([]);
  const [selectedProduct, setSelectedProduct] = useState('');
  const [topics, setTopics] = useState<Topic[]>([]);
  const [selectedTopics, setSelectedTopics] = useState<Set<string>>(new Set());
  const [articlesPerTopic, setArticlesPerTopic] = useState(1);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [generatingArticles, setGeneratingArticles] = useState(false);
  const [genProgress, setGenProgress] = useState('');
  const [error, setError] = useState('');
  const [incomingKeywords, setIncomingKeywords] = useState<SelectedKeyword[]>([]);
  const [distillQuota, setDistillQuota] = useState<QuotaInfo | null>(null);
  const [showUpgrade, setShowUpgrade] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [recentArticles, setRecentArticles] = useState<{ id: string; title: string; topicTitle?: string }[]>([]);
  const [engines, setEngines] = useState<{ engineKey: string; engineName: string; publishAdvice: string; platformWeights: Record<string, number> | null }[]>([]);
  const [selectedEngine, setSelectedEngine] = useState('');
  const [selectedPlatform, setSelectedPlatform] = useState('');
  const [topicProvider, setTopicProvider] = useState('');
  const [articleProvider, setArticleProvider] = useState('');
  const preferredProviderLabel = usePreferredProviderLabel();
  const [articleIntent, setArticleIntent] = useState<'tutorial' | 'conversion' | 'case_study' | 'balanced'>('balanced');

  const user = getUser();
  const isFree = user?.planType === 'FREE';

  const TOPIC_JOB_KEY = 'topic_gen_job';
  const TOPIC_STATE_KEY = 'topic_gen_state';
  const ARTICLE_JOB_KEY = 'article_gen_job';

  useEffect(() => {
    if (!getUser()) { router.replace('/login'); return; }
    const raw = sessionStorage.getItem('selected_keywords');
    const pid = sessionStorage.getItem('selected_product_id');
    if (raw && pid) {
      try {
        const kws: SelectedKeyword[] = JSON.parse(raw);
        setIncomingKeywords(kws);
        setSelectedProduct(pid);
        sessionStorage.removeItem('selected_keywords');
        sessionStorage.removeItem('selected_product_id');
        // 带新关键词进来，清除旧缓存，从第一步干净状态开始
        sessionStorage.removeItem(TOPIC_STATE_KEY);
      } catch {}
    } else {
      restoreTopicState();
    }
    loadProducts().then(() => resumeJobs());
    loadDistillQuota();
    loadEngines();
  }, [router]);

  function restoreTopicState() {
    const saved = sessionStorage.getItem(TOPIC_STATE_KEY);
    if (!saved) return;
    try {
      const s = JSON.parse(saved);
      if (s.step) setStep(s.step);
      if (s.selectedProduct) setSelectedProduct(s.selectedProduct);
      if (s.topics?.length) setTopics(s.topics);
      if (s.selectedTopics?.length) setSelectedTopics(new Set(s.selectedTopics));
      if (s.articlesPerTopic) setArticlesPerTopic(s.articlesPerTopic);
    } catch {}
  }

  function saveTopicState() {
    sessionStorage.setItem(TOPIC_STATE_KEY, JSON.stringify({
      step, selectedProduct, topics, selectedTopics: Array.from(selectedTopics), articlesPerTopic,
    }));
  }

  useEffect(() => {
    if (topics.length > 0 || step > 1) {
      saveTopicState();
    }
  }, [step, selectedProduct, topics, selectedTopics, articlesPerTopic]);

  async function resumeJobs() {
    const topicJobId = sessionStorage.getItem(TOPIC_JOB_KEY);
    if (topicJobId) {
      await resumeTopicJob(topicJobId);
      return;
    }
    const articleJobRaw = sessionStorage.getItem(ARTICLE_JOB_KEY);
    if (articleJobRaw) {
      await resumeArticleJob(articleJobRaw);
    }
  }

  async function resumeTopicJob(jobId: string) {
    try {
      const check = await apiFetch<{ status: string }>(`/jobs/${jobId}`);
      if (check.status === 'completed' || check.status === 'failed') {
        sessionStorage.removeItem(TOPIC_JOB_KEY);
        if (check.status === 'completed' && selectedProduct) {
          const newTopics = await apiFetch<Topic[]>(`/topics?productId=${selectedProduct}&jobId=${jobId}`);
          setTopics(newTopics);
          setStep(2);
        }
        return;
      }
      setGenerating(true);
      setStep(2);
      setGenProgress('恢复话题生成进度...');
      await pollTopicJob(jobId);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setGenerating(false);
      setGenProgress('');
      sessionStorage.removeItem(TOPIC_JOB_KEY);
    }
  }

  async function resumeArticleJob(raw: string) {
    try {
      const state = JSON.parse(raw);
      if (!state.jobId) { sessionStorage.removeItem(ARTICLE_JOB_KEY); return; }
      const check = await apiFetch<{ status: string }>(`/jobs/${state.jobId}`);
      if (check.status === 'completed' || check.status === 'failed') {
        sessionStorage.removeItem(ARTICLE_JOB_KEY);
        if (check.status === 'completed' && mountedRef.current) {
          sessionStorage.setItem('just_generated_articles', '1');
          sessionStorage.removeItem('last_viewed_content');
          router.push('/content');
        }
        return;
      }
      setGeneratingArticles(true);
      setStep(3);
      setGenProgress(`恢复文章生成进度 (${state.completed || 0}/${state.total || '?'})...`);
      let finalStatus = '';
      for (let attempts = 0; attempts < 150; attempts++) {
        await new Promise((r) => setTimeout(r, 2000));
        try {
          const job = await apiFetch<{ status: string; progress: number }>(`/jobs/${state.jobId}`);
          if (job.status === 'completed' || job.status === 'failed') { finalStatus = job.status; break; }
          const pct = job.progress ?? 0;
          if (pct < 70) setGenProgress(`恢复文章生成中... LLM 写作中`);
          else setGenProgress(`恢复文章生成中... 即将完成`);
        } catch {}
      }
      if (!finalStatus) {
        try {
          const last = await apiFetch<{ status: string }>(`/jobs/${state.jobId}`);
          finalStatus = last.status;
        } catch {}
      }
      sessionStorage.removeItem(ARTICLE_JOB_KEY);
      if ((finalStatus === 'completed' || finalStatus === 'failed') && mountedRef.current) {
        sessionStorage.setItem('just_generated_articles', '1');
        sessionStorage.removeItem('last_viewed_content');
        router.push('/content');
      }
    } catch {
      sessionStorage.removeItem(ARTICLE_JOB_KEY);
    } finally {
      setGeneratingArticles(false);
      setGenProgress('');
    }
  }

  async function loadDistillQuota() {
    try {
      const data = await apiFetch<{ usage: { distills: QuotaInfo } }>('/subscription');
      setDistillQuota(data.usage.distills);
    } catch {}
  }


  async function loadEngines() {
    try {
      const data = await apiFetch<{ engineKey: string; engineName: string; publishAdvice: string; platformWeights: Record<string, number> | null }[]>('/topics/engines');
      setEngines(data);
      // 默认选中通用模式
      if (data.some(e => e.engineKey === '_general')) {
        setSelectedEngine(prev => prev || '_general');
      }
    } catch {}
  }

  async function loadProducts() {
    try {
      const data = await apiFetch<Product[]>('/company/products');
      setProducts(data);
      if (data.length > 0 && !selectedProduct) setSelectedProduct(data[0].id);
    } catch {} finally { setLoading(false); }
  }

  async function pollTopicJob(jobId: string): Promise<void> {
    for (let attempts = 0; attempts < 75; attempts++) {
      await new Promise((r) => setTimeout(r, 2000));
      try {
        const job = await apiFetch<{ status: string; progress: number; error?: string }>(`/jobs/${jobId}`);
        if (job.progress < 30) setGenProgress('正在准备上下文...');
        else if (job.progress < 70) setGenProgress(`${topicProvider ? providerLabel(topicProvider) : (preferredProviderLabel || 'LLM')} 生成话题中...`);
        else setGenProgress('即将完成...');
        if (job.status === 'completed') {
          const newTopics = await apiFetch<Topic[]>(`/topics?productId=${selectedProduct}&jobId=${jobId}`);
          setTopics(newTopics);
          setSelectedTopics(new Set());
          sessionStorage.removeItem(TOPIC_JOB_KEY);
          return;
        }
        if (job.status === 'failed') {
          sessionStorage.removeItem(TOPIC_JOB_KEY);
          throw new Error(job.error || '选题生成失败，请检查LLM服务');
        }
      } catch (err: any) {
        if (err.message?.includes('选题生成失败') || err.message?.includes('LLM')) throw err;
      }
    }
    sessionStorage.removeItem(TOPIC_JOB_KEY);
    throw new Error('话题生成超时，请检查后端LLM服务是否正常');
  }

  async function handleGenerateTopics() {
    if (!selectedProduct) return;
    if (isFree && distillQuota && distillQuota.remaining <= 0) {
      setShowUpgrade(true);
      return;
    }
    setGenerating(true);
    setError('');
    const topicEffectiveLabel = topicProvider ? providerLabel(topicProvider) : (preferredProviderLabel || 'LLM');
    setGenProgress(`正在生成话题，${topicEffectiveLabel} 分析中...`);
    try {
      const body: any = { productId: selectedProduct, count: 10 };
      if (incomingKeywords.length > 0) {
        body.keywords = incomingKeywords.map(k => k.keyword);
      }
      if (topicProvider) body.provider = topicProvider;
      const data = await apiFetch<{ jobId: string }>('/topics/generate', {
        method: 'POST',
        body,
      });
      sessionStorage.setItem(TOPIC_JOB_KEY, data.jobId);
      saveTopicState();
      await pollTopicJob(data.jobId);
    } catch (err: any) {
      const msg = err.message || '';
      if (isQuotaError(msg)) {
        setShowUpgrade(true);
      } else {
        setError(msg);
      }
    }
    finally { setGenerating(false); setGenProgress(''); }
  }

  async function handleGenerateArticles() {
    if (selectedTopics.size === 0) return;
    setGeneratingArticles(true);
    setError('');
    setGenProgress('');
    const topicIds = Array.from(selectedTopics);

    if (selectedEngine) {
      setGenProgress('正在配置目标引擎优化...');
      for (const tid of topicIds) {
        try {
          await apiFetch(`/topics/${tid}`, {
            method: 'PATCH',
            body: { targetEngine: selectedEngine, targetPlatform: selectedPlatform || null },
          });
        } catch {}
      }
    }
    const total = topicIds.length * articlesPerTopic;
    let completed = 0;
    let failed = 0;
    let quotaExhausted = false;
    const generatedContentIds: string[] = [];

    try {
      for (let ti = 0; ti < topicIds.length && !quotaExhausted; ti++) {
        const tid = topicIds[ti];
        const topicObj = topics.find(t => t.id === tid);
        const topicLabel = topicObj?.title?.slice(0, 20) || `话题${ti + 1}`;

        for (let ai = 0; ai < articlesPerTopic; ai++) {
          const effectiveLabel = articleProvider ? providerLabel(articleProvider) : (preferredProviderLabel || 'LLM');
          setGenProgress(`正在生成 (${completed + 1}/${total})：${topicLabel}${articlesPerTopic > 1 ? ` 第${ai + 1}篇` : ''} — ${effectiveLabel} 写作中...`);

          try {
            let data: { jobId: string } | null = null;
            for (let genRetry = 0; genRetry < 3; genRetry++) {
              try {
                data = await apiFetch<{ jobId: string }>('/content/generate', {
                  method: 'POST',
                  body: { topicId: tid, provider: articleProvider || undefined, intent: articleIntent },
                });
                break;
              } catch (genErr: any) {
                console.warn(`[生成] 第${genRetry+1}次调用失败:`, genErr?.message);
                if (genRetry < 2) {
                  setGenProgress(`生成 (${completed + 1}/${total})：${topicLabel} — 等待服务恢复...`);
                  await new Promise((r) => setTimeout(r, 5000));
                } else {
                  throw genErr;
                }
              }
            }
            if (!data) throw new Error('创建生成任务失败');
            sessionStorage.setItem(ARTICLE_JOB_KEY, JSON.stringify({ jobId: data.jobId, completed, total }));

            let jobDone = false;
            let lastProgress = 0;
            let jobResult: { contentId?: string } | null = null;
            
            let pollErrors = 0;
            let debugInfo = '';
            for (let attempts = 0; attempts < 180; attempts++) {
              await new Promise((r) => setTimeout(r, 2000));
              try {
                const job = await apiFetch<{ status: string; progress: number; error?: string; result?: { contentId?: string } }>(`/jobs/${data.jobId}`);
                pollErrors = 0;
                lastProgress = job.progress ?? 0;
                debugInfo = `轮询#${attempts+1}: status=${job.status} progress=${lastProgress}`;
                const pollLabel = articleProvider ? providerLabel(articleProvider) : (preferredProviderLabel || 'LLM');
                if (lastProgress < 30) setGenProgress(`生成 (${completed + 1}/${total})：${topicLabel} — 准备上下文...`);
                else if (lastProgress < 70) setGenProgress(`生成 (${completed + 1}/${total})：${topicLabel} — ${pollLabel} 写作中...`);
                else setGenProgress(`生成 (${completed + 1}/${total})：${topicLabel} — 即将完成...`);

                if (job.status === 'completed') {
                  completed++;
                  jobDone = true;
                  if (job.result?.contentId) {
                    generatedContentIds.push(job.result.contentId);
                  }
                  break;
                }
                if (job.status === 'failed') {
                  if (lastProgress >= 70) { completed++; } else { failed++; }
                  jobDone = true;
                  break;
                }
              } catch (pollErr: any) {
                pollErrors++;
                debugInfo = `轮询#${attempts+1} 错误: ${pollErr?.message?.slice(0, 80)}`;
                setGenProgress(`生成 (${completed + 1}/${total})：${topicLabel} — ${debugInfo}`);
                console.warn(`[轮询] 第${attempts+1}次失败:`, pollErr?.message);
                if (pollErrors >= 5) {
                  await new Promise((r) => setTimeout(r, 5000));
                }
              }
            }

            if (!jobDone) {
              for (let retry = 0; retry < 15; retry++) {
                await new Promise((r) => setTimeout(r, 3000));
                try {
                  const finalCheck = await apiFetch<{ status: string; progress: number; result?: { contentId?: string } }>(`/jobs/${data.jobId}`);
                  if (finalCheck.status === 'completed') {
                    completed++;
                    jobDone = true;
                    if (finalCheck.result?.contentId) {
                      generatedContentIds.push(finalCheck.result.contentId);
                    }
                    break;
                  }
                  if (finalCheck.status === 'failed') {
                    if ((finalCheck.progress ?? 0) >= 70) { completed++; jobDone = true; }
                    else { failed++; jobDone = true; }
                    break;
                  }
                } catch (retryErr: any) {
                  console.warn(`[重试轮询] 第${retry+1}次失败:`, retryErr?.message);
                }
              }
            }
            
            if (!jobDone) {
              if (lastProgress >= 70) { completed++; } else { failed++; }
            }
          } catch (err: any) {
            const msg = err.message || '';
            if (isQuotaError(msg)) {
              quotaExhausted = true;
              setShowUpgrade(true);
              break;
            }
            setError(`生成失败: ${msg}`);
            failed++;
          }
        }
      }

      sessionStorage.removeItem(ARTICLE_JOB_KEY);
      if (completed > 0 && mountedRef.current) {
        setGenProgress('');
        setSuccessMsg(`🎉 成功生成 ${completed} 篇文章${failed > 0 ? `，${failed} 篇失败` : ''}！即将跳转到文章管理...`);
        sessionStorage.setItem('just_generated_articles', String(completed));
        sessionStorage.removeItem('last_viewed_content');
        if (generatedContentIds.length > 0) {
          sessionStorage.setItem('just_generated_content_ids', JSON.stringify(generatedContentIds));
          sessionStorage.setItem('latest_generated_content_id', generatedContentIds[generatedContentIds.length - 1]);
        }
        if (quotaExhausted) {
          sessionStorage.setItem('gen_warning', `配额不足，本次成功生成 ${completed}/${total} 篇，升级套餐可生成更多`);
        }
        await new Promise(r => setTimeout(r, 2500));
        if (mountedRef.current) router.push('/content');
      } else if (quotaExhausted) {
        // error already set above
      } else {
        // 不显示失败提示，而是查询最新文章展示在页面上
        setGenProgress('');
        try {
          const latest = await apiFetch<{ id: string; title: string; topicTitle?: string }[]>('/content');
          if (latest && latest.length > 0) {
            setRecentArticles(latest.slice(0, 10));
          }
        } catch {}
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setGeneratingArticles(false);
      setGenProgress('');
      sessionStorage.removeItem(ARTICLE_JOB_KEY);
    }
  }

  function toggleTopic(id: string) {
    setSelectedTopics(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }

  function toggleAll() {
    if (selectedTopics.size === topics.length) {
      setSelectedTopics(new Set());
    } else {
      setSelectedTopics(new Set(topics.map(t => t.id)));
    }
  }

  if (loading) return <div className="flex items-center justify-center min-h-[400px] text-muted-foreground">加载中...</div>;

  return (
    <>
    {showUpgrade && <UpgradeModal onClose={() => setShowUpgrade(false)} />}
    <div className="max-w-[900px] mx-auto space-y-6">
      <div>
        <h1 className="text-lg font-bold text-foreground flex items-center gap-2">
          <FileEdit size={20} className="text-foreground" /> 生成文章
        </h1>
        <p className="text-sm text-muted-foreground mt-1">选择转化目标和文章标题，批量生成GEO优化文章</p>
      </div>

      <div className="p-3 rounded-lg bg-muted/50 border border-border text-xs text-muted-foreground leading-relaxed space-y-1">
        <p><span className="text-foreground font-medium">文章标题</span> = 文章的选题方向。AI 会根据蒸馏关键词生成标题，每个标题都包含你选的关键词。</p>
        <p><span className="text-foreground font-medium">生成文章</span>时，AI 会把企业名称、产品、行业、关键词、知识库内容全部融合写入，自动完成品牌植入和 SEO 优化。</p>
      </div>

      {successMsg && (
        <div className="flex items-center gap-2 p-4 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-sm text-emerald-600 font-medium animate-pulse">
          <Check size={16} className="flex-shrink-0" /> {successMsg}
        </div>
      )}

      {error && (
        <div className="flex items-center gap-2 p-3 rounded-lg bg-destructive/10 border border-destructive/20 text-sm text-destructive">
          <AlertCircle size={14} /> {error}
        </div>
      )}

      {/* 步骤指示器 */}
      <div className="flex items-center gap-4">
        {[
          { n: 1, label: '选择转化目标' },
          { n: 2, label: '生成/选择标题' },
          { n: 3, label: '生成文章' },
        ].map((s, i, arr) => (
          <div key={s.n} className="flex items-center gap-2">
            <div className={`w-7 h-7 rounded-full text-xs font-bold flex items-center justify-center ${
              step >= s.n ? 'bg-foreground text-background' : 'bg-muted/80 text-muted-foreground'
            }`}>
              {step > s.n ? <Check size={14} /> : s.n}
            </div>
            <span className={`text-sm ${step >= s.n ? 'text-foreground font-medium' : 'text-muted-foreground'}`}>{s.label}</span>
            {i < arr.length - 1 && <ArrowRight size={14} className="text-muted-foreground/60 ml-2" />}
          </div>
        ))}
      </div>

      {/* Step 1: 选择转化目标（产品） */}
      {step === 1 && (
        <div className="bg-card rounded-lg border border-border p-6 space-y-4">
          <h2 className="text-sm font-bold text-foreground">选择转化目标</h2>
          {products.length === 0 ? (
            <div className="text-center py-8">
              <p className="text-sm text-muted-foreground mb-3">尚未添加转化目标</p>
              <Link href="/company" className="text-sm text-foreground hover:text-foreground">去添加 &rarr;</Link>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {products.map(p => (
                  <button
                    key={p.id}
                    onClick={() => setSelectedProduct(p.id)}
                    className={`text-left p-4 rounded-lg border-2 transition-colors cursor-pointer ${
                      selectedProduct === p.id ? 'border-foreground bg-muted' : 'border-border hover:border-border'
                    }`}
                  >
                    <span className="text-sm font-medium text-foreground">{p.name}</span>
                  </button>
                ))}
              </div>

              {incomingKeywords.length > 0 && (
                <div className="p-4 bg-muted border border-foreground/20 rounded-lg space-y-2">
                  <div className="flex items-center gap-2 text-sm font-medium text-foreground">
                    <KeyRound size={14} />
                    已从蒸馏页带入 {incomingKeywords.length} 个关键词
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {incomingKeywords.map(kw => (
                      <span key={kw.id} className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded-md bg-card border border-foreground/20 text-foreground">
                        {kw.keyword}
                        {kw.score != null && (
                          <span className={`text-[10px] font-medium ${kw.score >= 0.8 ? 'text-emerald-600' : kw.score >= 0.6 ? 'text-amber-600' : 'text-muted-foreground'}`}>
                            {(kw.score * 100).toFixed(0)}分
                          </span>
                        )}
                      </span>
                    ))}
                  </div>
                  <p className="text-xs text-foreground">这些关键词将用于生成文章标题和内容</p>
                </div>
              )}

              <div className="flex justify-end">
                <button
                  onClick={() => { setTopics([]); setSelectedTopics(new Set()); setStep(2); }}
                  disabled={!selectedProduct}
                  className="px-5 py-2 text-sm text-white bg-indigo-500 rounded-lg hover:bg-indigo-600 transition-colors cursor-pointer disabled:opacity-50"
                >
                  下一步
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {/* Step 2: 选择话题 */}
      {step === 2 && (
        <div className="bg-card rounded-lg border border-border p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-foreground">选择文章标题</h2>
            <div className="flex items-center gap-2">
              <button onClick={() => setStep(1)} className="text-xs text-muted-foreground hover:text-muted-foreground cursor-pointer">上一步</button>
              <ModelSelector value={topicProvider} onChange={setTopicProvider} />
              <button
                onClick={handleGenerateTopics}
                disabled={generating}
                className="px-3 py-1.5 text-xs text-white bg-indigo-500 rounded-lg hover:bg-indigo-600 transition-colors cursor-pointer disabled:opacity-50 flex items-center gap-1"
              >
                {generating && <Loader2 size={12} className="animate-spin" />}
                {generating ? 'AI生成中...' : '生成新标题'}
              </button>
            </div>
          </div>

          {incomingKeywords.length > 0 && (
            <div className="p-4 bg-muted border border-foreground/20 rounded-lg space-y-2">
              <div className="flex items-center gap-2 text-sm font-medium text-foreground">
                <KeyRound size={14} />
                已从蒸馏页带入 {incomingKeywords.length} 个关键词
              </div>
              <div className="flex flex-wrap gap-1.5">
                {incomingKeywords.map(kw => (
                  <span key={kw.id} className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded-md bg-card border border-foreground/20 text-foreground">
                    {kw.keyword}
                    {kw.score != null && (
                      <span className={`text-[10px] font-medium ${kw.score >= 0.8 ? 'text-emerald-600' : kw.score >= 0.6 ? 'text-amber-600' : 'text-muted-foreground'}`}>
                        {(kw.score * 100).toFixed(0)}分
                      </span>
                    )}
                  </span>
                ))}
              </div>
            </div>
          )}

          {genProgress && generating && (
            <div className="flex items-center gap-2 p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-sm text-emerald-600">
              <Loader2 size={14} className="animate-spin flex-shrink-0 text-emerald-500" />
              <div className="flex flex-col">
                <span>{genProgress}</span>
                <span className="text-xs text-emerald-600/80">预计 1-3 分钟，请稍等。</span>
              </div>
            </div>
          )}

          {topics.length === 0 && !generating ? (
            <div className="text-center py-8">
              <p className="text-sm text-muted-foreground">暂无标题，请先点击「生成新标题」或到「关键词蒸馏」页蒸馏关键词</p>
            </div>
          ) : topics.length > 0 ? (
            <>
              <div className="flex items-center gap-2 mb-2">
                <button onClick={toggleAll} className="text-xs text-foreground hover:text-foreground cursor-pointer">
                  {selectedTopics.size === topics.length ? '取消全选' : '全选'}
                </button>
                <span className="text-xs text-muted-foreground">已选 {selectedTopics.size}/{topics.length}</span>
              </div>
              <div className="space-y-2 max-h-[400px] overflow-y-auto">
                {topics.map(t => (
                  <div
                    key={t.id}
                    onClick={() => toggleTopic(t.id)}
                    className={`p-3 rounded-lg border cursor-pointer transition-colors ${
                      selectedTopics.has(t.id) ? 'border-foreground bg-muted' : 'border-border hover:border-border'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div className={`w-5 h-5 rounded border-2 flex items-center justify-center flex-shrink-0 ${
                        selectedTopics.has(t.id) ? 'border-foreground bg-foreground text-background' : 'border-border'
                      }`}>
                        {selectedTopics.has(t.id) && <Check size={12} className="text-background" />}
                      </div>
                      <div className="flex-1">
                        <h3 className="text-sm font-medium text-foreground">{t.title}</h3>
                        <div className="flex items-center gap-2 mt-1">
                          {t.angle && <span className="text-[10px] px-1.5 py-0.5 rounded bg-muted/80 text-muted-foreground">{angleLabels[t.angle] || t.angle}</span>}
                          {t.estimatedScore != null && <span className="text-[10px] text-muted-foreground">预估分 {(t.estimatedScore * 100).toFixed(0)}</span>}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
              <div className="flex justify-end">
                <button
                  onClick={() => setStep(3)}
                  disabled={selectedTopics.size === 0}
                  className="px-5 py-2 text-sm text-white bg-indigo-500 rounded-lg hover:bg-indigo-600 transition-colors cursor-pointer disabled:opacity-50"
                >
                  下一步
                </button>
              </div>
            </>
          ) : null}
        </div>
      )}

      {/* Step 3: 生成文章 */}
      {step === 3 && (
        <div className="bg-card rounded-lg border border-border p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-foreground">生成文章</h2>
            <button onClick={() => setStep(2)} className="text-xs text-muted-foreground hover:text-muted-foreground cursor-pointer">上一步</button>
          </div>

          <div className="space-y-3">
            <div className="p-3 bg-muted rounded-lg text-sm text-muted-foreground space-y-1.5">
              <p>已选择 <span className="font-bold text-foreground">{selectedTopics.size}</span> 个标题</p>
              <div className="flex flex-wrap gap-1.5">
                {topics.filter(t => selectedTopics.has(t.id)).map(t => (
                  <span key={t.id} className="text-xs px-2 py-0.5 rounded bg-card border border-border text-foreground">{t.title}</span>
                ))}
              </div>
            </div>
            {/* 目标引擎选择 */}
            <div>
              <label className="text-sm font-medium text-foreground block mb-2">选择希望被推荐的 AI 引擎</label>
              <p className="text-xs text-muted-foreground mb-2">选择后，文章结构和内容策略将自动适配该引擎的引用偏好，提升被引用概率</p>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                {engines.map(e => (
                  <button
                    key={e.engineKey}
                    onClick={() => { setSelectedEngine(e.engineKey); setSelectedPlatform(''); }}
                    className={`p-2.5 rounded-lg border text-left transition-all cursor-pointer text-xs ${
                      selectedEngine === e.engineKey ? 'border-foreground bg-foreground/5 ring-1 ring-foreground/20 font-medium' : 'border-border hover:border-foreground/30'
                    }`}
                  >
                    {e.engineName}
                  </button>
                ))}
              </div>
            </div>

            {/* 发布平台选择（根据引擎推荐） */}
            {selectedEngine && (() => {
              const eng = engines.find(e => e.engineKey === selectedEngine);
              const platforms = eng?.platformWeights ? Object.keys(eng.platformWeights) : [];
              return platforms.length > 0 ? (
                <div>
                  <label className="text-sm font-medium text-foreground block mb-2">推荐发布平台</label>
                  <p className="text-xs text-muted-foreground mb-2">基于「{eng?.engineName}」的引用权重排列，选择文章将要发布的平台</p>
                  <div className="flex flex-wrap gap-2">
                    {platforms.map(p => {
                      const weight = eng?.platformWeights?.[p];
                      return (
                        <button
                          key={p}
                          onClick={() => setSelectedPlatform(selectedPlatform === p ? '' : p)}
                          className={`px-3 py-1.5 rounded-lg border text-xs transition-all cursor-pointer ${
                            selectedPlatform === p ? 'border-foreground bg-foreground/5 ring-1 ring-foreground/20 font-medium' : 'border-border hover:border-foreground/30'
                          }`}
                        >
                          {p} {weight ? `(${weight}%)` : ''}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null;
            })()}

            {/* 文章意图选择 */}
            <div>
              <label className="text-sm font-medium text-foreground block mb-1">文章目的</label>
              <p className="text-xs text-muted-foreground mb-2">决定品牌出现频次与首段风格；「教程」以方法论为主，品牌仅文末出现；「转化」品牌全文自然融入</p>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                {([
                  { value: 'tutorial',    label: '教程/解读', desc: '方法为主，弱品牌' },
                  { value: 'balanced',    label: '均衡（默认）', desc: '方法与品牌兼顾' },
                  { value: 'conversion',  label: '品牌转化', desc: '品牌全文融入' },
                  { value: 'case_study',  label: '案例背书', desc: '案例+品牌强露出' },
                ] as const).map(opt => (
                  <button
                    key={opt.value}
                    onClick={() => setArticleIntent(opt.value)}
                    className={`p-2.5 rounded-lg border text-left transition-all cursor-pointer ${
                      articleIntent === opt.value
                        ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/30 ring-1 ring-indigo-400/30'
                        : 'border-border hover:border-foreground/30'
                    }`}
                  >
                    <div className={`text-xs font-medium ${articleIntent === opt.value ? 'text-indigo-600 dark:text-indigo-400' : 'text-foreground'}`}>{opt.label}</div>
                    <div className="text-[10px] text-muted-foreground mt-0.5">{opt.desc}</div>
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-4 flex-wrap">
              <div>
                <label className="text-sm text-muted-foreground block mb-1">每个标题生成文章数</label>
                <select
                  value={articlesPerTopic}
                  onChange={e => setArticlesPerTopic(Number(e.target.value))}
                  className="px-3 py-2 rounded-lg border border-border bg-card text-foreground text-sm cursor-pointer focus:outline-none focus:ring-2 focus:ring-foreground/20"
                >
                  {[1, 2, 3, 5].map(n => (
                    <option key={n} value={n} className="bg-card text-foreground">
                      {n} 篇
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-sm text-muted-foreground block mb-1">使用模型</label>
                <ModelSelector value={articleProvider} onChange={setArticleProvider} />
              </div>
            </div>
            <div className="p-3 bg-muted rounded-lg text-sm text-foreground">
              将生成 <span className="font-bold">{selectedTopics.size * articlesPerTopic}</span> 篇文章
              {selectedEngine && selectedEngine !== '_general' && <span>，针对「{engines.find(e => e.engineKey === selectedEngine)?.engineName}」引擎优化</span>}
              {selectedPlatform && <span>，建议发布到「{selectedPlatform}」</span>}
            </div>
          </div>

          {genProgress && (
            <div className="flex items-center gap-2 p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-sm text-emerald-600">
              <Loader2 size={14} className="animate-spin flex-shrink-0 text-emerald-500" />
              <div className="flex flex-col">
                <span>{genProgress}</span>
                <span className="text-xs text-emerald-600/80">预计 1-3 分钟，请稍等。</span>
              </div>
            </div>
          )}

          {recentArticles.length > 0 && (
            <div className="space-y-2">
              <p className="text-sm font-medium text-foreground">已生成的文章（点击进入文章管理页编辑）</p>
              <div className="space-y-1.5">
                {recentArticles.map(a => (
                  <Link
                    key={a.id}
                    href={`/content/${a.id}`}
                    className="flex items-center gap-2 p-2.5 rounded-lg border border-border bg-muted hover:border-foreground/30 hover:bg-muted/80 transition-colors"
                  >
                    <span className="text-sm text-foreground truncate flex-1">{a.title}</span>
                    <ArrowRight size={14} className="text-muted-foreground flex-shrink-0" />
                  </Link>
                ))}
              </div>
              <Link href="/content" className="text-xs text-indigo-500 hover:text-indigo-600 font-medium">
                查看全部文章 →
              </Link>
            </div>
          )}

          <div className="flex justify-end">
            <button
              onClick={handleGenerateArticles}
              disabled={generatingArticles}
              className="px-6 py-2.5 text-sm text-white bg-indigo-500 rounded-lg hover:bg-indigo-600 transition-colors cursor-pointer disabled:opacity-50 flex items-center gap-2"
            >
              {generatingArticles && <Loader2 size={14} className="animate-spin" />}
              {generatingArticles ? '生成中...' : '生成文章'}
            </button>
          </div>
        </div>
      )}
    </div>
    </>
  );
}



