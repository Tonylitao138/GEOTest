'use client';

import { useState, useEffect } from 'react';
import { Cpu, Clock, Zap, AlertTriangle } from 'lucide-react';
import { apiFetch } from '@/lib/api';

interface ProviderStat { provider: string; calls: number; avgLatencyMs: number; totalTokens: number }
interface PurposeStat { purpose: string; calls: number }
interface ErrorItem { id: string; provider: string; model: string; purpose: string; errorMsg: string | null; createdAt: string }

const PURPOSE_LABELS: Record<string, string> = {
  content_generate: '文章生成',
  content_regenerate: '文章重新生成',
  topic_generate: '话题生成',
  keyword_distill: '关键词蒸馏',
  keyword_verify: '关键词验证',
  citation_monitor: '引用监测',
  doc_summary: '文档摘要',
  indexing_verify: '收录验证',
};

function formatPurposeDisplay(purpose: string): string {
  const key = purpose.toLowerCase();
  const label = PURPOSE_LABELS[key];
  return label ? `${purpose}（${label}）` : purpose;
}

interface LLMStats {
  byProvider: ProviderStat[];
  byPurpose: PurposeStat[];
  recentErrors: ErrorItem[];
}

export default function AdminLLMPage() {
  const [data, setData] = useState<LLMStats | null>(null);

  useEffect(() => {
    apiFetch<LLMStats>('/admin/llm-stats').then(setData);
  }, []);

  if (!data) {
    return <div className="flex items-center justify-center h-64 text-muted-foreground">加载中…</div>;
  }

  const totalCalls = data.byProvider.reduce((s, p) => s + p.calls, 0);
  const purposeStats = [...data.byPurpose]
    .sort((a, b) => b.calls - a.calls)
    .map((p) => ({
      ...p,
      pct: totalCalls > 0 ? (p.calls / totalCalls) * 100 : 0,
    }));

  return (
    <div className="space-y-6 max-w-[1200px]">
      <h1 className="text-xl font-bold text-foreground">LLM 监控 <span className="text-sm text-muted-foreground font-normal">（近 7 天）</span></h1>

      {/* Provider 卡片 */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {data.byProvider.map((p) => (
          <div key={p.provider} className="bg-card border border-border rounded-lg p-5">
            <div className="flex items-center justify-between mb-3">
              <span className="text-sm font-medium text-foreground">{p.provider}</span>
              <Cpu size={16} className="text-foreground" />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <p className="text-lg font-bold text-foreground">{p.calls}</p>
                <p className="text-[10px] text-muted-foreground flex items-center gap-1"><Zap size={10} />调用</p>
              </div>
              <div>
                <p className="text-lg font-bold text-foreground">{p.avgLatencyMs}ms</p>
                <p className="text-[10px] text-muted-foreground flex items-center gap-1"><Clock size={10} />延迟</p>
              </div>
              <div>
                <p className="text-lg font-bold text-foreground">{(p.totalTokens / 1000).toFixed(1)}k</p>
                <p className="text-[10px] text-muted-foreground">消耗 Token</p>
              </div>
            </div>
          </div>
        ))}
        {data.byProvider.length === 0 && (
          <div className="col-span-3 text-center py-8 text-muted-foreground">暂无调用数据</div>
        )}
      </div>

      {/* 用途分布 */}
      <div className="bg-card border border-border rounded-lg p-5">
        <h3 className="text-sm font-medium text-muted-foreground/60 mb-4">调用用途分布</h3>
        <div className="grid grid-cols-[320px_1fr_80px] gap-3 px-2 pb-2 text-[11px] text-muted-foreground">
          <span>用途（中文说明）</span>
          <span>调用占比</span>
          <span className="text-right">调用次数</span>
        </div>
        <div className="space-y-1.5">
          {purposeStats.map((p) => {
            return (
              <div key={p.purpose} className="grid grid-cols-[320px_1fr_80px] items-center gap-3 rounded-md px-2 py-1.5 hover:bg-muted/30">
                <span
                  className="truncate text-xs text-muted-foreground font-mono"
                  title={formatPurposeDisplay(p.purpose)}
                >
                  {formatPurposeDisplay(p.purpose)}
                </span>
                <div className="flex items-center gap-2">
                  <div className="flex-1 h-5 bg-muted rounded-full overflow-hidden">
                    <div className="h-full bg-foreground/80 rounded-full transition-all" style={{ width: `${p.pct}%` }} />
                  </div>
                  <span className="w-12 text-right text-[11px] text-muted-foreground">{p.pct.toFixed(1)}%</span>
                </div>
                <span className="text-xs text-muted-foreground text-right">{p.calls}</span>
              </div>
            );
          })}
        </div>
        <div className="mt-4 rounded-md border border-border bg-muted/20 px-3 py-2 text-xs text-muted-foreground leading-5">
          说明：调用占比 = 当前用途调用次数 / 近 7 天总调用次数。总调用次数口径与上方 Provider 卡片一致（各 Provider 调用次数之和），列表按调用次数从高到低排序。
        </div>
      </div>

      {/* 最近错误 */}
      <div className="bg-card border border-border rounded-lg p-5">
        <h3 className="text-sm font-medium text-muted-foreground/60 mb-4 flex items-center gap-2">
          <AlertTriangle size={14} className="text-amber-400" />
          最近失败调用
        </h3>
        {data.recentErrors.length === 0 ? (
          <p className="text-sm text-muted-foreground py-4 text-center">暂无错误</p>
        ) : (
          <div className="space-y-2 max-h-64 overflow-y-auto">
            {data.recentErrors.map((e) => (
              <div key={e.id} className="flex items-start gap-3 p-3 bg-muted/50 rounded-lg">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-xs font-medium text-muted-foreground/60">{e.provider} / {e.model}</span>
                    <span className="text-[10px] px-1.5 py-0.5 bg-gray-700 text-muted-foreground rounded">{formatPurposeDisplay(e.purpose)}</span>
                  </div>
                  <p className="text-xs text-destructive truncate">{e.errorMsg || '未知错误'}</p>
                </div>
                <span className="text-[10px] text-muted-foreground whitespace-nowrap">{new Date(e.createdAt).toLocaleString('zh-CN')}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
