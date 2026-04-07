'use client';

import { useState, useEffect, useMemo, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { apiFetch } from '@/lib/api';
import { getUser } from '@/lib/auth';
import { Search, X, Tag, Trash2, Send } from 'lucide-react';
import Link from 'next/link';

interface TopicKeywords {
  main?: string[];
  longTail?: string[];
}

interface ContentItem {
  id: string;
  title: string;
  content?: string;
  wordCount?: number;
  status: string;
  llmProvider?: string;
  topicTitle?: string;
  topicKeywords?: TopicKeywords;
  productName?: string;
  qualityCheck?: { status: string; score: number | null };
  createdAt: string;
}

function ContentPageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const topicId = searchParams.get('topicId');
  const [contents, setContents] = useState<ContentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [checkingId, setCheckingId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [lastViewedId, setLastViewedId] = useState<string | null>(null);
  const [lastVersionLabel, setLastVersionLabel] = useState<string | null>(null);
  const [lastVersionWordCount, setLastVersionWordCount] = useState<string | null>(null);
  const [lastVersionLlm, setLastVersionLlm] = useState<string | null>(null);
  const [justGenerated, setJustGenerated] = useState<number>(0);
  const [genWarning, setGenWarning] = useState('');
  const [justGeneratedIds, setJustGeneratedIds] = useState<string[]>([]);
  const [latestGeneratedId, setLatestGeneratedId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    if (!getUser()) { router.replace('/login'); return; }
    const jg = sessionStorage.getItem('just_generated_articles');
    if (jg) {
      setJustGenerated(Number(jg) || 0);
      sessionStorage.removeItem('just_generated_articles');
    }
    const gw = sessionStorage.getItem('gen_warning');
    if (gw) {
      setGenWarning(gw);
      sessionStorage.removeItem('gen_warning');
    }
    const jgIds = sessionStorage.getItem('just_generated_content_ids');
    if (jgIds) {
      try {
        setJustGeneratedIds(JSON.parse(jgIds));
      } catch {}
      sessionStorage.removeItem('just_generated_content_ids');
    }
    const latestId = sessionStorage.getItem('latest_generated_content_id');
    if (latestId) {
      setLatestGeneratedId(latestId);
      sessionStorage.removeItem('latest_generated_content_id');
    }
    const lvId = sessionStorage.getItem('last_viewed_content');
    if (lvId) setLastViewedId(lvId);
    const lvLabel = sessionStorage.getItem('last_viewed_version_label');
    if (lvLabel) setLastVersionLabel(lvLabel);
    const lvWc = sessionStorage.getItem('last_viewed_version_wordcount');
    if (lvWc) setLastVersionWordCount(lvWc);
    const lvLlm = sessionStorage.getItem('last_viewed_version_llm');
    if (lvLlm) setLastVersionLlm(lvLlm);
    loadContents();
  }, [router, topicId]);

  async function loadContents() {
    try {
      const url = topicId ? `/content?topicId=${topicId}` : '/content';
      const data = await apiFetch<ContentItem[]>(url);
      setContents(data);
    } catch {} finally {
      setLoading(false);
    }
  }

  async function handleGenerate() {
    if (!topicId) return;
    setGenerating(true);
    setError('');
    try {
      const data = await apiFetch<{ jobId: string }>('/content/generate', {
        method: 'POST',
        body: { topicId },
      });
      const jobId = data.jobId;
      const poll = async () => {
        for (let attempts = 0; attempts < 75; attempts++) {
          await new Promise((r) => setTimeout(r, 2000));
          try {
            const job = await apiFetch<{ status: string }>(`/jobs/${jobId}`);
            if (job.status === 'completed') {
              await loadContents();
              setGenerating(false);
              return;
            }
            if (job.status === 'failed') {
              setError('内容生成失败');
              setGenerating(false);
              return;
            }
          } catch {}
        }
        setError('生成超时，请刷新列表查看');
        setGenerating(false);
      };
      poll();
    } catch (err: any) {
      setError(err.message);
      setGenerating(false);
    }
  }

  async function handleDelete(contentId: string) {
    if (deletingId) return;
    if (!confirm('确定删除此文章？删除后不可恢复。')) return;
    setDeletingId(contentId);
    try {
      await apiFetch(`/content/${contentId}`, { method: 'DELETE' });
      await loadContents();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setDeletingId(null);
    }
  }

  async function handleCheck(contentId: string) {
    setCheckingId(contentId);
    try {
      const body: { contentId: string; version?: number } = { contentId };
      if (contentId === lastViewedId) {
        const savedVer = sessionStorage.getItem(`content_version_${contentId}`);
        const verNum = savedVer ? Number(savedVer) : NaN;
        if (!isNaN(verNum) && verNum > 0) body.version = verNum;
      }
      await apiFetch('/quality/check', { method: 'POST', body });
      await loadContents();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setCheckingId(null);
    }
  }

  const filtered = useMemo(() => {
    if (!searchTerm.trim()) return contents;
    const term = searchTerm.trim().toLowerCase();
    return contents.filter((item) => {
      if (item.title?.toLowerCase().includes(term)) return true;
      if (item.topicTitle?.toLowerCase().includes(term)) return true;
      const kws = item.topicKeywords;
      if (kws?.main?.some((k) => k.toLowerCase().includes(term))) return true;
      if (kws?.longTail?.some((k) => k.toLowerCase().includes(term))) return true;
      if (item.content?.toLowerCase().includes(term)) return true;
      return false;
    });
  }, [contents, searchTerm]);

  function getAllKeywords(kws?: TopicKeywords): string[] {
    if (!kws) return [];
    return [...(kws.main || []), ...(kws.longTail || [])];
  }

  const statusLabels: Record<string, string> = {
    DRAFT: '草稿',
    GENERATING: '生成中',
    GENERATED: '已生成',
    CHECKED: '已检查',
    PUBLISHED: '已发布',
    FAILED: '生成失败',
  };

  const statusColors: Record<string, string> = {
    DRAFT: 'text-muted-foreground',
    GENERATING: 'text-foreground/80',
    GENERATED: 'text-foreground',
    CHECKED: 'text-emerald-600',
    PUBLISHED: 'text-foreground',
    FAILED: 'text-destructive',
  };

  if (loading) return <div className="flex items-center justify-center min-h-[400px] text-muted-foreground">加载中...</div>;

  return (
    <div className="space-y-5 max-w-5xl mx-auto">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-lg font-bold text-foreground">文章管理</h1>
        <div className="flex items-center gap-3">
          <span className="text-xs text-muted-foreground">{contents.length} 篇文章</span>
          {contents.some(c => c.status === 'GENERATED' || c.status === 'CHECKED') && (
            <Link href="/publish" className="flex items-center gap-1.5 text-xs font-medium text-white bg-indigo-500 px-3 py-1.5 rounded-md hover:bg-indigo-600 transition-colors shadow-none">
              <Send size={12} />
              去发布 →
            </Link>
          )}
        </div>
      </div>

      {error && <div className="p-3 rounded-lg bg-destructive/10 border border-destructive/20 text-sm text-destructive">{error}</div>}

      {justGenerated > 0 && (
        <div className="p-4 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-sm text-emerald-600 flex items-center justify-between">
          <span className="font-medium">🎉 成功生成 {justGenerated} 篇文章！最新文章已高亮显示。</span>
          <button onClick={() => { setJustGenerated(0); setLatestGeneratedId(null); }} className="text-xs text-emerald-600/60 hover:text-emerald-600 cursor-pointer">关闭</button>
        </div>
      )}

      {genWarning && (
        <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/20 text-sm text-amber-600 flex items-center justify-between">
          <span>{genWarning}</span>
          <button onClick={() => setGenWarning('')} className="text-xs text-amber-600/60 hover:text-amber-600 cursor-pointer">关闭</button>
        </div>
      )}

      {/* 搜索栏 */}
      {contents.length > 0 && (
        <div className="relative">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="搜索关键词、标题或内容..."
            className="w-full pl-9 pr-9 py-2.5 text-sm border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-foreground/20 focus:border-foreground bg-card"
          />
          {searchTerm && (
            <button onClick={() => setSearchTerm('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-muted-foreground cursor-pointer">
              <X size={14} />
            </button>
          )}
        </div>
      )}

      {searchTerm && (
        <div className="text-xs text-muted-foreground">
          找到 <span className="font-medium text-foreground">{filtered.length}</span> 篇匹配「{searchTerm}」的文章
        </div>
      )}

      {topicId && (
        <div className="flex flex-col gap-1">
          <button onClick={handleGenerate} disabled={generating} className="w-fit px-4 py-2 rounded-lg bg-foreground text-background text-sm font-medium hover:bg-foreground/90 disabled:opacity-50 cursor-pointer">
            {generating ? '生成中...' : '为此选题生成内容'}
          </button>
          {generating && <span className="text-xs text-muted-foreground">生成中，完成后将自动刷新列表，可继续浏览本页</span>}
        </div>
      )}

      {filtered.length === 0 ? (
        <p className="text-sm text-muted-foreground py-8 text-center">
          {searchTerm ? `没有找到包含「${searchTerm}」的文章` : '暂无内容'}
          {!searchTerm && topicId ? '，点击上方按钮生成' : ''}
        </p>
      ) : (
        <div className="space-y-3">
          {filtered.map((item, idx) => {
            const keywords = getAllKeywords(item.topicKeywords);
            const isNew = justGeneratedIds.length > 0 ? justGeneratedIds.includes(item.id) : (justGenerated > 0 && idx < justGenerated);
            const isLatest = item.id === latestGeneratedId;
            const isViewed = item.id === lastViewedId;
            const highlight = isLatest
              ? 'border-emerald-500 ring-2 ring-emerald-300 bg-emerald-50/50 shadow-md'
              : isNew
                ? 'border-emerald-400 ring-2 ring-emerald-200 bg-emerald-50/30'
                : isViewed ? 'border-indigo-400 ring-1 ring-indigo-200' : 'border-border hover:border-border';
            return (
              <div
                key={item.id}
                ref={isLatest ? (el) => { if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' }); } : undefined}
                className={`p-4 bg-card border rounded-lg transition-colors ${highlight}`}
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-medium text-foreground truncate">{item.title}</h3>
                      {isLatest && (
                        <span className="text-[10px] text-white bg-emerald-500 px-2 py-0.5 rounded font-medium flex-shrink-0 animate-pulse">✨ 最新生成</span>
                      )}
                      {isNew && !isLatest && (
                        <span className="text-[10px] text-emerald-600 bg-emerald-500/10 px-1.5 py-0.5 rounded flex-shrink-0">新生成</span>
                      )}
                      {isViewed && !isNew && !isLatest && (
                        <span className="text-[10px] text-indigo-500 bg-indigo-500/10 px-1.5 py-0.5 rounded flex-shrink-0">
                          上次查看{lastVersionLabel ? ` · ${lastVersionLabel}` : ''}
                        </span>
                      )}
                    </div>

                    {/* 关键词显示 */}
                    {keywords.length > 0 && (
                      <div className="flex items-center gap-1.5 mt-2 flex-wrap">
                        <Tag size={11} className="text-foreground flex-shrink-0" />
                        {keywords.slice(0, 6).map((kw, idx) => (
                          <span
                            key={`${kw}-${idx}`}
                            onClick={() => setSearchTerm(kw)}
                            className={`text-[11px] px-1.5 py-0.5 rounded border cursor-pointer transition-colors ${
                              searchTerm && kw.toLowerCase().includes(searchTerm.toLowerCase())
                                ? 'border-foreground bg-muted/80 text-foreground font-medium'
                                : 'border-border bg-muted text-muted-foreground hover:border-foreground/30 hover:text-foreground'
                            }`}
                          >
                            {kw}
                          </span>
                        ))}
                        {keywords.length > 6 && (
                          <span className="text-[10px] text-muted-foreground">+{keywords.length - 6}</span>
                        )}
                      </div>
                    )}

                    <div className="flex items-center gap-3 mt-2 flex-wrap">
                      <span className={`text-xs ${statusColors[item.status] || ''}`}>{statusLabels[item.status] || item.status}</span>
                      {item.id === lastViewedId && lastVersionWordCount
                        ? <span className="text-xs text-indigo-500">{lastVersionWordCount} 字</span>
                        : item.wordCount ? <span className="text-xs text-muted-foreground">{item.wordCount} 字</span> : null}
                      {item.id === lastViewedId && lastVersionLlm
                        ? <span className="text-xs text-indigo-500">{lastVersionLlm}</span>
                        : item.llmProvider ? <span className="text-xs text-muted-foreground">{item.llmProvider}</span> : null}
                      {item.productName && <span className="text-xs text-muted-foreground">{item.productName}</span>}
                      {item.qualityCheck?.score != null && (
                        <span className={`text-xs ${item.qualityCheck.status === 'passed' ? 'text-emerald-600' : 'text-destructive'}`}>
                          质检 {item.qualityCheck.score} 分
                        </span>
                      )}
                      <span className="text-[10px] text-muted-foreground/60">{new Date(item.createdAt).toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 flex-shrink-0">
                    <button onClick={() => router.push(`/content/${item.id}`)} className="text-xs text-foreground hover:text-foreground font-medium cursor-pointer">查看</button>
                    {(item.status === 'GENERATED' || item.status === 'CHECKED') && (
                      <button onClick={() => handleCheck(item.id)} disabled={checkingId === item.id} className="text-xs text-amber-600 hover:text-amber-700 font-medium cursor-pointer">
                        {checkingId === item.id ? '检查中...' : item.status === 'CHECKED' ? '重新质检' : '质量检查'}
                      </button>
                    )}
                    <button onClick={() => handleDelete(item.id)} disabled={deletingId === item.id} className="text-muted-foreground/60 hover:text-destructive transition-colors disabled:opacity-40 disabled:cursor-not-allowed" title="删除文章">
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function ContentPage() {
  return (
    <Suspense>
      <ContentPageInner />
    </Suspense>
  );
}
