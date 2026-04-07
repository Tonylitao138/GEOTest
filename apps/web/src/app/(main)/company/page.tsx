'use client';

import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { apiFetch } from '@/lib/api';
import { getUser, refreshTokens } from '@/lib/auth';
import { Building2, Package, Plus, Trash2, KeyRound, CheckCircle, Info, AlertTriangle, Pencil, X, Save, Cpu } from 'lucide-react';
import { pinyin } from 'pinyin-pro';

interface Company {
  id: string;
  name: string;
  industry: string;
  description?: string;
  website?: string;
}

interface Product {
  id: string;
  name: string;
  description?: string;
  keywords?: string[];
}

type FeedbackType = 'success' | 'info' | 'warn' | 'error';

function toSnapshot(f: { name: string; industry: string; description: string; website: string }) {
  return JSON.stringify({ name: f.name.trim(), industry: f.industry.trim(), description: f.description.trim(), website: f.website.trim() });
}

function generatePinyinUrl(companyName: string): string {
  const py = pinyin(companyName, { toneType: 'none', type: 'array' }).join('');
  const clean = py.replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
  return clean ? `https://www.${clean}.com` : '';
}

const COMPANY_CACHE_KEY = 'company_page_cache';

function getCacheKey(): string {
  try {
    const token = localStorage.getItem('accessToken') || '';
    // 用 token 前 16 个字符区分不同用户的缓存，防止切换账号时读到旧数据
    return `${COMPANY_CACHE_KEY}_${token.slice(0, 16)}`;
  } catch { return COMPANY_CACHE_KEY; }
}

