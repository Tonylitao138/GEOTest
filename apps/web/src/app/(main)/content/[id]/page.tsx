'use client';

import { useState, useEffect, useRef } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { apiFetch } from '@/lib/api';
import { getUser } from '@/lib/auth';
import { Pencil, Save, X, ImagePlus, CheckCircle, Search, Tag } from 'lucide-react';
import { ModelSelector } from '@/components/ui/model-selector';

const API_BASE = '';

interface TopicKeywords {
  main?: string[];
  longTail?: string[];
}

interface DimensionScore {
  score: number;
  weight: number;
  weighted: number;
  items: string[];
}

interface QualityReport {
  overallScore: number;
  passed: boolean;
  checks: Array<{ rule: string; name: string; passed: boolean; detail: string; fix?: string }>;
  createdAt: string;
  // V2 字段（按套餐返回）
  grade?: 'A' | 'B' | 'C' | 'D' | 'F';
  dimensionScores?: {
    authority: DimensionScore;
    relevance: DimensionScore;
    structure: DimensionScore;
    userValue: DimensionScore;
  };
  deductions?: Array<{ rule: string; name: string; score: number; priority: 'P0' | 'P1' | 'P2'; detail: string; fix: string }>;
}

interface ContentDetail {
  id: string;
  title: string;
  content: string;
  wordCount?: number;
  status: string;
  llmProvider?: string;
  schemaOrg?: any;
  topicTitle?: string;
  topicKeywords?: TopicKeywords;
  createdAt: string;
  qualityReports?: QualityReport[];
}

interface Version {
  id: string;
  version: number;
  title: string;
  content: string;
  angle?: string;
  llmProvider?: string;
  createdAt: string;
}

interface GalleryImage {
  id: string;
  fileName: string;
  filePath: string;
}

