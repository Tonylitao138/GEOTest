'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { apiFetch } from '@/lib/api';
import { getUser } from '@/lib/auth';
import { Cpu, CheckCircle, AlertCircle, Save, Star } from 'lucide-react';

interface ProviderOption {
  name: string;
  label: string;
  hasApiKey: boolean;
  models?: { id: string; name: string; desc: string }[];
  defaultModel?: string;
}

export default function LLMManagePage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; msg: string } | null>(null);
  const [providers, setProviders] = useState<ProviderOption[]>([]);
  const [preferred, setPreferred] = useState<string>('');

  useEffect(() => {
    if (!getUser()) { router.replace('/login'); return; }
    loadConfig();
  }, [router]);

  async function loadConfig() {
    try {
      const data = await apiFetch<{ preferredProvider: string | null; providers: ProviderOption[] }>('/llm-config');
      setProviders(data.providers || []);
      setPreferred(data.preferredProvider || '');
    } catch {} finally { setLoading(false); }
  }

  async function handleSave() {
    setSaving(true);
    setFeedback(null);
    try {
      await apiFetch('/llm-config', {
        method: 'PUT',
        body: { preferredProvider: preferred || null },
      });
      setFeedback({ type: 'success', msg: '首选模型已保存' });
    } catch (err: any) {
      setFeedback({ type: 'error', msg: err.message || '保存失败' });
    } finally { setSaving(false); }
  }

  if (loading) return <div className="flex items-center justify-center min-h-[400px] text-muted-foreground">加载中...</div>;

  return (
    <div className="space-y-6 max-w-2xl mx-auto pb-12">
      <div>
        <h1 className="text-xl font-semibold text-foreground flex items-center gap-2">
          <Cpu size={20} className="text-foreground" />
          选择生成用模型
        </h1>
        <p className="text-sm text-muted-foreground mt-1">选择文章生成时优先使用的模型，API Key 与费用由平台配置与承担</p>
      </div>

      {feedback && (
        <div className={`flex items-center gap-2 p-3 rounded-lg text-sm ${feedback.type === 'success' ? 'bg-emerald-500/10 border border-emerald-500/20 text-emerald-600' : 'bg-destructive/10 border border-destructive/20 text-destructive'}`}>
          {feedback.type === 'success' ? <CheckCircle size={14} /> : <AlertCircle size={14} />}
          {feedback.msg}
        </div>
      )}

      <div className="bg-card rounded-lg border border-border p-5 space-y-3">
        <div className="flex items-center gap-2 text-sm font-medium text-foreground">
          <Star size={15} className="text-foreground/80" />
          首选模型（优先使用此模型，失败后自动切换其他已配置模型）
        </div>
        <div className="flex flex-wrap gap-2">
          {providers.map((p) => (
            <button
              key={p.name}
              onClick={() => setPreferred(p.name)}
              className={`px-3 py-1.5 text-sm rounded-lg border-2 transition-all cursor-pointer ${
                preferred === p.name
                  ? 'border-amber-500 bg-muted text-amber-700 font-medium'
                  : 'border-border text-muted-foreground hover:border-border hover:text-foreground'
              }`}
            >
              {p.label}
            </button>
          ))}
          {providers.length === 0 && (
            <span className="text-xs text-muted-foreground">暂无可用模型，请联系管理员在后台配置</span>
          )}
        </div>
      </div>

      {providers.length > 0 && (
        <div className="flex justify-end">
          <button
            onClick={handleSave}
            disabled={saving}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-foreground text-background hover:opacity-90 disabled:opacity-50 cursor-pointer"
          >
            <Save size={14} />
            {saving ? '保存中…' : '保存首选'}
          </button>
        </div>
      )}
    </div>
  );
}
