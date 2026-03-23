'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { apiFetch } from '@/lib/api';
import { getUser } from '@/lib/auth';
import { Search, Link as LinkIcon, FileText, ChevronRight, AlertCircle, CheckCircle, Info } from 'lucide-react';

// ===== 类型定义 =====

interface DimensionScore {
  score: number;
  weight: number;
  weighted: number;
  items: string[];
}

interface Deduction {
  rule: string;
  name: string;
  score: number;
  priority: 'P0' | 'P1' | 'P2';
  detail: string;
  fix: string;
}

interface HeadingNode {
  level: number;
  text: string;
  children: HeadingNode[];
}

interface CheckItem {
  rule: string;
  name: string;
  passed: boolean;
  detail: string;
  fix?: string;
}

interface AnalyzeResult {
  title: string;
  sourceUrl?: string;
  overallScore: number;
  passed: boolean;
  checks: CheckItem[];
  headings: HeadingNode[];
  grade?: 'A' | 'B' | 'C' | 'D' | 'F';
  dimensionScores?: {
    authority: DimensionScore;
    relevance: DimensionScore;
    structure: DimensionScore;
    userValue: DimensionScore;
  };
  deductions?: Deduction[];
}

interface UsageData {
  used: number;
  limit: number;
  unlimited: boolean;
}

// ===== 主组件 =====

