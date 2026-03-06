'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { apiFetch } from '@/lib/api';
import { getUser } from '@/lib/auth';
import { Cpu, CheckCircle, XCircle, AlertCircle, Save, ExternalLink, Eye, EyeOff, Star, BarChart3, Zap, Clock, Hash, Plus, Trash2, RotateCcw, ChevronDown, ChevronUp } from 'lucide-react';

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
  apiKeySource: 'ui' | 'env' | 'none';
}

interface UsageByProvider {
  provider: string;
  label: string;
  calls: number;
  successRate: number;
  avgLatencyMs: number;
  tokens: number;
}

interface UsageByPurpose {
  purpose: string;
  label: string;
  calls: number;
  tokens: number;
}

interface UsageData {
  period: { days: number };
  totalCalls: number;
  totalTokens: number;
  byProvider: UsageByProvider[];
  byPurpose: UsageByPurpose[];
  dailyTokens: { date: string; tokens: number }[];
}

interface EditState {
  [provider: string]: {
    apiKey?: string;
    model?: string;
    baseUrl?: string;
    enabled?: boolean;
    customModelMode?: boolean;
  };
}

export default function LLMManagePage() {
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
  const [modelMgr, setModelMgr] = useState<Record<string, boolean>>({});
  const [newModel, setNewModel] = useState<Record<string, { id: string; name: string; desc: string }>>({});
  const [modelSaving, setModelSaving] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (!getUser()) { router.replace('/login'); return; }
    loadConfig();
    loadUsage();
  }, [router]);

  async function loadConfig() {
    try {
      const data = await apiFetch<{ preferredProvider: string | null; providers: ProviderInfo[] }>('/llm-config');
      setProviders(data.providers);
      setPreferred(data.preferredProvider || '');
      const initEdits: EditState = {};
      for (const p of data.providers) {
        const models = p.models || [];
        const isCustomModel = !!p.customModel && !models.some((m: any) => m.id === p.customModel);
        initEdits[p.name] = { enabled: p.enabled, model: p.customModel, baseUrl: p.customBaseUrl, customModelMode: isCustomModel };
      }
      setEdits(initEdits);
    } catch {} finally { setLoading(false); }
  }

  async function loadUsage() {
    try {
      const data = await apiFetch<UsageData>('/llm-config/usage?days=30');
      setUsage(data);
    } catch {}
  }

  function updateEdit(provider: string, field: string, value: any) {
    setEdits((prev) => ({ ...prev, [provider]: { ...prev[provider], [field]: value } }));
  }

  async function handleSave() {
    setSaving(true);
    setFeedback(null);
    try {
      const providersCfg: Record<string, any> = {};
      for (const [name, edit] of Object.entries(edits)) {
        const cfg: any = {};
        if (edit.apiKey !== undefined && edit.apiKey !== '') cfg.apiKey = edit.apiKey;
        if (edit.model) cfg.model = edit.model;
        if (edit.baseUrl) cfg.baseUrl = edit.baseUrl;
        if (edit.enabled !== undefined) cfg.enabled = edit.enabled;
        if (Object.keys(cfg).length > 0) providersCfg[name] = cfg;
      }
      await apiFetch('/llm-config', {
        method: 'PUT',
        body: { preferredProvider: preferred || undefined, providers: providersCfg },
      });
      setFeedback({ type: 'success', msg: 'LLM 配置已保存，重启后端服务后生效' });
      await loadConfig();
    } catch (err: any) {
      setFeedback({ type: 'error', msg: err.message || '保存失败' });
    } finally { setSaving(false); }
  }

  function formatTokens(n: number): string {
    if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
    if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
    return String(n);
  }

  function addModelToProvider(providerName: string) {
    const input = newModel[providerName];
    if (!input?.id || !input?.name) return;
    const p = providers.find(x => x.name === providerName);
    if (!p) return;
    if (p.models.some(m => m.id === input.id)) {
      setFeedback({ type: 'error', msg: `模型ID "${input.id}" 已存在` });
      return;
    }
    const updated = [...p.models, { id: input.id, name: input.name, desc: input.desc || '' }];
    setProviders(prev => prev.map(x => x.name === providerName ? { ...x, models: updated } : x));
    setNewModel(prev => ({ ...prev, [providerName]: { id: '', name: '', desc: '' } }));
  }

  function removeModelFromProvider(providerName: string, modelId: string) {
    setProviders(prev => prev.map(x =>
      x.name === providerName ? { ...x, models: x.models.filter(m => m.id !== modelId) } : x
    ));
  }

  async function saveModels(providerName: string) {
    const p = providers.find(x => x.name === providerName);
    if (!p) return;
    setModelSaving(prev => ({ ...prev, [providerName]: true }));
    try {
      await apiFetch('/llm-config/models', { method: 'PUT', body: { provider: providerName, models: p.models } });
      setFeedback({ type: 'success', msg: `${p.label} 模型列表已更新` });
    } catch (err: any) {
      setFeedback({ type: 'error', msg: err.message || '保存失败' });
    } finally {
      setModelSaving(prev => ({ ...prev, [providerName]: false }));
    }
  }

  async function resetModels(providerName: string) {
    const p = providers.find(x => x.name === providerName);
    if (!p) return;
    setModelSaving(prev => ({ ...prev, [providerName]: true }));
    try {
      const res = await apiFetch<{ provider: string; models: ModelOption[] }>('/llm-config/models?provider=' + providerName, { method: 'DELETE' });
      setProviders(prev => prev.map(x => x.name === providerName ? { ...x, models: res.models } : x));
      setFeedback({ type: 'success', msg: `${p.label} 已恢复默认模型列表` });
    } catch (err: any) {
      setFeedback({ type: 'error', msg: err.message || '恢复失败' });
    } finally {
      setModelSaving(prev => ({ ...prev, [providerName]: false }));
    }
  }

  if (loading) return <div className="flex items-center justify-center min-h-[400px] text-muted-foreground">加载中...</div>;

  const configuredCount = providers.filter(p => p.hasApiKey).length;
  const enabledCount = providers.filter(p => p.hasApiKey && (edits[p.name]?.enabled !== false)).length;

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-12">
      <div>
        <h1 className="text-xl font-semibold text-foreground flex items-center gap-2">
          <Cpu size={20} className="text-foreground" />
          AI 模型管理
        </h1>
        <p className="text-sm text-muted-foreground mt-1">配置和管理写作所使用的大语言模型，查看用量和性能数据</p>
      </div>

      {/* 概览卡片 */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="bg-card rounded-lg border border-border p-4">
          <div className="text-xs text-muted-foreground">支持模型</div>
          <div className="text-2xl font-bold text-foreground mt-1">{providers.length}</div>
        </div>
        <div className="bg-card rounded-lg border border-border p-4">
          <div className="text-xs text-muted-foreground">已配置</div>
          <div className="text-2xl font-bold text-emerald-600 mt-1">{configuredCount}</div>
        </div>
        <div className="bg-card rounded-lg border border-border p-4">
          <div className="text-xs text-muted-foreground">30天调用</div>
          <div className="text-2xl font-bold text-foreground mt-1">{usage?.totalCalls || 0}</div>
        </div>
        <div className="bg-card rounded-lg border border-border p-4">
          <div className="text-xs text-muted-foreground">30天Token</div>
          <div className="text-2xl font-bold text-amber-600 mt-1">{formatTokens(usage?.totalTokens || 0)}</div>
        </div>
      </div>

      {/* Tab 切换 */}
      <div className="flex gap-1 bg-muted/80 p-1 rounded-lg w-fit">
        <button onClick={() => setTab('config')} className={`px-4 py-1.5 text-sm rounded-md transition-colors cursor-pointer ${tab === 'config' ? 'bg-card text-foreground font-medium shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}>
          模型配置
        </button>
        <button onClick={() => setTab('usage')} className={`px-4 py-1.5 text-sm rounded-md transition-colors cursor-pointer ${tab === 'usage' ? 'bg-card text-foreground font-medium shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}>
          用量统计
        </button>
      </div>

      {feedback && (
        <div className={`flex items-center gap-2 p-3 rounded-lg text-sm ${feedback.type === 'success' ? 'bg-emerald-500/10 border border-emerald-500/20 text-emerald-600' : 'bg-destructive/10 border border-destructive/20 text-destructive'}`}>
          {feedback.type === 'success' ? <CheckCircle size={14} /> : <AlertCircle size={14} />}
          {feedback.msg}
        </div>
      )}

      {/* 配置 Tab */}
      {tab === 'config' && (
        <div className="space-y-4">
          {/* 首选模型 */}
          <div className="bg-card rounded-lg border border-border p-5 space-y-3">
            <div className="flex items-center gap-2 text-sm font-medium text-foreground">
              <Star size={15} className="text-foreground/80" />
              首选模型
              <span className="text-xs text-muted-foreground font-normal">（优先使用此模型，失败后自动切换到其他已配置的模型）</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {providers.filter(p => p.hasApiKey).map((p) => (
                <button
                  key={p.name}
                  onClick={() => setPreferred(p.name)}
                  className={`px-3 py-1.5 text-sm rounded-lg border-2 transition-all cursor-pointer ${
                    preferred === p.name
                      ? 'border-amber-500 bg-muted text-amber-700 font-medium'
                      : 'border-border text-muted-foreground hover:border-border'
                  }`}
                >
                  {p.label}
                </button>
              ))}
              {configuredCount === 0 && <span className="text-xs text-muted-foreground">请先配置至少一个模型的 API Key</span>}
            </div>
          </div>

          {/* 各模型配置卡片 */}
          {providers.map((p) => {
            const edit = edits[p.name] || {};
            const enabled = edit.enabled !== false;
            const showKey = showKeys[p.name];

            return (
              <div key={p.name} className={`bg-card rounded-lg border p-5 space-y-4 transition-opacity ${enabled ? 'border-border' : 'border-border opacity-60'}`}>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className={`w-2.5 h-2.5 rounded-full ${p.hasApiKey ? 'bg-emerald-500' : 'bg-gray-300'}`} />
                    <span className="text-sm font-medium text-foreground">{p.label}</span>
                    <span className="text-[11px] text-muted-foreground">{p.name}</span>
                    {p.apiKeySource === 'env' && <span className="text-[10px] px-1.5 py-0.5 rounded bg-muted text-foreground border border-border">ENV配置</span>}
                    {p.apiKeySource === 'ui' && <span className="text-[10px] px-1.5 py-0.5 rounded bg-muted text-foreground border border-border">页面配置</span>}
                    {preferred === p.name && <span className="text-[10px] px-1.5 py-0.5 rounded bg-muted text-amber-600 border border-amber-200">首选</span>}
                  </div>
                  <div className="flex items-center gap-3">
                    <button type="button" onClick={() => window.open(p.modelsDoc, '_blank')} className="text-xs text-foreground/80 hover:text-foreground hover:underline flex items-center gap-1 cursor-pointer">
                      模型列表 <ExternalLink size={11} />
                    </button>
                    <button type="button" onClick={() => window.open(p.website, '_blank')} className="text-xs text-foreground hover:text-foreground hover:underline flex items-center gap-1 cursor-pointer">
                      获取Key <ExternalLink size={11} />
                    </button>
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={enabled}
                        onChange={(e) => updateEdit(p.name, 'enabled', e.target.checked)}
                        className="w-4 h-4 rounded border-border text-foreground focus:ring-foreground/20"
                      />
                      <span className="text-xs text-muted-foreground">启用</span>
                    </label>
                  </div>
                </div>

                {enabled && (<>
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
                        <button
                          type="button"
                          onClick={() => setShowKeys(prev => ({ ...prev, [p.name]: !prev[p.name] }))}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-muted-foreground cursor-pointer"
                        >
                          {showKey ? <Eye size={14} /> : <EyeOff size={14} />}
                        </button>
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs text-muted-foreground mb-1">模型选择</label>
                      {(() => {
                        const models = p.models || [];
                        const currentVal = edit.model || '';
                        const inList = !currentVal || models.some(m => m.id === currentVal);
                        const isCustom = edit.customModelMode || (!inList && !!currentVal);
                        return (
                          <div className="space-y-1.5">
                            <select
                              value={isCustom ? '__custom__' : (currentVal || p.defaultModel)}
                              onChange={(e) => {
                                if (e.target.value === '__custom__') {
                                  setEdits(prev => ({ ...prev, [p.name]: { ...prev[p.name], customModelMode: true, model: '' } }));
                                } else {
                                  setEdits(prev => ({ ...prev, [p.name]: { ...prev[p.name], customModelMode: false, model: e.target.value } }));
                                }
                              }}
                              className="w-full px-3 py-2 text-sm border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-foreground/20 bg-card cursor-pointer"
                            >
                              {models.map((m) => (
                                <option key={m.id} value={m.id}>
                                  {m.name}{m.id === p.defaultModel ? '（默认）' : ''} — {m.desc}
                                </option>
                              ))}
                              <option value="__custom__">手动输入新模型ID...</option>
                            </select>
                            {isCustom && (
                              <input
                                value={currentVal}
                                onChange={(e) => updateEdit(p.name, 'model', e.target.value)}
                                placeholder={`输入模型ID，如 ${p.defaultModel}-v2`}
                                autoFocus
                                className="w-full px-3 py-2 text-sm border border-amber-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/20 bg-muted"
                              />
                            )}
                          </div>
                        );
                      })()}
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

                  {/* 模型列表管理 */}
                  <div className="border-t border-border pt-3 mt-1">
                    <button
                      onClick={() => setModelMgr(prev => ({ ...prev, [p.name]: !prev[p.name] }))}
                      className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground cursor-pointer"
                    >
                      {modelMgr[p.name] ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                      管理可用模型列表（{p.models.length} 个）
                    </button>

                    {modelMgr[p.name] && (
                      <div className="mt-3 space-y-2.5">
                        <div className="flex flex-wrap gap-1.5">
                          {p.models.map((m) => (
                            <div key={m.id} className="flex items-center gap-1.5 px-2.5 py-1.5 bg-muted border border-border rounded-lg text-xs group">
                              <span className="font-medium text-foreground">{m.name}</span>
                              <span className="text-muted-foreground">{m.id}</span>
                              <button
                                onClick={() => removeModelFromProvider(p.name, m.id)}
                                className="text-muted-foreground/60 hover:text-destructive transition-colors cursor-pointer ml-0.5 opacity-0 group-hover:opacity-100"
                                title="移除"
                              >
                                <Trash2 size={12} />
                              </button>
                            </div>
                          ))}
                        </div>

                        <div className="flex items-end gap-2">
                          <div className="flex-1 grid grid-cols-3 gap-2">
                            <input
                              value={newModel[p.name]?.id || ''}
                              onChange={(e) => setNewModel(prev => ({ ...prev, [p.name]: { ...prev[p.name], id: e.target.value, name: prev[p.name]?.name || '', desc: prev[p.name]?.desc || '' } }))}
                              placeholder="模型ID *"
                              className="px-2.5 py-1.5 text-xs border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-foreground/20"
                            />
                            <input
                              value={newModel[p.name]?.name || ''}
                              onChange={(e) => setNewModel(prev => ({ ...prev, [p.name]: { ...prev[p.name], id: prev[p.name]?.id || '', name: e.target.value, desc: prev[p.name]?.desc || '' } }))}
                              placeholder="显示名称 *"
                              className="px-2.5 py-1.5 text-xs border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-foreground/20"
                            />
                            <input
                              value={newModel[p.name]?.desc || ''}
                              onChange={(e) => setNewModel(prev => ({ ...prev, [p.name]: { ...prev[p.name], id: prev[p.name]?.id || '', name: prev[p.name]?.name || '', desc: e.target.value } }))}
                              placeholder="简要描述"
                              className="px-2.5 py-1.5 text-xs border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-foreground/20"
                            />
                          </div>
                          <button
                            onClick={() => addModelToProvider(p.name)}
                            disabled={!newModel[p.name]?.id || !newModel[p.name]?.name}
                            className="px-3 py-1.5 text-xs bg-foreground text-background rounded-lg hover:bg-foreground/90 disabled:opacity-40 flex items-center gap-1 cursor-pointer whitespace-nowrap"
                          >
                            <Plus size={12} />
                            添加
                          </button>
                        </div>

                        <div className="flex items-center gap-2 pt-1">
                          <button
                            onClick={() => saveModels(p.name)}
                            disabled={modelSaving[p.name]}
                            className="px-3 py-1.5 text-xs bg-emerald-500 text-background rounded-lg hover:bg-emerald-600 disabled:opacity-50 flex items-center gap-1 cursor-pointer"
                          >
                            <Save size={12} />
                            {modelSaving[p.name] ? '保存中...' : '保存列表'}
                          </button>
                          <button
                            onClick={() => resetModels(p.name)}
                            disabled={modelSaving[p.name]}
                            className="px-3 py-1.5 text-xs border border-border text-muted-foreground rounded-lg hover:bg-muted/50 disabled:opacity-50 flex items-center gap-1 cursor-pointer"
                          >
                            <RotateCcw size={12} />
                            恢复默认
                          </button>
                          <button type="button" onClick={() => window.open(p.modelsDoc, '_blank')} className="text-[11px] text-foreground/80 hover:text-foreground hover:underline flex items-center gap-1 cursor-pointer">
                            去官方查看最新模型ID <ExternalLink size={10} />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </>)}
              </div>
            );
          })}

          {/* 保存按钮 */}
          <div className="flex items-center justify-between">
            <p className="text-xs text-muted-foreground">在页面配置的 API Key 会覆盖 .env 中的配置</p>
            <button
              onClick={handleSave}
              disabled={saving}
              className="px-6 py-2.5 bg-foreground text-background rounded-lg text-sm font-medium hover:bg-foreground/90 disabled:opacity-50 transition-colors flex items-center gap-2 cursor-pointer"
            >
              <Save size={16} />
              {saving ? '保存中...' : '保存配置'}
            </button>
          </div>
        </div>
      )}

      {/* 用量 Tab */}
      {tab === 'usage' && usage && (
        <div className="space-y-6">
          {/* 按模型统计 */}
          <div className="bg-card rounded-lg border border-border p-5 space-y-4">
            <h3 className="text-sm font-medium text-foreground flex items-center gap-2">
              <BarChart3 size={15} className="text-foreground" />
              按模型统计（近30天）
            </h3>
            {usage.byProvider.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-4">暂无调用记录</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-xs text-muted-foreground border-b border-border">
                      <th className="text-left py-2 font-normal">模型</th>
                      <th className="text-right py-2 font-normal">调用次数</th>
                      <th className="text-right py-2 font-normal">成功率</th>
                      <th className="text-right py-2 font-normal">平均延迟</th>
                      <th className="text-right py-2 font-normal">Token消耗</th>
                    </tr>
                  </thead>
                  <tbody>
                    {usage.byProvider.map((p) => (
                      <tr key={p.provider} className="border-b border-border">
                        <td className="py-2.5 font-medium text-foreground">{p.label}</td>
                        <td className="py-2.5 text-right text-muted-foreground">{p.calls}</td>
                        <td className="py-2.5 text-right">
                          <span className={`inline-flex items-center gap-1 ${p.successRate >= 80 ? 'text-emerald-600' : p.successRate >= 50 ? 'text-amber-600' : 'text-destructive'}`}>
                            {p.successRate >= 80 ? <CheckCircle size={12} /> : <XCircle size={12} />}
                            {p.successRate}%
                          </span>
                        </td>
                        <td className="py-2.5 text-right text-muted-foreground flex items-center justify-end gap-1">
                          <Clock size={12} className="text-muted-foreground" />
                          {p.avgLatencyMs > 1000 ? `${(p.avgLatencyMs / 1000).toFixed(1)}s` : `${p.avgLatencyMs}ms`}
                        </td>
                        <td className="py-2.5 text-right text-muted-foreground">{formatTokens(p.tokens)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* 按用途统计 */}
          <div className="bg-card rounded-lg border border-border p-5 space-y-4">
            <h3 className="text-sm font-medium text-foreground flex items-center gap-2">
              <Zap size={15} className="text-foreground/80" />
              按功能用途统计
            </h3>
            {usage.byPurpose.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-4">暂无调用记录</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {usage.byPurpose.map((p) => {
                  const maxTokens = Math.max(...usage.byPurpose.map(x => x.tokens), 1);
                  const pct = Math.round((p.tokens / maxTokens) * 100);
                  return (
                    <div key={p.purpose} className="p-3 rounded-lg border border-border">
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-sm font-medium text-foreground">{p.label}</span>
                        <span className="text-xs text-muted-foreground">{p.calls} 次调用</span>
                      </div>
                      <div className="h-2 bg-muted/80 rounded-full overflow-hidden">
                        <div className="h-full bg-foreground text-background rounded-full transition-all" style={{ width: `${pct}%` }} />
                      </div>
                      <div className="flex items-center justify-end gap-1 mt-1.5">
                        <Hash size={11} className="text-muted-foreground" />
                        <span className="text-xs text-muted-foreground">{formatTokens(p.tokens)} tokens</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* 每日Token趋势 */}
          {usage.dailyTokens.length > 0 && (
            <div className="bg-card rounded-lg border border-border p-5 space-y-4">
              <h3 className="text-sm font-medium text-foreground">每日 Token 消耗趋势</h3>
              <div className="flex items-end gap-1 h-32">
                {(() => {
                  const max = Math.max(...usage.dailyTokens.map(d => d.tokens), 1);
                  return usage.dailyTokens.slice(-30).map((d) => (
                    <div key={d.date} className="flex-1 flex flex-col items-center justify-end group relative">
                      <div
                        className="w-full bg-foreground text-background rounded-t-sm min-h-[2px] transition-all hover:bg-foreground text-background"
                        style={{ height: `${Math.max(2, (d.tokens / max) * 100)}%` }}
                      />
                      <div className="absolute -top-8 bg-gray-800 text-background text-[10px] px-1.5 py-0.5 rounded opacity-0 group-hover:opacity-100 whitespace-nowrap pointer-events-none">
                        {d.date.slice(5)}: {formatTokens(d.tokens)}
                      </div>
                    </div>
                  ));
                })()}
              </div>
              <div className="flex justify-between text-[10px] text-muted-foreground">
                <span>{usage.dailyTokens[0]?.date.slice(5)}</span>
                <span>{usage.dailyTokens[usage.dailyTokens.length - 1]?.date.slice(5)}</span>
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'usage' && !usage && (
        <div className="text-center py-12 text-sm text-muted-foreground">加载用量数据中...</div>
      )}
    </div>
  );
}
