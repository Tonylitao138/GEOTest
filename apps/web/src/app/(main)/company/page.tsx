'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { apiFetch } from '@/lib/api';
import { getUser, refreshTokens } from '@/lib/auth';
import { Building2, Package, Plus, Trash2, KeyRound, CheckCircle, Info, AlertTriangle, Pencil, X, Save } from 'lucide-react';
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

export default function CompanyPage() {
  const router = useRouter();
  const [company, setCompany] = useState<Company | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState<{ msg: string; type: FeedbackType } | null>(null);
  const [savedSnapshot, setSavedSnapshot] = useState('');

  const [form, setForm] = useState({ name: '', industry: '', description: '', website: '' });
  const [prodForm, setProdForm] = useState({ name: '', description: '' });
  const [showProdForm, setShowProdForm] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState({ name: '', description: '' });
  const [editSaving, setEditSaving] = useState(false);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);

  useEffect(() => {
    if (!getUser()) { router.replace('/login'); return; }
    loadData();
  }, [router]);

  function setFB(msg: string, type: FeedbackType) {
    setFeedback({ msg, type });
    setError('');
  }

  async function loadData() {
    try {
      const data = await apiFetch<any>('/company');
      if (data) {
        setCompany(data);
        const f = { name: data.name, industry: data.industry, description: data.description || '', website: data.website || '' };
        setForm(f);
        setSavedSnapshot(toSnapshot(f));
        setProducts(data.products || []);
      }
    } catch {} finally {
      setLoading(false);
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
      const data = await apiFetch<Product>(`/company/products/${id}`, { method: 'PATCH', body: editForm });
      setProducts((prev) => prev.map((p) => p.id === id ? data : p));
      setEditingId(null);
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
                <p className="text-xs text-muted-foreground mt-1 ml-7">产品名称会出现在文章标题、正文和结尾中；描述用于让 AI 理解产品卖点</p>
              </div>
              {company && !showProdForm && (
                <div className="flex items-center gap-3">
                  {products.length > 1 && (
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
                  <button onClick={() => setShowProdForm(true)} className="flex items-center gap-1 text-sm text-foreground hover:text-foreground font-medium cursor-pointer">
                    <Plus size={16} /> 添加
                  </button>
                </div>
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
                      <input value={prodForm.name} onChange={(e) => setProdForm({ ...prodForm, name: e.target.value })} placeholder="产品/服务名称 *" required className="w-full px-3 py-2 pr-8 rounded-md border border-border text-sm focus:outline-none focus:ring-1 focus:ring-foreground/50" />
                      {prodForm.name && <button type="button" onClick={() => setProdForm({ ...prodForm, name: '' })} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-muted-foreground"><X size={14} /></button>}
                    </div>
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
                  <div className="flex-1 flex items-center justify-center text-sm text-muted-foreground flex-col gap-2">
                    <Package size={32} className="text-gray-200" />
                    暂无产品，请添加您的核心产品或服务
                  </div>
                ) : (
                  <div className="space-y-3 overflow-y-auto pr-1 flex-1">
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
                  </div>
                )}
              </div>
            )}
          </section>
        </div>
      </div>
  );
}
