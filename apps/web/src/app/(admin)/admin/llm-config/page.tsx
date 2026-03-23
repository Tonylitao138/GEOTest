'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { apiFetch } from '@/lib/api';
import { getUser } from '@/lib/auth';
import { Cpu, CheckCircle, AlertCircle, Save, ExternalLink, Eye, EyeOff, Star, BarChart3, Zap, Loader2 } from 'lucide-react';

interface ModelOption {
  id: string;
  name: string;
  desc: string;
}

interface ProviderInfo {
  name: string;
  label: string;
  website: string;
  modelsDoc: string;
  defaultModel: string;
  defaultBaseUrl: string;
  models: ModelOption[];
  configured: boolean;
  enabled: boolean;
  customModel: string;
  customBaseUrl: string;
  hasApiKey: boolean;
  apiKeySource: 'db' | 'env' | 'none';
}

interface UsageData {
  period: { days: number; since: string };
  totalCalls: number;
  totalTokens: number;
  byProvider: { provider: string; label: string; calls: number; successRate: number; avgLatencyMs: number; tokens: number }[];
  byPurpose: { purpose: string; label: string; calls: number; tokens: number }[];
  dailyTokens: { date: string; tokens: number }[];
}

interface EditState {
  [key: string]: { apiKey?: string; model?: string; baseUrl?: string; enabled?: boolean };
}