export default function AnalyzePage() {
  const router = useRouter();
  const [mode, setMode] = useState<'url' | 'text'>('url');
  const [urlInput, setUrlInput] = useState('');
  const [textInput, setTextInput] = useState('');
  const [titleInput, setTitleInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<AnalyzeResult | null>(null);
  const [usage, setUsage] = useState<UsageData | null>(null);

  useEffect(() => {
    if (!getUser()) { router.replace('/login'); return; }
    loadUsage();
  }, [router]);

  async function loadUsage() {
    try {
      const data = await apiFetch<UsageData>('/geo-analyze/usage');
      setUsage(data);
    } catch {}
  }

  async function handleSubmit() {
    const hasInput = mode === 'url' ? urlInput.trim() : textInput.trim();
    if (!hasInput) {
      setError(mode === 'url' ? '请输入 URL' : '请输入文本内容');
      return;
    }

    setLoading(true);
    setError('');
    setResult(null);

    try {
      const body: Record<string, string> = {};
      if (mode === 'url') body.url = urlInput.trim();
      else body.text = textInput.trim();
      if (titleInput.trim()) body.title = titleInput.trim();

      const data = await apiFetch<AnalyzeResult>('/geo-analyze', { method: 'POST', body });
      setResult(data);
      await loadUsage();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div>
        <h1 className="text-xl font-semibold text-foreground">GEO 分析</h1>
        <p className="text-sm text-muted-foreground mt-1">输入 URL 或粘贴文本，获取多维度 GEO 评分与优化建议</p>
      </div>

      {/* 用量提示 */}
      {usage && !usage.unlimited && (
        <div className="flex items-center gap-2 p-3 rounded-lg bg-muted border border-border text-xs text-muted-foreground">
          <Info size={13} />
          本月已使用 {usage.used} / {usage.limit} 次分析
          {usage.used >= usage.limit && <span className="text-destructive font-medium ml-1">（已达上限，请升级套餐）</span>}
        </div>
      )}

      {/* 输入区 */}
      <div className="border border-border rounded-xl bg-card p-5 space-y-4">
        {/* 模式切换 */}
        <div className="flex gap-1 p-1 bg-muted rounded-lg w-fit">
          {([['url', '链接分析', LinkIcon], ['text', '文本分析', FileText]] as const).map(([m, label, Icon]) => (
            <button
              key={m}
              onClick={() => { setMode(m); setError(''); }}
              className={`flex items-center gap-1.5 px-4 py-1.5 rounded-md text-sm font-medium transition-colors cursor-pointer ${
                mode === m ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <Icon size={14} />
              {label}
            </button>
          ))}
        </div>

        {/* 标题输入（可选） */}
        <div>
          <label className="text-xs font-medium text-muted-foreground mb-1 block">文章标题（可选，留空则自动提取）</label>
          <input
            value={titleInput}
            onChange={(e) => setTitleInput(e.target.value)}
            placeholder="输入标题以获取更准确的相关性评分..."
            className="w-full px-3 py-2 text-sm border border-border rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-foreground/20"
          />
        </div>

        {/* URL / 文本输入 */}
        {mode === 'url' ? (
          <div className="space-y-2">
            <label className="text-xs font-medium text-muted-foreground block">目标 URL</label>
            <input
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSubmit()}
              placeholder="https://example.com/article..."
              className="w-full px-3 py-2 text-sm border border-border rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-foreground/20"
            />
            {/* 链接分析使用说明 */}
            <div className="rounded-lg border border-amber-200 bg-amber-50/60 dark:border-amber-900/40 dark:bg-amber-950/20 p-3 space-y-1.5">
              <div className="flex items-center gap-1.5 text-xs font-medium text-amber-700 dark:text-amber-400">
                <Info size={13} />
                链接分析说明
              </div>
              <ul className="text-xs text-amber-700/80 dark:text-amber-400/80 space-y-1 pl-1">
                <li>• 支持任意公开可访问的网页链接（博客、官网、CSDN 等）</li>
                <li>• <span className="font-medium">知乎、微信公众号、小红书、今日头条、百家号</span>等平台禁止服务器抓取，请使用右侧「<button type="button" onClick={() => setMode('text')} className="underline cursor-pointer font-medium">文本分析</button>」功能</li>
                <li>• 文本分析：打开文章 → 全选复制 → 粘贴到文本框即可</li>
              </ul>
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            <label className="text-xs font-medium text-muted-foreground block">文章内容（支持 Markdown 和纯文本）</label>
            <textarea
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
              placeholder="将文章内容粘贴到此处...&#10;&#10;支持：&#10;• 直接从知乎、微信公众号、小红书等平台复制的文字&#10;• Markdown 格式内容&#10;• 普通纯文本"
              rows={10}
              className="w-full px-3 py-2 text-sm border border-border rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-foreground/20 resize-y font-mono"
            />
            <p className="text-xs text-muted-foreground">
              提示：在目标平台打开文章，按 <kbd className="px-1 py-0.5 rounded bg-muted border border-border text-[11px]">Ctrl+A</kbd> 全选后 <kbd className="px-1 py-0.5 rounded bg-muted border border-border text-[11px]">Ctrl+C</kbd> 复制，再粘贴到此处
            </p>
          </div>
        )}

        {error && (
          <div className="flex items-center gap-2 p-3 rounded-lg bg-destructive/10 border border-destructive/20 text-sm text-destructive">
            <AlertCircle size={14} />
            {error}
          </div>
        )}

        <button
          onClick={handleSubmit}
          disabled={loading || (usage !== null && !usage.unlimited && usage.used >= usage.limit)}
          className="flex items-center gap-2 px-5 py-2 bg-foreground text-background text-sm font-medium rounded-lg hover:bg-foreground/90 disabled:opacity-50 transition-colors cursor-pointer"
        >
          <Search size={14} />
          {loading ? '分析中...' : '开始分析'}
        </button>
      </div>

      {/* 结果区 */}
      {result && <AnalyzeResultPanel result={result} />}
    </div>
  );
}

// ===== 结果展示组件 =====

function AnalyzeResultPanel({ result }: { result: AnalyzeResult }) {
  const [showChecks, setShowChecks] = useState(false);

  const gradeColor = {
    A: 'text-emerald-600 bg-emerald-50 border-emerald-200',
    B: 'text-blue-600 bg-blue-50 border-blue-200',
    C: 'text-amber-600 bg-amber-50 border-amber-200',
    D: 'text-orange-600 bg-orange-50 border-orange-200',
    F: 'text-red-600 bg-red-50 border-red-200',
  };

  return (
    <div className="space-y-4">
      {/* 总分卡片 */}
      <div className="border border-border rounded-xl bg-card p-5">
        <div className="flex items-start justify-between">
          <div>
            <h2 className="font-semibold text-foreground text-base truncate max-w-xl">{result.title || '（无标题）'}</h2>
            {result.sourceUrl && (
              <a href={result.sourceUrl} target="_blank" rel="noreferrer" className="text-xs text-muted-foreground hover:text-foreground mt-0.5 block truncate max-w-xl">
                {result.sourceUrl}
              </a>
            )}
          </div>
          {result.grade && (
            <div className={`text-2xl font-bold px-4 py-1.5 rounded-lg border ml-4 flex-shrink-0 ${gradeColor[result.grade]}`}>
              {result.grade}
            </div>
          )}
        </div>

        <div className="flex items-end gap-2 mt-4">
          <div className={`text-4xl font-bold ${result.passed ? 'text-emerald-600' : 'text-destructive'}`}>
            {result.overallScore}
          </div>
          <div className="text-sm text-muted-foreground mb-1">/ 100</div>
          <div className={`ml-2 text-xs px-2 py-0.5 rounded-full ${result.passed ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'}`}>
            {result.passed ? '通过' : '未通过'}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* 四维评分 */}
        {result.dimensionScores && (
          <div className="border border-border rounded-xl bg-card p-5 space-y-4">
            <h3 className="text-sm font-semibold text-foreground">四维评分</h3>
            <div className="space-y-3">
              {([
                { key: 'authority' as const, label: '权威性', pct: '25%', color: 'bg-purple-500' },
                { key: 'relevance' as const, label: '相关性', pct: '30%', color: 'bg-blue-500' },
                { key: 'structure' as const, label: '结构性', pct: '25%', color: 'bg-indigo-500' },
                { key: 'userValue' as const, label: '用户价值', pct: '20%', color: 'bg-teal-500' },
              ]).map(({ key, label, pct, color }) => {
                const dim = result.dimensionScores![key];
                return (
                  <div key={key} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-muted-foreground">{label} <span className="opacity-50">({pct})</span></span>
                      <span className="font-semibold text-foreground">{dim.score}</span>
                    </div>
                    <div className="h-2 bg-muted rounded-full overflow-hidden">
                      <div className={`h-full ${color} rounded-full transition-all`} style={{ width: `${dim.score}%` }} />
                    </div>
                    <div className="text-[10px] text-muted-foreground">{dim.items.join(' · ')}</div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* 标题层级树 */}
        {result.headings && result.headings.length > 0 && (
          <div className="border border-border rounded-xl bg-card p-5 space-y-3">
            <h3 className="text-sm font-semibold text-foreground">标题结构</h3>
            <div className="space-y-0.5 text-xs max-h-[240px] overflow-y-auto">
              <HeadingTree nodes={result.headings} depth={0} />
            </div>
          </div>
        )}
      </div>

      {/* 扣分项明细 */}
      {result.deductions && result.deductions.length > 0 && (
        <div className="border border-border rounded-xl bg-card p-5 space-y-3">
          <h3 className="text-sm font-semibold text-foreground">扣分项明细</h3>
          <div className="space-y-2">
            {result.deductions.map((d, i) => (
              <div key={i} className="rounded-lg border border-destructive/20 bg-destructive/5 p-3 space-y-1">
                <div className="flex items-center gap-2">
                  <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                    d.priority === 'P0' ? 'bg-red-100 text-red-700' :
                    d.priority === 'P1' ? 'bg-orange-100 text-orange-700' :
                    'bg-gray-100 text-gray-600'
                  }`}>{d.priority}</span>
                  <span className="text-xs font-medium text-destructive">{d.name}</span>
                  <span className="ml-auto text-xs font-bold text-destructive">{d.score}</span>
                </div>
                <p className="text-xs text-muted-foreground">{d.detail}</p>
                <p className="text-xs text-amber-600">建议：{d.fix}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 检测项列表（折叠） */}
      <div className="border border-border rounded-xl bg-card overflow-hidden">
        <button
          onClick={() => setShowChecks(!showChecks)}
          className="w-full flex items-center justify-between px-5 py-3.5 text-sm font-semibold text-foreground hover:bg-muted/50 transition-colors cursor-pointer"
        >
          <span>检测项详情（{result.checks.filter(c => c.passed).length}/{result.checks.length} 通过）</span>
          <ChevronRight size={16} className={`transition-transform ${showChecks ? 'rotate-90' : ''}`} />
        </button>
        {showChecks && (
          <div className="px-5 pb-4 space-y-1.5 border-t border-border">
            {result.checks.map((check, i) => (
              <div key={i} className="text-xs pt-2">
                <div className="flex items-center gap-1.5">
                  {check.passed
                    ? <CheckCircle size={12} className="text-emerald-500 flex-shrink-0" />
                    : <AlertCircle size={12} className="text-destructive flex-shrink-0" />}
                  <span className={check.passed ? 'text-emerald-600' : 'text-destructive'}>{check.name}</span>
                  {check.detail && <span className="text-muted-foreground">— {check.detail}</span>}
                </div>
                {!check.passed && check.fix && (
                  <p className="ml-5 mt-0.5 text-amber-600">{check.fix}</p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function HeadingTree({ nodes, depth }: { nodes: HeadingNode[]; depth: number }) {
  return (
    <>
      {nodes.map((node, i) => (
        <div key={i}>
          <div
            className="flex items-center gap-1 py-0.5 text-muted-foreground hover:text-foreground transition-colors"
            style={{ paddingLeft: `${depth * 12}px` }}
          >
            <span className="text-[10px] text-muted-foreground/50 w-5 flex-shrink-0">H{node.level}</span>
            <span className="truncate">{node.text}</span>
          </div>
          {node.children.length > 0 && (
            <HeadingTree nodes={node.children} depth={depth + 1} />
          )}
        </div>
      ))}
    </>
  );
}
