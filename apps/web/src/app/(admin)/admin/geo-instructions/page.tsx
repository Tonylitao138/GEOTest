'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { apiFetch } from '@/lib/api';
import { getUser } from '@/lib/auth';
import { ScrollText, Save, ChevronDown, ChevronRight, CheckCircle, AlertTriangle } from 'lucide-react';

interface GeoInstruction {
  id: string;
  engineKey: string;
  engineName: string;
  structureTemplate: string;
  contentRules: string;
  topicStrategy: string;
  publishAdvice: string;
  platformWeights: Record<string, number> | null;
  wordCountRange: string | null;
  enabled: boolean;
  updatedAt: string;
}

export default function GeoInstructionsPage() {
  const router = useRouter();
  const [instructions, setInstructions] = useState<GeoInstruction[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedKey, setExpandedKey] = useState<string | null>(null);
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<Partial<GeoInstruction>>({});
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ msg: string; type: 'success' | 'error' } | null>(null);

  useEffect(() => {
    const u = getUser();
    if (!u || u.role !== 'SUPER_ADMIN') { router.replace('/dashboard'); return; }
    loadInstructions();
  }, [router]);

  async function loadInstructions() {
    try {
      const data = await apiFetch<GeoInstruction[]>('/admin/geo-instructions');
      setInstructions(data);
    } catch {} finally {
      setLoading(false);
    }
  }

  function startEdit(inst: GeoInstruction) {
    setEditingKey(inst.engineKey);
    setExpandedKey(inst.engineKey);
    setEditForm({
      structureTemplate: inst.structureTemplate,
      contentRules: inst.contentRules,
      topicStrategy: inst.topicStrategy,
      publishAdvice: inst.publishAdvice,
      wordCountRange: inst.wordCountRange || '',
      enabled: inst.enabled,
    });
  }

  function cancelEdit() {
    setEditingKey(null);
    setEditForm({});
  }

  async function handleSave(engineKey: string) {
    setSaving(true);
    setFeedback(null);
    try {
      await apiFetch(`/admin/geo-instructions/${engineKey}`, { method: 'PATCH', body: editForm });
      setFeedback({ msg: '指令已保存，即刻生效', type: 'success' });
      setEditingKey(null);
      await loadInstructions();
    } catch (err: any) {
      setFeedback({ msg: err.message, type: 'error' });
    } finally {
      setSaving(false);
    }
  }

  async function toggleEnabled(inst: GeoInstruction) {
    try {
      await apiFetch(`/admin/geo-instructions/${inst.engineKey}`, {
        method: 'PATCH',
        body: { enabled: !inst.enabled },
      });
      await loadInstructions();
    } catch {}
  }

  if (loading) return <div className="flex items-center justify-center min-h-[400px] text-muted-foreground">加载中...</div>;

  return (
    <div className="max-w-5xl space-y-5">
      <div className="flex items-center gap-2">
        <ScrollText size={20} className="text-foreground" />
        <h1 className="text-lg font-bold text-foreground">GEO 指令管理</h1>
      </div>

      <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/20 text-sm text-amber-700">
        <AlertTriangle size={14} className="inline mr-1" />
        此页面仅超级管理员可见。修改指令后立即生效，将影响所有用户的文章生成结果。请谨慎操作。
      </div>

      {feedback && (
        <div className={`flex items-center gap-2 p-3 rounded-lg text-sm ${
          feedback.type === 'success' ? 'bg-emerald-500/10 border border-emerald-500/20 text-emerald-600' : 'bg-destructive/10 border border-destructive/20 text-destructive'
        }`}>
          {feedback.type === 'success' ? <CheckCircle size={14} /> : <AlertTriangle size={14} />}
          {feedback.msg}
        </div>
      )}

      <div className="space-y-3">
        {instructions.map((inst) => {
          const isExpanded = expandedKey === inst.engineKey;
          const isEditing = editingKey === inst.engineKey;
          return (
            <div key={inst.engineKey} className="bg-card border border-border rounded-lg overflow-hidden">
              {/* 标题行 */}
              <div
                className="flex items-center justify-between p-4 cursor-pointer hover:bg-muted/30 transition-colors"
                onClick={() => setExpandedKey(isExpanded ? null : inst.engineKey)}
              >
                <div className="flex items-center gap-3">
                  {isExpanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                  <span className="text-sm font-bold text-foreground">{inst.engineName}</span>
                  <span className="text-xs text-muted-foreground font-mono">{inst.engineKey}</span>
                  {inst.wordCountRange && <span className="text-xs text-muted-foreground">{inst.wordCountRange}字</span>}
                </div>
                <div className="flex items-center gap-3" onClick={(e) => e.stopPropagation()}>
                  <button
                    onClick={() => toggleEnabled(inst)}
                    className={`relative w-9 h-5 rounded-full transition-colors cursor-pointer ${inst.enabled ? 'bg-emerald-500' : 'bg-muted-foreground/30'}`}
                  >
                    <span className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white transition-transform shadow ${inst.enabled ? 'translate-x-4' : ''}`} />
                  </button>
                  {!isEditing && (
                    <button onClick={() => startEdit(inst)} className="text-xs text-foreground hover:text-foreground font-medium cursor-pointer">编辑</button>
                  )}
                </div>
              </div>

              {/* 展开内容 */}
              {isExpanded && (
                <div className="border-t border-border p-4 space-y-4">
                  {isEditing ? (
                    <>
                      <Field label="结构模板" value={editForm.structureTemplate || ''} onChange={(v) => setEditForm({ ...editForm, structureTemplate: v })} rows={12} />
                      <Field label="内容规则" value={editForm.contentRules || ''} onChange={(v) => setEditForm({ ...editForm, contentRules: v })} rows={6} />
                      <Field label="话题策略" value={editForm.topicStrategy || ''} onChange={(v) => setEditForm({ ...editForm, topicStrategy: v })} rows={4} />
                      <Field label="发布建议" value={editForm.publishAdvice || ''} onChange={(v) => setEditForm({ ...editForm, publishAdvice: v })} rows={4} />
                      <div>
                        <label className="text-xs font-medium text-muted-foreground block mb-1">字数范围</label>
                        <input
                          value={editForm.wordCountRange || ''}
                          onChange={(e) => setEditForm({ ...editForm, wordCountRange: e.target.value })}
                          className="w-48 px-3 py-1.5 text-sm border border-border rounded-lg bg-card focus:outline-none focus:ring-2 focus:ring-foreground/20"
                        />
                      </div>
                      <div className="flex gap-2 pt-2">
                        <button onClick={() => handleSave(inst.engineKey)} disabled={saving} className="px-4 py-2 text-xs font-medium text-background bg-foreground rounded-lg hover:bg-foreground/90 disabled:opacity-50 cursor-pointer flex items-center gap-1">
                          <Save size={12} /> {saving ? '保存中...' : '保存并生效'}
                        </button>
                        <button onClick={cancelEdit} className="px-4 py-2 text-xs font-medium text-muted-foreground bg-muted rounded-lg hover:bg-muted/70 cursor-pointer">取消</button>
                      </div>
                    </>
                  ) : (
                    <>
                      <ReadonlyField label="结构模板" value={inst.structureTemplate} />
                      <ReadonlyField label="内容规则" value={inst.contentRules} />
                      <ReadonlyField label="话题策略" value={inst.topicStrategy} />
                      <ReadonlyField label="发布建议" value={inst.publishAdvice} />
                      {inst.platformWeights && (
                        <div>
                          <label className="text-xs font-medium text-muted-foreground block mb-1">平台权重</label>
                          <div className="flex flex-wrap gap-2">
                            {Object.entries(inst.platformWeights).map(([k, v]) => (
                              <span key={k} className="text-xs px-2 py-1 rounded bg-muted border border-border">{k}: {v as number}%</span>
                            ))}
                          </div>
                        </div>
                      )}
                      <div className="text-xs text-muted-foreground">最后更新：{new Date(inst.updatedAt).toLocaleString('zh-CN')}</div>
                    </>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Field({ label, value, onChange, rows = 4 }: { label: string; value: string; onChange: (v: string) => void; rows?: number }) {
  return (
    <div>
      <label className="text-xs font-medium text-muted-foreground block mb-1">{label}</label>
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        rows={rows}
        className="w-full px-3 py-2 text-sm border border-border rounded-lg bg-card focus:outline-none focus:ring-2 focus:ring-foreground/20 resize-y font-mono leading-relaxed"
      />
    </div>
  );
}

function ReadonlyField({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <label className="text-xs font-medium text-muted-foreground block mb-1">{label}</label>
      <pre className="text-xs text-foreground bg-muted p-3 rounded-lg whitespace-pre-wrap font-mono leading-relaxed max-h-[300px] overflow-y-auto border border-border">{value}</pre>
    </div>
  );
}