export default function ContentDetailPage() {
  const router = useRouter();
  const { id } = useParams<{ id: string }>();
  const [content, setContent] = useState<ContentDetail | null>(null);
  const [versions, setVersions] = useState<Version[]>([]);
  const [selectedVersion, setSelectedVersion] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [regenerating, setRegenerating] = useState(false);
  const [regenProgress, setRegenProgress] = useState('');
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  const [editing, setEditing] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editContent, setEditContent] = useState('');
  const [saving, setSaving] = useState(false);

  const [showImagePicker, setShowImagePicker] = useState(false);
  const [galleryImages, setGalleryImages] = useState<GalleryImage[]>([]);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const [searchTerm, setSearchTerm] = useState('');
  const [matchCount, setMatchCount] = useState(0);
  const [checking, setChecking] = useState(false);
  const [regenProvider, setRegenProvider] = useState('');
  const [fullReport, setFullReport] = useState<QualityReport | null>(null);

  const REGEN_JOB_KEY = `regen_job_${id}`;

  useEffect(() => {
    if (!getUser()) { router.replace('/login'); return; }
    sessionStorage.setItem('last_viewed_content', id);
    const savedVer = sessionStorage.getItem(`content_version_${id}`);
    if (savedVer) setSelectedVersion(Number(savedVer));
    loadContent();
    loadVersions();
    loadFullReport();
    resumeRegenJob();
  }, [router, id]);

  async function loadContent() {
    try {
      const data = await apiFetch<ContentDetail>(`/content/${id}`);
      setContent(data);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function loadVersions() {
    try {
      const data = await apiFetch<Version[]>(`/content/${id}/versions`);
      setVersions(data);
    } catch {}
  }

  async function loadFullReport() {
    try {
      const data = await apiFetch<QualityReport>(`/quality/report/${id}`);
      setFullReport(data);
    } catch {}
  }

  async function resumeRegenJob() {
    const saved = sessionStorage.getItem(REGEN_JOB_KEY);
    if (!saved) return;
    try {
      const { jobId, angle } = JSON.parse(saved);
      if (!jobId) { sessionStorage.removeItem(REGEN_JOB_KEY); return; }
      const check = await apiFetch<{ status: string }>(`/jobs/${jobId}`);
      if (check.status === 'completed' || check.status === 'failed') {
        sessionStorage.removeItem(REGEN_JOB_KEY);
        if (check.status === 'completed') {
          await loadContent();
          await loadVersions();
          setFeedback('重新生成已完成，可通过版本切换查看');
        }
        return;
      }
      setRegenerating(true);
      setRegenProgress('恢复重新生成进度...');
      await pollRegenJob(jobId, angle || '');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setRegenerating(false);
      setRegenProgress('');
      sessionStorage.removeItem(REGEN_JOB_KEY);
    }
  }

  async function pollRegenJob(jobId: string, angle: string): Promise<void> {
    const angleLabel: Record<string, string> = {
      problem_solving: '问题解决', comparison: '对比分析', case_study: '案例研究', data_insight: '数据洞察',
    };
    for (let attempts = 0; attempts < 75; attempts++) {
      await new Promise((r) => setTimeout(r, 2000));
      try {
        const job = await apiFetch<{ status: string; progress: number; error?: string }>(`/jobs/${jobId}`);
        const pct = job.progress ?? 0;
        if (pct < 20) setRegenProgress('准备企业与行业上下文...');
        else if (pct < 40) setRegenProgress(`LLM 正在以「${angleLabel[angle] || angle}」角度写作...`);
        else if (pct < 80) setRegenProgress('AI 深度创作中，预计30~60秒...');
        else setRegenProgress('即将完成，正在处理图片和格式...');

        if (job.status === 'completed') {
          sessionStorage.removeItem(REGEN_JOB_KEY);
          await loadContent();
          await loadVersions();
          setSelectedVersion(null);
          setFeedback(`已用「${angleLabel[angle] || angle}」角度重新生成，可通过版本切换查看历史版本`);
          return;
        }
        if (job.status === 'failed') {
          sessionStorage.removeItem(REGEN_JOB_KEY);
          throw new Error(job.error || '重新生成失败，请检查LLM服务');
        }
      } catch (err: any) {
        if (err.message?.includes('重新生成失败') || err.message?.includes('LLM')) throw err;
      }
    }
    sessionStorage.removeItem(REGEN_JOB_KEY);
    throw new Error('生成超时（150秒），请检查后端LLM服务是否正常');
  }

  async function handleRegenerate(angle: string) {
    const angleLabel: Record<string, string> = {
      problem_solving: '问题解决', comparison: '对比分析', case_study: '案例研究', data_insight: '数据洞察',
    };
    setRegenerating(true);
    setError('');
    setFeedback('');
    setRegenProgress(`正在以「${angleLabel[angle] || angle}」角度重新生成...`);
    try {
      const data = await apiFetch<{ jobId: string }>(`/content/${id}/regenerate`, {
        method: 'POST',
        body: { angle, provider: regenProvider || undefined },
      });
      sessionStorage.setItem(REGEN_JOB_KEY, JSON.stringify({ jobId: data.jobId, angle }));
      await pollRegenJob(data.jobId, angle);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setRegenerating(false);
      setRegenProgress('');
    }
  }

  function startEditing() {
    if (!content) return;
    setEditTitle(content.title);
    setEditContent(content.content);
    setEditing(true);
    setFeedback('');
  }

  function cancelEditing() {
    setEditing(false);
    setFeedback('');
  }

  async function handleSave() {
    setSaving(true);
    setError('');
    try {
      const data = await apiFetch<ContentDetail>(`/content/${id}`, {
        method: 'PATCH',
        body: { title: editTitle, content: editContent },
      });
      setContent(data);
      setEditing(false);
      setFeedback('文章已保存');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function openImagePicker() {
    try {
      const data = await apiFetch<GalleryImage[]>('/gallery/images');
      setGalleryImages(data);
    } catch {}
    setShowImagePicker(true);
  }

  function insertImage(img: GalleryImage) {
    const alt = img.fileName.replace(/\.[^.]+$/, '');
    const markdown = `\n![${alt}](${img.filePath})\n`;
    const ta = textareaRef.current;
    if (ta) {
      const pos = ta.selectionStart;
      const before = editContent.slice(0, pos);
      const after = editContent.slice(pos);
      setEditContent(before + markdown + after);
    } else {
      setEditContent(editContent + markdown);
    }
    setShowImagePicker(false);
  }

  async function handleCheck() {
    setChecking(true);
    try {
      const body: { contentId: string; version?: number } = { contentId: id };
      if (selectedVersion) body.version = selectedVersion;
      const result = await apiFetch<QualityReport>('/quality/check', { method: 'POST', body });
      setFullReport(result);
      await loadContent();
      setFeedback('质检完成');
      setTimeout(() => setFeedback(''), 2000);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setChecking(false);
    }
  }

  const activeVersion = selectedVersion ? versions.find((v) => v.version === selectedVersion) : null;
  const displayContent = activeVersion?.content || content?.content;
  const displayWordCount = (displayContent || '').replace(/[#*\-\s]/g, '').length;
  const displayLlm = activeVersion?.llmProvider || content?.llmProvider;
  const displayTitle = activeVersion?.title || content?.title;

  useEffect(() => {
    if (!content) return;
    sessionStorage.setItem('last_viewed_version_wordcount', String(displayWordCount));
    sessionStorage.setItem('last_viewed_version_llm', displayLlm || '');
  }, [content, displayWordCount, displayLlm]);

  const report = fullReport ?? (content?.qualityReports?.[0] as QualityReport | undefined);

  if (loading) return <div className="flex items-center justify-center min-h-screen text-muted-foreground">加载中...</div>;
  if (!content) return <div className="flex items-center justify-center min-h-screen text-muted-foreground">内容不存在</div>;

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <div className="flex items-center gap-4">
        <button onClick={() => router.push('/content')} className="flex items-center gap-1.5 text-sm text-white bg-indigo-500 hover:bg-indigo-600 px-3 py-1.5 rounded-md transition-colors cursor-pointer">← 返回文章管理</button>
        {editing ? (
          <input
            value={editTitle}
            onChange={(e) => setEditTitle(e.target.value)}
            className="text-xl font-semibold text-foreground flex-1 px-3 py-1 border border-foreground/30 rounded-lg focus:outline-none focus:ring-2 focus:ring-foreground/20"
          />
        ) : (
          <h1 className="text-xl font-semibold text-foreground truncate flex-1">{content.title}</h1>
        )}
        {!editing ? (
          <button onClick={startEditing} className="flex items-center gap-1.5 px-3 py-1.5 text-sm text-foreground bg-muted border border-foreground/20 rounded-lg hover:bg-muted/80 cursor-pointer">
            <Pencil size={14} /> 编辑
          </button>
        ) : (
          <div className="flex items-center gap-2">
            <button onClick={openImagePicker} className="flex items-center gap-1.5 px-3 py-1.5 text-sm text-amber-600 bg-muted border border-amber-200 rounded-lg hover:bg-amber-100 cursor-pointer">
              <ImagePlus size={14} /> 插入图片
            </button>
            <button onClick={handleSave} disabled={saving} className="flex items-center gap-1.5 px-3 py-1.5 text-sm text-background bg-foreground text-background rounded-lg hover:bg-foreground/90 disabled:opacity-50 cursor-pointer">
              <Save size={14} /> {saving ? '保存中' : '保存'}
            </button>
            <button onClick={cancelEditing} className="flex items-center gap-1.5 px-3 py-1.5 text-sm text-muted-foreground bg-muted/80 rounded-lg hover:bg-muted/50 cursor-pointer">
              <X size={14} /> 取消
            </button>
          </div>
        )}
      </div>

      {/* 关键词标签 */}
      {(() => {
        const kws = content.topicKeywords;
        const all = [...(kws?.main || []), ...(kws?.longTail || [])];
        if (all.length === 0) return null;
        return (
          <div className="space-y-1.5">
          <div className="flex items-center gap-2 flex-wrap">
            <Tag size={13} className="text-foreground flex-shrink-0" />
            {all.map((kw, idx) => (
              <span
                key={`${kw}-${idx}`}
                onClick={() => setSearchTerm(kw)}
                className={`text-xs px-2 py-0.5 rounded-full border cursor-pointer transition-colors ${
                  searchTerm && kw.toLowerCase().includes(searchTerm.toLowerCase())
                    ? 'border-foreground bg-muted/80 text-foreground font-medium'
                    : 'border-border bg-muted text-muted-foreground hover:border-foreground/30 hover:text-foreground'
                }`}
              >
                {kw}
              </span>
            ))}
          </div>
          <p className="text-[11px] text-muted-foreground pl-5">点击关键词可在文章中高亮查看其分布位置（主关键词出现在标题/首段/结尾，长尾词分布在各段落）</p>
          </div>
        );
      })()}

      {/* 搜索栏 */}
      <div className="relative">
        <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
        <input
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          placeholder="输入关键词查找文中位置..."
          className="w-full pl-9 pr-24 py-2 text-sm border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-foreground/20 focus:border-foreground bg-card"
        />
        <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-2">
          {searchTerm && matchCount > 0 && (
            <span className="text-xs text-foreground font-medium">{matchCount} 处匹配</span>
          )}
          {searchTerm && matchCount === 0 && (
            <span className="text-xs text-muted-foreground">未找到</span>
          )}
          {searchTerm && (
            <button onClick={() => setSearchTerm('')} className="text-muted-foreground hover:text-muted-foreground cursor-pointer">
              <X size={14} />
            </button>
          )}
        </div>
      </div>

      {feedback && (
        <div className="flex items-center gap-2 p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-sm text-emerald-600">
          <CheckCircle size={14} /> {feedback}
        </div>
      )}
      {error && <div className="p-3 rounded-md bg-destructive/10 border border-destructive/20 text-sm text-destructive mb-4">{error}</div>}

      {/* 图片选择弹窗 */}
      {showImagePicker && (
        <div className="fixed inset-0 bg-black/30 z-50 flex items-center justify-center" onClick={() => setShowImagePicker(false)}>
          <div className="bg-card rounded-lg shadow-xl w-[640px] max-h-[70vh] overflow-hidden" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between px-5 py-4 border-b border-border">
              <h3 className="text-sm font-semibold text-foreground">从图库选择图片</h3>
              <button onClick={() => setShowImagePicker(false)} className="text-muted-foreground hover:text-muted-foreground cursor-pointer"><X size={18} /></button>
            </div>
            <div className="p-5 overflow-y-auto max-h-[55vh]">
              {galleryImages.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-8">图库暂无图片，请先到「项目图像库」上传</p>
              ) : (
                <div className="grid grid-cols-3 gap-3">
                  {galleryImages.map((img) => (
                    <button
                      key={img.id}
                      onClick={() => insertImage(img)}
                      className="group relative aspect-square rounded-lg overflow-hidden border border-border hover:border-border transition-colors cursor-pointer"
                    >
                      <img src={`${API_BASE}${img.filePath}`} alt={img.fileName} className="w-full h-full object-cover" />
                      <div className="absolute inset-0 bg-foreground text-background/0 group-hover:bg-foreground text-background/20 transition-colors flex items-center justify-center">
                        <span className="text-background text-xs font-medium bg-foreground text-background px-2 py-1 rounded opacity-0 group-hover:opacity-100 transition-opacity">点击插入</span>
                      </div>
                      <span className="absolute bottom-1 left-1 right-1 text-[10px] text-background bg-black/50 rounded px-1 truncate">{img.fileName}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2">
          {versions.length > 1 && !editing && (
            <div className="flex items-center gap-2 mb-4">
              <span className="text-xs text-muted-foreground">版本：</span>
              {versions.map((v) => (
                <button
                  key={v.version}
                  onClick={() => {
                    setSelectedVersion(v.version);
                    sessionStorage.setItem(`content_version_${id}`, String(v.version));
                    sessionStorage.setItem('last_viewed_content', id);
                    sessionStorage.setItem('last_viewed_version_label', `v${v.version}${v.angle ? ` · ${v.angle}` : ''}`);
                    const vWc = (v.content || '').replace(/[#*\-\s]/g, '').length;
                    sessionStorage.setItem('last_viewed_version_wordcount', String(vWc));
                    sessionStorage.setItem('last_viewed_version_llm', v.llmProvider || '');
                  }}
                  className={`text-xs px-2 py-1 rounded border cursor-pointer ${
                    (selectedVersion || versions[0]?.version) === v.version
                      ? 'border-foreground text-foreground bg-muted'
                      : 'border-border text-muted-foreground'
                  }`}
                >
                  v{v.version} {v.angle ? `(${v.angle})` : ''} {v.llmProvider || ''}
                </button>
              ))}
            </div>
          )}

          {editing ? (
            <textarea
              ref={textareaRef}
              value={editContent}
              onChange={(e) => setEditContent(e.target.value)}
              className="w-full border border-border rounded-lg p-6 text-sm leading-relaxed font-mono min-h-[600px] focus:outline-none focus:ring-2 focus:ring-foreground/20 focus:border-border resize-y"
            />
          ) : (
            <div className="prose prose-sm max-w-none border border-border rounded-lg p-6 whitespace-pre-wrap text-sm leading-relaxed bg-card">
              {renderMarkdownWithHighlight(displayContent || '', searchTerm, setMatchCount)}
            </div>
          )}
        </div>

        <div className="space-y-4">
          <div className="border border-border rounded-lg p-4 space-y-3 bg-card">
            <h3 className="text-sm font-medium text-foreground">文章信息</h3>
            <div className="text-xs space-y-1.5 text-muted-foreground">
              <p>字数：{displayWordCount || '-'}</p>
              <p>状态：{
                {
                  DRAFT: '草稿',
                  GENERATING: '生成中',
                  GENERATED: '已生成',
                  CHECKED: '已检查',
                  PUBLISHED: '已发布',
                  FAILED: '生成失败'
                }[content.status] || content.status
              }</p>
              <p>LLM：{displayLlm || '-'}</p>
              {activeVersion?.angle && <p>角度：{activeVersion.angle}</p>}
              <p>当前版本：v{activeVersion?.version || versions[0]?.version || 1} / 共 {versions.length} 个版本</p>
            </div>
          </div>

          <button
            onClick={handleCheck}
            disabled={checking || content.status === 'GENERATING'}
            className="w-full py-2 text-xs font-medium rounded-lg border border-amber-300 text-amber-700 hover:bg-amber-50 disabled:opacity-50 cursor-pointer transition-colors"
          >
            {checking ? '质检中...' : report ? '重新质检当前版本' : '质量检查'}
          </button>

          {report && (
            <div className="border border-border rounded-lg p-4 space-y-4 bg-card">
              <h3 className="text-sm font-medium text-foreground">质量报告</h3>

              {/* 总分 + 等级 */}
              <div className="flex items-end gap-3">
                <div className={`text-3xl font-bold ${report.passed ? 'text-emerald-600' : 'text-destructive'}`}>
                  {report.overallScore}
                </div>
                <div className="text-sm text-muted-foreground mb-0.5">/ 100</div>
                {report.grade && (
                  <div className={`ml-auto text-lg font-bold px-2.5 py-0.5 rounded-md ${
                    report.grade === 'A' ? 'bg-emerald-100 text-emerald-700' :
                    report.grade === 'B' ? 'bg-blue-100 text-blue-700' :
                    report.grade === 'C' ? 'bg-amber-100 text-amber-700' :
                    report.grade === 'D' ? 'bg-orange-100 text-orange-700' :
                    'bg-red-100 text-red-700'
                  }`}>{report.grade}</div>
                )}
              </div>

              {/* 四维评分（BASIC 及以上） */}
              {report.dimensionScores && (
                <div className="space-y-1.5">
                  {([
                    { key: 'authority', label: '权威性', color: 'bg-purple-500' },
                    { key: 'relevance', label: '相关性', color: 'bg-blue-500' },
                    { key: 'structure', label: '结构性', color: 'bg-indigo-500' },
                    { key: 'userValue', label: '用户价值', color: 'bg-teal-500' },
                  ] as const).map(({ key, label, color }) => {
                    const dim = report.dimensionScores![key];
                    return (
                      <div key={key}>
                        <div className="flex items-center justify-between text-xs mb-0.5">
                          <span className="text-muted-foreground">{label}</span>
                          <span className="font-medium text-foreground">{dim.score}</span>
                        </div>
                        <div className="h-1.5 bg-muted rounded-full overflow-hidden">
                          <div className={`h-full ${color} rounded-full transition-all`} style={{ width: `${dim.score}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* 扣分项明细（PRO 及以上） */}
              {report.deductions && report.deductions.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-medium text-foreground">扣分项明细</div>
                  {report.deductions.map((d, i) => (
                    <div key={i} className="rounded-md border border-destructive/20 bg-destructive/5 p-2.5 text-xs space-y-0.5">
                      <div className="flex items-center gap-1.5">
                        <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                          d.priority === 'P0' ? 'bg-red-100 text-red-700' :
                          d.priority === 'P1' ? 'bg-orange-100 text-orange-700' :
                          'bg-gray-100 text-gray-600'
                        }`}>{d.priority}</span>
                        <span className="font-medium text-destructive">{d.name}</span>
                        <span className="ml-auto text-destructive font-semibold">{d.score}</span>
                      </div>
                      <p className="text-muted-foreground">{d.detail}</p>
                      <p className="text-amber-600">建议：{d.fix}</p>
                    </div>
                  ))}
                </div>
              )}

              {/* 检测项列表（基础展示） */}
              <div className="space-y-1 pt-1 border-t border-border">
                <div className="text-xs font-medium text-foreground mb-1.5">检测项</div>
                {report.checks.map((check, i) => (
                  <div key={i} className="text-xs">
                    <div className="flex items-center gap-1.5">
                      <span>{check.passed ? '✓' : '✗'}</span>
                      <span className={check.passed ? 'text-emerald-600' : 'text-destructive'}>{check.name}</span>
                      {check.detail && <span className="text-muted-foreground">— {check.detail}</span>}
                    </div>
                    {!check.passed && check.fix && !report.deductions && (
                      <p className="ml-5 mt-0.5 text-amber-600">{check.fix}</p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="border border-border rounded-lg p-4 space-y-3 bg-card">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-medium text-foreground">换个角度重新生成</h3>
              <ModelSelector value={regenProvider} onChange={setRegenProvider} />
            </div>
            <p className="text-xs text-muted-foreground leading-relaxed">同一关键词用不同写作角度生成多篇文章，可覆盖更多 AI 搜索提问方式，提升被引用概率</p>
            <div className="space-y-2">
              {([
                { key: 'problem_solving', label: '问题解决', desc: '用户问"怎么做"时更易被引用' },
                { key: 'comparison', label: '对比分析', desc: '用户问"哪个好/怎么选"时更易被引用' },
                { key: 'case_study', label: '案例研究', desc: '用户问"有没有成功案例"时更易被引用' },
                { key: 'data_insight', label: '数据洞察', desc: '用户问"行业趋势/数据"时更易被引用' },
              ] as const).map((angle) => (
                <button
                  key={angle.key}
                  onClick={() => handleRegenerate(angle.key)}
                  disabled={regenerating}
                  className="w-full text-left px-3 py-2.5 rounded-lg border border-border hover:border-border disabled:opacity-50 transition-colors cursor-pointer group"
                >
                  <div className="text-xs font-medium text-foreground group-hover:text-foreground">{angle.label}</div>
                  <div className="text-[11px] text-muted-foreground mt-0.5">{angle.desc}</div>
                </button>
              ))}
            </div>
            {regenProgress && (
              <div className="flex items-center gap-2 p-2.5 rounded-lg bg-muted border border-foreground/20 text-xs text-foreground">
                <svg className="animate-spin h-3.5 w-3.5 text-foreground flex-shrink-0" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" /><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" /></svg>
                {regenProgress}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function renderMarkdownWithHighlight(
  text: string,
  search: string,
  onMatchCount: (n: number) => void,
) {
  const parts = text.split(/(!\[.*?\]\(.*?\))/g);
  let totalMatches = 0;

  const rendered = parts.map((part, i) => {
    const imgMatch = part.match(/^!\[(.*?)\]\((.*?)\)$/);
    if (imgMatch) {
      const [, alt, src] = imgMatch;
      const fullSrc = src;
      return <img key={i} src={fullSrc} alt={alt} className="rounded-lg max-w-full my-4 border border-border" />;
    }

    if (!search?.trim()) return <span key={i}>{part}</span>;

    const regex = new RegExp(`(${search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi');
    const segs = part.split(regex);
    const matches = segs.filter((s) => regex.test(s)).length;
    totalMatches += matches;

    return (
      <span key={i}>
        {segs.map((seg, j) =>
          regex.test(seg)
            ? <mark key={j} className="bg-amber-200 text-amber-900 rounded px-0.5">{seg}</mark>
            : <span key={j}>{seg}</span>
        )}
      </span>
    );
  });

  setTimeout(() => onMatchCount(totalMatches), 0);
  return rendered;
}