function readCache(): { company: Company; products: Product[] } | null {
  try {
    const raw = sessionStorage.getItem(getCacheKey());
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}

export default function CompanyPage() {
  const router = useRouter();

  // 先用缓存初始化，避免页面切换回来时闪烁空白
  const cached = typeof window !== 'undefined' ? readCache() : null;
  const [company, setCompany] = useState<Company | null>(cached?.company ?? null);
  const [products, setProducts] = useState<Product[]>(cached?.products ?? []);
  const [loading, setLoading] = useState(!cached);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState<{ msg: string; type: FeedbackType } | null>(null);
  const [savedSnapshot, setSavedSnapshot] = useState(
    cached?.company ? toSnapshot({ name: cached.company.name, industry: cached.company.industry, description: cached.company.description || '', website: (cached.company as any).website || '' }) : ''
  );

  const [form, setForm] = useState(
    cached?.company
      ? { name: cached.company.name, industry: cached.company.industry, description: cached.company.description || '', website: (cached.company as any).website || '' }
      : { name: '', industry: '', description: '', website: '' }
  );
  const [prodForm, setProdForm] = useState({ name: '', description: '' });
  const [showProdForm, setShowProdForm] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState({ name: '', description: '' });
  const [editSaving, setEditSaving] = useState(false);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);

  const loadingRef = useRef(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    if (!getUser()) { router.replace('/login'); return; }
    loadData();
    checkApiKey();
    return () => { mountedRef.current = false; };
  }, [router]);

  async function checkApiKey() {
    try {
      const data = await apiFetch<{ providers: { hasApiKey: boolean }[] }>('/llm-config');
      const configured = data.providers.some((p) => p.hasApiKey);
      if (mountedRef.current) setHasApiKey(configured);
    } catch {
      // 无权限或请求失败时不阻断页面
      if (mountedRef.current) setHasApiKey(null);
    }
  }

  function setFB(msg: string, type: FeedbackType) {
    setFeedback({ msg, type });
    setError('');
  }

  async function loadData() {
    if (loadingRef.current) return;
    loadingRef.current = true;
    try {
      const data = await apiFetch<any>('/company');
      if (!mountedRef.current) return;
      if (data && data.id) {
        const prods = data.products || [];
        setCompany(data);
        const f = { name: data.name, industry: data.industry, description: data.description || '', website: data.website || '' };
        setForm(f);
        setSavedSnapshot(toSnapshot(f));
        setProducts(prods);
        try { sessionStorage.setItem(getCacheKey(), JSON.stringify({ company: data, products: prods })); } catch {}
      } else {
        // 当前账号未配置企业，清空缓存和状态，避免展示上一账号的数据
        setCompany(null);
        setProducts([]);
        setForm({ name: '', industry: '', description: '', website: '' });
        setSavedSnapshot('');
        try { sessionStorage.removeItem(getCacheKey()); } catch {}
      }
    } catch {
      // 请求失败不清空已有数据
    } finally {
      if (mountedRef.current) setLoading(false);
      loadingRef.current = false;
    }
  }

  async function clearField(field: 'website' | 'description') {
    setForm((prev) => ({ ...prev, [field]: '' }));
    if (!company) return;
    try {
      const data = await apiFetch<Company>('/company', {
        method: 'PATCH',
        body: { [field]: '' },
      });
      setCompany(data);
      const f = { name: data.name, industry: data.industry, description: data.description || '', website: data.website || '' };
      setForm(f);
      setSavedSnapshot(toSnapshot(f));
    } catch (err: any) {
      setFB('清空失败：' + err.message, 'error');
    }
  }

  async function handleSaveCompany(e: React.FormEvent) {
    e.preventDefault();

    const submittedForm = { ...form };
    if (!submittedForm.website.trim() && submittedForm.name.trim()) {
      const generated = generatePinyinUrl(submittedForm.name.trim());
      submittedForm.website = generated;
      setForm(submittedForm);
      setFB('未填写官网，已根据企业名称自动生成拼音域名。如有正式官网，建议修改后重新保存。如需定制专属域名，请联系客服获取AI收录优化方案。', 'error');
    }

    if (company && toSnapshot(submittedForm) === savedSnapshot) {
      setFB('信息未做修改，无需重复保存', 'info');
      return;
    }

    setSaving(true);
    setError('');
    try {
      const data = await apiFetch<Company>('/company', { method: 'POST', body: submittedForm });
      setCompany(data);
      const returnedForm = { name: data.name, industry: data.industry, description: data.description || '', website: data.website || '' };
      setForm(returnedForm);
      setSavedSnapshot(toSnapshot(returnedForm));
      if (!getUser()?.companyId) {
        await refreshTokens();
      }
      if (!form.website.trim() && submittedForm.website) {
        // already showed warn feedback above
      } else {
        setFB(company ? '企业信息已保存成功' : '企业创建成功，请在右侧添加核心产品', 'success');
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleAddProduct(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    try {
      const data = await apiFetch<Product>('/company/products', { method: 'POST', body: prodForm });
      setProducts((prev) => [data, ...prev]);
      setProdForm({ name: '', description: '' });
      setShowProdForm(false);
      setFB(`产品「${data.name}」已添加`, 'success');
    } catch (err: any) {
      setError(err.message);
    }
  }

  function startEdit(p: Product) {
    setEditingId(p.id);
    setEditForm({ name: p.name, description: p.description || '' });
    setDeleteConfirmId(null);
  }

  function cancelEdit() {
    setEditingId(null);
    setEditForm({ name: '', description: '' });
  }

  async function handleSaveProduct(id: string) {
    if (!editForm.name.trim()) return;
    setEditSaving(true);
    try {
      const prev = products.find((p) => p.id === id);
      const nameChanged = prev && prev.name !== editForm.name.trim();
      const data = await apiFetch<Product>(`/company/products/${id}`, { method: 'PATCH', body: editForm });
      setProducts((ps) => ps.map((p) => p.id === id ? data : p));
      setEditingId(null);
      if (nameChanged) {
        localStorage.removeItem(`kw_basket_${id}`);
        localStorage.removeItem(`kw_region_${id}`);
        sessionStorage.removeItem(`distill_job_${id}`);
      }
      setFB(`产品「${data.name}」已更新`, 'success');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setEditSaving(false);
    }
  }

  async function handleDeleteProduct(id: string) {
    try {
      await apiFetch(`/company/products/${id}`, { method: 'DELETE' });
      setProducts((prev) => prev.filter((p) => p.id !== id));
      setDeleteConfirmId(null);
      setFB('产品及其关联数据已删除', 'success');
    } catch (err: any) {
      setError(err.message);
    }
  }

  const [hasApiKey, setHasApiKey] = useState<boolean | null>(null);
  const [clearAllConfirm, setClearAllConfirm] = useState(false);
  async function handleClearAllProducts() {
    try {
      await Promise.all(products.map((p) => apiFetch(`/company/products/${p.id}`, { method: 'DELETE' })));
      setProducts([]);
      setClearAllConfirm(false);
      setFB('已清空全部产品及关联数据', 'success');
    } catch (err: any) {
      setError(err.message);
    }
  }

  if (loading) return <div className="flex items-center justify-center h-full text-muted-foreground">加载中...</div>;

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
        <h1 className="text-xl font-semibold text-foreground">转化目标</h1>

        {/* API Key 未配置提示 */}
        {hasApiKey === false && (
          <div className="flex items-start gap-3 p-4 rounded-lg bg-amber-50 border border-amber-300 text-amber-800">
            <Cpu size={18} className="flex-shrink-0 mt-0.5 text-amber-600" />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold">使用前请先配置 AI 模型 API Key</p>
              <p className="text-xs mt-1 leading-relaxed text-amber-700">
                智荐通不提供共享 API Key。您需要前往「AI 模型管理」页面，配置至少一个大模型（如 DeepSeek、豆包、通义千问）的 API Key，才能使用关键词蒸馏、文章生成等 AI 功能。
              </p>
            </div>
            <button
              onClick={() => router.push('/llm')}
              className="flex-shrink-0 px-3 py-1.5 bg-amber-600 text-white text-xs font-medium rounded-md hover:bg-amber-700 transition-colors cursor-pointer whitespace-nowrap"
            >
              去配置 →
            </button>
          </div>
        )}

        {feedback && (
          <div className={`flex items-center gap-2 p-4 rounded-lg text-sm ${
            feedback.type === 'success' ? 'bg-emerald-500/10 border border-emerald-500/20 text-emerald-600' :
            feedback.type === 'error' ? 'bg-destructive/10 border border-destructive/20 text-destructive' :
            feedback.type === 'info' ? 'bg-muted border border-foreground/20 text-foreground' :
            'bg-muted border border-amber-200 text-amber-700'
          }`}>
            {feedback.type === 'success' ? <CheckCircle size={16} className="text-emerald-500 flex-shrink-0" /> :
             feedback.type === 'error' ? <AlertTriangle size={16} className="text-destructive flex-shrink-0" /> :
             feedback.type === 'warn' ? <AlertTriangle size={16} className="text-foreground/80 flex-shrink-0" /> :
             <Info size={16} className="text-foreground flex-shrink-0" />}
            {feedback.msg}
          </div>
        )}
        {error && <div className="p-4 rounded-lg bg-destructive/10 border border-destructive/20 text-sm text-destructive">{error}</div>}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <section className="bg-card rounded-lg p-6 shadow-sm border border-border">
            <div className="flex items-center gap-2 mb-6 text-foreground">
              <Building2 className="text-foreground" size={20} />
              <h2 className="text-base font-semibold">企业基础信息</h2>
            </div>
            
            <form onSubmit={handleSaveCompany} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-foreground mb-1.5">企业名称 *</label>
                <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required placeholder="例如：某某科技有限公司" className="w-full px-4 py-2.5 rounded-lg border border-border bg-muted/50 text-sm focus:outline-none focus:ring-2 focus:ring-foreground/20 focus:border-foreground transition-colors" />
                <p className="mt-1 text-xs text-muted-foreground">文章中会以此名称植入品牌露出，如"XX公司在该领域的实践表明…"</p>
              </div>
              <div>
                <label className="block text-sm font-medium text-foreground mb-1.5">所属行业 *</label>
                <input value={form.industry} onChange={(e) => setForm({ ...form, industry: e.target.value })} required placeholder="例如：SaaS软件、智能制造" className="w-full px-4 py-2.5 rounded-lg border border-border bg-muted/50 text-sm focus:outline-none focus:ring-2 focus:ring-foreground/20 focus:border-foreground transition-colors" />
                <p className="mt-1 text-xs text-muted-foreground">决定 AI 用哪个行业的专业术语写作，同时影响关键词蒸馏方向</p>
              </div>
              <div>
                <label className="block text-sm font-medium text-foreground mb-1.5">企业官网</label>
                <div className="relative">
                  <input value={form.website} onChange={(e) => setForm({ ...form, website: e.target.value })} placeholder="https://www.example.com（留空将自动生成拼音域名）" className="w-full px-4 py-2.5 pr-9 rounded-lg border border-border bg-muted/50 text-sm focus:outline-none focus:ring-2 focus:ring-foreground/20 focus:border-foreground transition-colors" />
                  {form.website && <button type="button" onClick={() => clearField('website')} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-muted-foreground"><X size={14} /></button>}
                </div>
                <p className="mt-1.5 text-xs text-muted-foreground">文章结尾和 Schema.org 结构化数据中会引用此链接，有助于 AI 搜索收录</p>
              </div>
              <div>
                <label className="block text-sm font-medium text-foreground mb-1.5">业务描述</label>
                <div className="relative">
                  <textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} rows={4} placeholder="描述企业的核心业务、产品优势等..." className="w-full px-4 py-2.5 pr-9 rounded-lg border border-border bg-muted/50 text-sm focus:outline-none focus:ring-2 focus:ring-foreground/20 focus:border-foreground transition-colors resize-none" />
                  {form.description && <button type="button" onClick={() => clearField('description')} className="absolute right-3 top-3 text-muted-foreground hover:text-muted-foreground"><X size={14} /></button>}
                </div>
                <p className="mt-1 text-xs text-muted-foreground">AI 写作时会融入这些业务特色，让品牌植入更自然、更贴合实际</p>
              </div>
              <div className="pt-2">
                <button type="submit" disabled={saving} className="w-full px-4 py-2.5 rounded-md bg-foreground text-background text-sm font-medium hover:bg-foreground/90 disabled:opacity-50 transition-colors cursor-pointer">
                  {saving ? '保存中...' : company ? '保存更新' : '创建转化目标'}
                </button>
              </div>
            </form>
          </section>

          <section className={`bg-card rounded-lg p-6 shadow-sm border border-border flex flex-col ${!company ? 'opacity-50 pointer-events-none' : ''}`}>
            <div className="flex items-center justify-between mb-6">
              <div>
                <div className="flex items-center gap-2 text-foreground">
                  <Package className="text-foreground" size={20} />
                  <h2 className="text-base font-semibold">核心产品/服务</h2>
                </div>
                <p className="text-xs text-muted-foreground mt-1 ml-7">每个产品对应一套独立的关键词和文章，描述用于让 AI 理解卖点</p>
              </div>
              {company && products.length > 1 && !showProdForm && (
                clearAllConfirm ? (
                  <div className="flex items-center gap-1 text-xs">
                    <button onClick={handleClearAllProducts} className="text-destructive font-medium hover:text-destructive cursor-pointer">确认清空全部</button>
                    <span className="text-muted-foreground/60">|</span>
                    <button onClick={() => setClearAllConfirm(false)} className="text-muted-foreground hover:text-foreground cursor-pointer">取消</button>
                  </div>
                ) : (
                  <button onClick={() => setClearAllConfirm(true)} className="flex items-center gap-1 text-sm text-destructive hover:text-destructive font-medium cursor-pointer">
                    <Trash2 size={14} /> 清空全部
                  </button>
                )
              )}
            </div>

            {!company ? (
              <div className="flex-1 flex items-center justify-center text-sm text-muted-foreground">
                请先保存企业基础信息
              </div>
            ) : (
              <div className="flex-1 flex flex-col">
                {showProdForm && (
                  <form onSubmit={handleAddProduct} className="mb-6 p-4 bg-muted rounded-lg border border-border space-y-3">
                    <div className="relative">
                      <input value={prodForm.name} onChange={(e) => setProdForm({ ...prodForm, name: e.target.value })} placeholder="例如：办公室装修、企业培训、SaaS ERP" required className="w-full px-3 py-2 pr-8 rounded-md border border-border text-sm focus:outline-none focus:ring-1 focus:ring-foreground/50" />
                      {prodForm.name && <button type="button" onClick={() => setProdForm({ ...prodForm, name: '' })} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-muted-foreground"><X size={14} /></button>}
                    </div>
                    <p className="text-xs text-muted-foreground leading-snug">只填核心产品词，<span className="font-medium text-foreground">不要加地区</span>（如"办公室装修"）。地区在关键词蒸馏时单独选择，系统会自动融入。</p>
                    <div className="relative">
                      <input value={prodForm.description} onChange={(e) => setProdForm({ ...prodForm, description: e.target.value })} placeholder="一句话卖点描述" className="w-full px-3 py-2 pr-8 rounded-md border border-border text-sm focus:outline-none focus:ring-1 focus:ring-foreground/50" />
                      {prodForm.description && <button type="button" onClick={() => setProdForm({ ...prodForm, description: '' })} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-muted-foreground"><X size={14} /></button>}
                    </div>
                    <div className="flex gap-2 pt-1">
                      <button type="submit" className="flex-1 px-3 py-2 rounded-md bg-foreground text-background text-sm font-medium hover:bg-foreground/90 cursor-pointer">确定添加</button>
                      <button type="button" onClick={() => setShowProdForm(false)} className="px-3 py-2 rounded-md bg-card border border-border text-muted-foreground text-sm font-medium hover:bg-muted/50 cursor-pointer">取消</button>
                    </div>
                  </form>
                )}

                {products.length === 0 && !showProdForm ? (
                  <div className="flex-1 flex items-center justify-center flex-col gap-4 py-8">
                    <Package size={36} className="text-muted-foreground/20" />
                    <p className="text-sm text-muted-foreground">暂无产品，添加后 AI 将在文章中植入品牌</p>
                    <button
                      onClick={() => setShowProdForm(true)}
                      className="flex items-center gap-2 px-5 py-2.5 rounded-lg bg-indigo-500 text-white text-sm font-medium hover:bg-indigo-600 transition-colors cursor-pointer shadow-sm"
                    >
                      <Plus size={16} />
                      添加第一个产品
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3 overflow-y-auto pr-1 flex-1 pb-1">
                    {products.map((p) => (
                      <div key={p.id} className="group p-4 border border-border rounded-lg hover:border-foreground/20 hover:bg-muted/30 transition-all">
                        {editingId === p.id ? (
                          <div className="space-y-3">
                            <div className="relative">
                              <input value={editForm.name} onChange={(e) => setEditForm({ ...editForm, name: e.target.value })} className="w-full px-3 py-2 pr-8 rounded-md border border-foreground/30 text-sm focus:outline-none focus:ring-1 focus:ring-foreground/50" />
                              {editForm.name && <button type="button" onClick={() => setEditForm({ ...editForm, name: '' })} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-muted-foreground"><X size={14} /></button>}
                            </div>
                            <div className="relative">
                              <input value={editForm.description} onChange={(e) => setEditForm({ ...editForm, description: e.target.value })} placeholder="一句话卖点描述" className="w-full px-3 py-2 pr-8 rounded-md border border-border text-sm focus:outline-none focus:ring-1 focus:ring-foreground/50" />
                              {editForm.description && <button type="button" onClick={() => setEditForm({ ...editForm, description: '' })} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-muted-foreground"><X size={14} /></button>}
                            </div>
                            <div className="flex gap-2">
                              <button onClick={() => handleSaveProduct(p.id)} disabled={editSaving} className="flex items-center gap-1 px-3 py-1.5 rounded-md bg-foreground text-background text-xs font-medium hover:bg-foreground/90 disabled:opacity-50 cursor-pointer">
                                <Save size={12} /> {editSaving ? '保存中' : '保存'}
                              </button>
                              <button onClick={cancelEdit} className="flex items-center gap-1 px-3 py-1.5 rounded-md bg-card border border-border text-muted-foreground text-xs font-medium hover:bg-muted/50 cursor-pointer">
                                <X size={12} /> 取消
                              </button>
                            </div>
                          </div>
                        ) : (
                          <>
                            <div className="flex items-start justify-between">
                              <div className="flex-1 min-w-0">
                                <div className="font-medium text-foreground text-sm">{p.name}</div>
                                {p.description && <div className="text-xs text-muted-foreground mt-1">{p.description}</div>}
                              </div>
                              <div className="flex items-center gap-1 ml-2">
                                <button onClick={() => startEdit(p)} className="text-muted-foreground hover:text-foreground opacity-0 group-hover:opacity-100 transition-opacity p-1 cursor-pointer" title="编辑">
                                  <Pencil size={13} />
                                </button>
                                {deleteConfirmId === p.id ? (
                                  <div className="flex items-center gap-1 text-xs">
                                    <button onClick={() => handleDeleteProduct(p.id)} className="text-destructive font-medium hover:text-destructive cursor-pointer">确认删除</button>
                                    <span className="text-muted-foreground/60">|</span>
                                    <button onClick={() => setDeleteConfirmId(null)} className="text-muted-foreground hover:text-foreground cursor-pointer">取消</button>
                                  </div>
                                ) : (
                                  <button onClick={() => setDeleteConfirmId(p.id)} className="text-muted-foreground hover:text-destructive opacity-0 group-hover:opacity-100 transition-opacity p-1 cursor-pointer" title="删除">
                                    <Trash2 size={13} />
                                  </button>
                                )}
                              </div>
                            </div>
                            <div className="mt-3 pt-3 border-t border-border/50 flex items-center gap-2">
                              <button onClick={() => router.push(`/keywords/${p.id}`)} className="flex items-center gap-1.5 text-xs font-medium text-white bg-indigo-500 px-2.5 py-1.5 rounded-md hover:bg-indigo-600 transition-colors cursor-pointer">
                                <KeyRound size={12} />
                                蒸馏关键词 →
                              </button>
                              <button onClick={() => router.push(`/topics`)} className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground bg-muted px-2.5 py-1.5 rounded-md hover:bg-muted/70 hover:text-foreground transition-colors cursor-pointer">
                                生成文章
                              </button>
                            </div>
                          </>
                        )}
                      </div>
                    ))}
                    {!showProdForm && (
                      <button
                        onClick={() => setShowProdForm(true)}
                        className="w-full flex items-center justify-center gap-2 py-3 rounded-lg border-2 border-dashed border-border text-sm text-muted-foreground hover:border-indigo-400 hover:text-indigo-500 hover:bg-indigo-50/50 transition-all cursor-pointer group"
                      >
                        <Plus size={16} className="group-hover:scale-110 transition-transform" />
                        添加产品 / 服务
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </section>
        </div>
      </div>
  );
}