export default function AdminLLMConfigPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; msg: string } | null>(null);
  const [providers, setProviders] = useState<ProviderInfo[]>([]);
  const [preferred, setPreferred] = useState<string>('');
  const [edits, setEdits] = useState<EditState>({});
  const [showKeys, setShowKeys] = useState<Record<string, boolean>>({});
  const [usage, setUsage] = useState<UsageData | null>(null);
  const [tab, setTab] = useState<'config' | 'usage'>('config');
  const [verifyStatus, setVerifyStatus] = useState<Record<string, { ok: boolean; message?: string } | null>>({});
  const [verifyLoading, setVerifyLoading] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const u = getUser();
    if (!u || u.role !== 'SUPER_ADMIN') { router.replace('/dashboard'); return; }
    loadConfig();
    loadUsage();
  }, [router]);

  async function loadConfig() {
    try {
      const data = await apiFetch<{ preferredProvider: string | null; providers: ProviderInfo[] }>('/admin/llm-config');
      setProviders(data.providers || []);
      setPreferred(data.preferredProvider || '');
      const init: EditState = {};
      for (const p of data.providers || []) {
        init[p.name] = { enabled: p.enabled, model: p.customModel || '', baseUrl: p.customBaseUrl || '' };
      }
      setEdits(init);
    } catch {} finally { setLoading(false); }
  }

  async function loadUsage() {
    try {
      const data = await apiFetch<UsageData>('/admin/llm-config/usage?days=30');
      setUsage(data);
    } catch {}
  }

  function updateEdit(provider: string, field: string, value: unknown) {
    setEdits((prev) => ({ ...prev, [provider]: { ...prev[provider], [field]: value } }));
    if (verifyStatus[provider]) setVerifyStatus((prev) => ({ ...prev, [provider]: null }));
  }

  async function handleVerify(providerName: string) {
    setVerifyLoading((prev) => ({ ...prev, [providerName]: true }));
    setVerifyStatus((prev) => ({ ...prev, [providerName]: null }));
    try {
      const edit = edits[providerName] || {};
      const data = await apiFetch<{ ok: boolean; message?: string }>('/admin/llm-config/verify', {
        method: 'POST',
        body: {
          provider: providerName,
          apiKey: edit.apiKey?.trim() || undefined,
          baseUrl: edit.baseUrl?.trim() || undefined,
          model: edit.model?.trim() || undefined,
        },
      });
      setVerifyStatus((prev) => ({ ...prev, [providerName]: data }));
    } catch (err: unknown) {
      setVerifyStatus((prev) => ({ ...prev, [providerName]: { ok: false, message: (err as Error).message || '请求失败' } }));
    } finally {
      setVerifyLoading((prev) => ({ ...prev, [providerName]: false }));
    }
  }

  async function handleSave() {
    setSaving(true);
    setFeedback(null);
    try {
      const providersCfg: Record<string, { apiKey?: string; baseUrl?: string; model?: string; enabled?: boolean }> = {};
      for (const [name, edit] of Object.entries(edits)) {
        const cfg: { apiKey?: string; baseUrl?: string; model?: string; enabled?: boolean } = {};
        if (edit.apiKey !== undefined && edit.apiKey !== '') cfg.apiKey = edit.apiKey;
        if (edit.model) cfg.model = edit.model;
        if (edit.baseUrl) cfg.baseUrl = edit.baseUrl;
        if (edit.enabled !== undefined) cfg.enabled = edit.enabled;
        if (Object.keys(cfg).length > 0) providersCfg[name] = cfg;
      }
      await apiFetch('/admin/llm-config', {
        method: 'PUT',
        body: { preferredProvider: preferred || undefined, providers: providersCfg },
      });
      setFeedback({ type: 'success', msg: '平台 LLM 配置已保存' });
      await loadConfig();
    } catch (err: unknown) {
      setFeedback({ type: 'error', msg: (err as Error).message || '保存失败' });
    } finally { setSaving(false); }
  }

  function formatTokens(n: number): string {
    if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
    if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
    return String(n);
  }

  if (loading) return <div className="flex items-center justify-center min-h-[400px] text-muted-foreground">加载中…</div>;

  return (
    <div className="space-y-6 max-w-4xl pb-12">
      <h1 className="text-xl font-semibold text-foreground flex items-center gap-2">
        <Cpu size={20} />
        平台 LLM 配置
      </h1>
      <p className="text-sm text-muted-foreground">API Key、开关与模型由超级管理员在此配置，费用由平台承担；用户端仅可选择首选模型。</p>

      <div className="flex gap-1 bg-muted/80 p-1 rounded-lg w-fit">
        <button onClick={() => setTab('config')} className={`px-4 py-1.5 text-sm rounded-md cursor-pointer ${tab === 'config' ? 'bg-card text-foreground font-medium shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}>
          配置
        </button>
        <button onClick={() => setTab('usage')} className={`px-4 py-1.5 text-sm rounded-md cursor-pointer ${tab === 'usage' ? 'bg-card text-foreground font-medium shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}>
          <BarChart3 size={14} className="inline mr-1" />
          用量
        </button>
      </div>

      {feedback && (
        <div className={`flex items-center gap-2 p-3 rounded-lg text-sm ${feedback.type === 'success' ? 'bg-emerald-500/10 border border-emerald-500/20 text-emerald-600' : 'bg-destructive/10 border border-destructive/20 text-destructive'}`}>
          {feedback.type === 'success' ? <CheckCircle size={14} /> : <AlertCircle size={14} />}
          {feedback.msg}
        </div>
      )}

      {tab === 'config' && (
        <>
          <div className="bg-card rounded-lg border border-border p-5 space-y-3">
            <div className="flex items-center gap-2 text-sm font-medium text-foreground">
              <Star size={15} />
              平台首选模型（用户未选时使用）
            </div>
            <div className="flex flex-wrap gap-2">
              {providers.map((p) => (
                <button
                  key={p.name}
                  onClick={() => setPreferred(p.name)}
                  className={`px-3 py-1.5 text-sm rounded-lg border-2 cursor-pointer ${preferred === p.name ? 'border-amber-500 bg-muted text-amber-700 font-medium' : 'border-border text-muted-foreground hover:border-border'}`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          {providers.map((p) => {
            const edit = edits[p.name] || {};
            const enabled = edit.enabled !== false;
            const showKey = showKeys[p.name];
            return (
              <div key={p.name} className={`bg-card rounded-lg border p-5 space-y-4 ${enabled ? 'border-border' : 'border-border opacity-60'}`}>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className={`w-2.5 h-2.5 rounded-full ${p.hasApiKey ? 'bg-emerald-500' : 'bg-gray-300'}`} />
                    <span className="text-sm font-medium text-foreground">{p.label}</span>
                    <span className="text-[11px] text-muted-foreground">{p.apiKeySource === 'db' ? '数据库' : p.apiKeySource === 'env' ? 'ENV' : '未配置'}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <a href={p.modelsDoc} target="_blank" rel="noreferrer" className="text-xs text-foreground/80 hover:underline flex items-center gap-1">
                      模型文档 <ExternalLink size={11} />
                    </a>
                    <a href={p.website} target="_blank" rel="noreferrer" className="text-xs hover:underline flex items-center gap-1">
                      获取 Key <ExternalLink size={11} />
                    </a>
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input type="checkbox" checked={enabled} onChange={(e) => updateEdit(p.name, 'enabled', e.target.checked)} className="w-4 h-4 rounded border-border text-foreground" />
                      <span className="text-xs text-muted-foreground">启用</span>
                    </label>
                  </div>
                </div>
                {enabled && (
                  <>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-xs text-muted-foreground mb-1">API Key</label>
                        <div className="relative">
                          <input
                            type={showKey ? 'text' : 'password'}
                            value={edit.apiKey ?? ''}
                            onChange={(e) => updateEdit(p.name, 'apiKey', e.target.value)}
                            placeholder={p.hasApiKey ? '已配置（留空保持不变）' : '请输入 API Key'}
                            className="w-full px-3 py-2 pr-9 text-sm border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-foreground/20"
                          />
                          <button type="button" onClick={() => setShowKeys((prev) => ({ ...prev, [p.name]: !prev[p.name] }))} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground cursor-pointer">
                            {showKey ? <Eye size={14} /> : <EyeOff size={14} />}
                          </button>
                        </div>
                      </div>
                      <div className="relative group/model">
                        <label className="block text-xs text-muted-foreground mb-1">模型</label>
                        <input
                          value={edit.model ?? ''}
                          onChange={(e) => updateEdit(p.name, 'model', e.target.value)}
                          placeholder={`请粘贴模型 ID 或名称（${p.label}，见「模型」文档）`}
                          className="w-full px-3 py-2 text-sm border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-foreground/20"
                        />
                        <div className="absolute left-0 bottom-full mb-1 hidden group-hover/model:block z-50 w-72 px-3 py-2 text-xs text-left text-foreground bg-card border border-border rounded-lg shadow-md">
                          <p className="font-medium text-muted-foreground mb-1">填写说明</p>
                          <p className="text-muted-foreground leading-relaxed">
                            从该厂商控制台或文档中复制「模型 ID」或「推理接入点 ID」，粘贴到本框。豆包需填火山方舟的推理接入点 ID；其他厂商填模型名（如 deepseek-chat、qwen-plus）。详见文档「LLM模型配置说明」。
                          </p>
                        </div>
                      </div>
                      <div>
                        <label className="block text-xs text-muted-foreground mb-1">接口地址</label>
                        <input
                          value={edit.baseUrl ?? ''}
                          onChange={(e) => updateEdit(p.name, 'baseUrl', e.target.value)}
                          placeholder={p.defaultBaseUrl}
                          className="w-full px-3 py-2 text-sm border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-foreground/20"
                        />
                      </div>
                    </div>
                    <div className="flex items-center gap-3 flex-wrap">
                      <button
                        type="button"
                        onClick={() => handleVerify(p.name)}
                        disabled={verifyLoading[p.name] || (!edit.apiKey?.trim() && !p.hasApiKey)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs border border-border rounded-lg hover:bg-muted/50 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                      >
                        {verifyLoading[p.name] ? <Loader2 size={12} className="animate-spin" /> : null}
                        {verifyLoading[p.name] ? '检查中…' : '检查可用'}
                      </button>
                      {verifyStatus[p.name] && (
                        verifyStatus[p.name]!.ok ? (
                          <span className="inline-flex items-center gap-1 text-xs text-emerald-600">
                            <CheckCircle size={14} />
                            可用
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs text-destructive" title={verifyStatus[p.name]!.message}>
                            <AlertCircle size={14} />
                            {verifyStatus[p.name]!.message || '不可用'}
                          </span>
                        )
                      )}
                    </div>
                  </>
                )}
              </div>
            );
          })}

          <div className="flex justify-end">
            <button onClick={handleSave} disabled={saving} className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-foreground text-background hover:opacity-90 disabled:opacity-50 cursor-pointer">
              <Save size={14} />
              {saving ? '保存中…' : '保存配置'}
            </button>
          </div>
        </>
      )}

      {tab === 'usage' && usage && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="bg-card rounded-lg border border-border p-4">
              <div className="text-xs text-muted-foreground">30 天调用</div>
              <div className="text-2xl font-bold text-foreground mt-1">{usage.totalCalls}</div>
            </div>
            <div className="bg-card rounded-lg border border-border p-4">
              <div className="text-xs text-muted-foreground">30 天 Token</div>
              <div className="text-2xl font-bold text-amber-600 mt-1">{formatTokens(usage.totalTokens)}</div>
            </div>
          </div>
          <div className="bg-card rounded-lg border border-border p-5">
            <h3 className="text-sm font-medium text-muted-foreground mb-4 flex items-center gap-2"><Zap size={14} /> 按 Provider</h3>
            <div className="space-y-2">
              {usage.byProvider.map((x) => (
                <div key={x.provider} className="flex items-center justify-between py-2 border-b border-border last:border-0">
                  <span className="text-sm font-medium">{x.label}</span>
                  <span className="text-xs text-muted-foreground">调用 {x.calls} · 成功率 {x.successRate}% · {formatTokens(x.tokens)} tokens</span>
                </div>
              ))}
            </div>
          </div>
          <div className="bg-card rounded-lg border border-border p-5">
            <h3 className="text-sm font-medium text-muted-foreground mb-4">按用途</h3>
            <div className="space-y-2">
              {usage.byPurpose.map((x) => (
                <div key={x.purpose} className="flex items-center justify-between py-2 border-b border-border last:border-0">
                  <span className="text-sm">{x.label}</span>
                  <span className="text-xs text-muted-foreground">{x.calls} 次 · {formatTokens(x.tokens)} tokens</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
