'use client';

import { useState, useEffect, useCallback } from 'react';
import { Plus, Pencil, Trash2, Ban, CheckCircle, Star, X, Eye, EyeOff } from 'lucide-react';
import { apiFetch } from '@/lib/api';

interface SpecialConfig {
  articlesPerMonth: number;
  distillsPerMonth: number;
  publishesPerMonth: number;
  storageMB: number;
  maxSubAccounts: number;
  citationMonitor: boolean;
  advancedCitation: boolean;
  note: string | null;
}

interface SpecialAccount {
  id: string;
  email: string;
  status: string;
  createdAt: string;
  lastLoginAt: string | null;
  specialConfig: SpecialConfig | null;
}

const defaultQuota: SpecialConfig = {
  articlesPerMonth: 0,
  distillsPerMonth: 0,
  publishesPerMonth: 0,
  storageMB: 0,
  maxSubAccounts: 0,
  citationMonitor: false,
  advancedCitation: false,
  note: '',
};

type ModalMode = 'create' | 'edit';

interface FormState extends SpecialConfig {
  email: string;
  password: string;
}

export default function SpecialAccountsPage() {
  const [accounts, setAccounts] = useState<SpecialAccount[]>([]);
  const [loading, setLoading] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<ModalMode>('create');
  const [editId, setEditId] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<FormState>({ email: '', password: '', ...defaultQuota });

  const fetchAccounts = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiFetch<SpecialAccount[]>('/admin/special-accounts');
      setAccounts(data);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchAccounts(); }, [fetchAccounts]);

  const openCreate = () => {
    setModalMode('create');
    setEditId(null);
    setForm({ email: '', password: '', ...defaultQuota });
    setShowPassword(false);
    setModalOpen(true);
  };

  const openEdit = (account: SpecialAccount) => {
    setModalMode('edit');
    setEditId(account.id);
    setForm({
      email: account.email,
      password: '',
      ...(account.specialConfig ?? defaultQuota),
      note: account.specialConfig?.note ?? '',
    });
    setShowPassword(false);
    setModalOpen(true);
  };

  const handleSave = async () => {
    if (modalMode === 'create') {
      if (!form.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) {
        alert('请输入有效的邮箱地址');
        return;
      }
      if (!form.password || form.password.length < 6) {
        alert('密码至少6位');
        return;
      }
    }
    setSaving(true);
    try {
      if (modalMode === 'create') {
        await apiFetch('/admin/special-accounts', {
          method: 'POST',
          body: {
            email: form.email.trim(),
            password: form.password,
            note: form.note || undefined,
            articlesPerMonth: Number(form.articlesPerMonth) || 0,
            distillsPerMonth: Number(form.distillsPerMonth) || 0,
            publishesPerMonth: Number(form.publishesPerMonth) || 0,
            storageMB: Number(form.storageMB) || 0,
            maxSubAccounts: Number(form.maxSubAccounts) || 0,
            citationMonitor: form.citationMonitor,
            advancedCitation: form.advancedCitation,
          },
        });
      } else {
        const body: Record<string, unknown> = {
          note: form.note || undefined,
          articlesPerMonth: Number(form.articlesPerMonth) || 0,
          distillsPerMonth: Number(form.distillsPerMonth) || 0,
          publishesPerMonth: Number(form.publishesPerMonth) || 0,
          storageMB: Number(form.storageMB) || 0,
          maxSubAccounts: Number(form.maxSubAccounts) || 0,
          citationMonitor: form.citationMonitor,
          advancedCitation: form.advancedCitation,
        };
        if (form.password) body.password = form.password;
        await apiFetch(`/admin/special-accounts/${editId}`, { method: 'PATCH', body });
      }
      setModalOpen(false);
      fetchAccounts();
    } catch (err: any) {
      alert(err.message || '操作失败');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (id: string, current: string) => {
    const newStatus = current === 'ACTIVE' ? 'DISABLED' : 'ACTIVE';
    if (!confirm(`确认${newStatus === 'ACTIVE' ? '启用' : '暂停'}此账户？`)) return;
    await apiFetch(`/admin/special-accounts/${id}/status`, { method: 'PATCH', body: { status: newStatus } });
    fetchAccounts();
  };

  const handleDelete = async (id: string, email: string) => {
    if (!confirm(`确认删除账户 ${email}？此操作不可恢复。`)) return;
    await apiFetch(`/admin/special-accounts/${id}`, { method: 'DELETE' });
    fetchAccounts();
  };

  const setNum = (key: keyof FormState, val: string) => {
    const n = parseInt(val, 10);
    setForm((f) => ({ ...f, [key]: isNaN(n) ? 0 : n }));
  };

  return (
    <div className="space-y-4 max-w-[1100px]">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Star size={18} className="text-amber-400" />
          <h1 className="text-xl font-bold text-foreground">特殊账户管理</h1>
          <span className="text-xs text-muted-foreground ml-1">仅超级管理员可见</span>
        </div>
        <button
          onClick={openCreate}
          className="flex items-center gap-1.5 px-3 py-2 bg-amber-600 hover:bg-amber-700 text-background rounded-lg text-sm font-medium transition-colors cursor-pointer"
        >
          <Plus size={14} />
          新建特殊账户
        </button>
      </div>

      <div className="bg-card border border-border rounded-lg overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-muted-foreground text-xs">
              <th className="text-left px-4 py-3 font-medium">邮箱</th>
              <th className="text-center px-4 py-3 font-medium">文章/月</th>
              <th className="text-center px-4 py-3 font-medium">蒸馏/月</th>
              <th className="text-center px-4 py-3 font-medium">发布/月</th>
              <th className="text-center px-4 py-3 font-medium">引用监测</th>
              <th className="text-center px-4 py-3 font-medium">状态</th>
              <th className="text-left px-4 py-3 font-medium">备注</th>
              <th className="text-left px-4 py-3 font-medium">创建时间</th>
              <th className="text-center px-4 py-3 font-medium">操作</th>
            </tr>
          </thead>
          <tbody>
            {accounts.map((a) => (
              <tr key={a.id} className="border-b border-border/50 hover:bg-muted/30 transition-colors">
                <td className="px-4 py-3 text-foreground">{a.email}</td>
                <td className="px-4 py-3 text-center text-muted-foreground/60">{a.specialConfig?.articlesPerMonth ?? 0}</td>
                <td className="px-4 py-3 text-center text-muted-foreground/60">{a.specialConfig?.distillsPerMonth ?? 0}</td>
                <td className="px-4 py-3 text-center text-muted-foreground/60">{a.specialConfig?.publishesPerMonth ?? 0}</td>
                <td className="px-4 py-3 text-center">
                  {a.specialConfig?.citationMonitor
                    ? <span className="text-xs px-2 py-0.5 rounded bg-emerald-900 text-emerald-300">是</span>
                    : <span className="text-xs px-2 py-0.5 rounded bg-muted text-muted-foreground">否</span>}
                </td>
                <td className="px-4 py-3 text-center">
                  <span className={`inline-block px-2 py-0.5 rounded text-xs font-medium ${
                    a.status === 'ACTIVE' ? 'bg-green-900 text-green-300' : 'bg-red-900 text-red-300'
                  }`}>
                    {a.status === 'ACTIVE' ? '正常' : '已暂停'}
                  </span>
                </td>
                <td className="px-4 py-3 text-muted-foreground text-xs max-w-[120px] truncate">{a.specialConfig?.note || '—'}</td>
                <td className="px-4 py-3 text-muted-foreground text-xs">{new Date(a.createdAt).toLocaleDateString('zh-CN')}</td>
                <td className="px-4 py-3">
                  <div className="flex items-center justify-center gap-1">
                    <button
                      onClick={() => openEdit(a)}
                      title="编辑权益"
                      className="p-1.5 rounded-lg hover:bg-gray-700 transition-colors cursor-pointer"
                    >
                      <Pencil size={13} className="text-foreground" />
                    </button>
                    <button
                      onClick={() => handleToggleStatus(a.id, a.status)}
                      title={a.status === 'ACTIVE' ? '暂停' : '启用'}
                      className="p-1.5 rounded-lg hover:bg-gray-700 transition-colors cursor-pointer"
                    >
                      {a.status === 'ACTIVE'
                        ? <Ban size={13} className="text-amber-400" />
                        : <CheckCircle size={13} className="text-emerald-500" />}
                    </button>
                    <button
                      onClick={() => handleDelete(a.id, a.email)}
                      title="删除账户"
                      className="p-1.5 rounded-lg hover:bg-gray-700 transition-colors cursor-pointer"
                    >
                      <Trash2 size={13} className="text-destructive" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {accounts.length === 0 && !loading && (
              <tr><td colSpan={9} className="text-center py-12 text-muted-foreground">暂无特殊账户</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60">
          <div className="bg-card border border-border rounded-lg w-[520px] max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between px-6 py-4 border-b border-border">
              <h2 className="text-base font-semibold text-foreground">
                {modalMode === 'create' ? '新建特殊账户' : '编辑特殊账户'}
              </h2>
              <button onClick={() => setModalOpen(false)} className="p-1 rounded-lg hover:bg-muted cursor-pointer">
                <X size={16} className="text-muted-foreground" />
              </button>
            </div>

            <div className="px-6 py-5 space-y-5">
              <div className="space-y-3">
                <div>
                  <label className="block text-xs text-muted-foreground mb-1">邮箱账号</label>
                  <input
                    type="email"
                    value={form.email}
                    onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                    disabled={modalMode === 'edit'}
                    placeholder="user@example.com"
                    className="w-full px-3 py-2 bg-muted border border-border rounded-lg text-sm text-foreground placeholder-gray-600 focus:outline-none focus:border-amber-500 disabled:opacity-50"
                  />
                </div>
                <div>
                  <label className="block text-xs text-muted-foreground mb-1">
                    {modalMode === 'create' ? '登录密码' : '修改密码（留空不修改）'}
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={form.password}
                      onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
                      placeholder={modalMode === 'create' ? '至少6位' : '留空则不修改'}
                      className="w-full px-3 py-2 pr-10 bg-muted border border-border rounded-lg text-sm text-foreground placeholder-gray-600 focus:outline-none focus:border-amber-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-muted-foreground/60 cursor-pointer"
                    >
                      {showPassword ? <EyeOff size={14} /> : <Eye size={14} />}
                    </button>
                  </div>
                </div>
              </div>

              <div>
                <p className="text-xs font-medium text-muted-foreground mb-3">权益配置</p>
                <div className="grid grid-cols-2 gap-3">
                  {([
                    { key: 'articlesPerMonth', label: '文章生成/月' },
                    { key: 'distillsPerMonth', label: '关键词蒸馏/月' },
                    { key: 'publishesPerMonth', label: '发布次数/月' },
                    { key: 'storageMB', label: '存储空间 (MB)' },
                    { key: 'maxSubAccounts', label: '最大子账户数' },
                  ] as const).map(({ key, label }) => (
                    <div key={key}>
                      <label className="block text-xs text-muted-foreground mb-1">{label}</label>
                      <input
                        type="number"
                        min={0}
                        value={form[key]}
                        onChange={(e) => setNum(key, e.target.value)}
                        className="w-full px-3 py-2 bg-muted border border-border rounded-lg text-sm text-foreground focus:outline-none focus:border-amber-500"
                      />
                    </div>
                  ))}
                </div>

                <div className="flex gap-4 mt-3">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.citationMonitor}
                      onChange={(e) => setForm((f) => ({ ...f, citationMonitor: e.target.checked }))}
                      className="rounded"
                    />
                    <span className="text-xs text-muted-foreground/60">引用监测</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.advancedCitation}
                      onChange={(e) => setForm((f) => ({ ...f, advancedCitation: e.target.checked }))}
                      className="rounded"
                    />
                    <span className="text-xs text-muted-foreground/60">高级引用分析</span>
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-xs text-muted-foreground mb-1">备注（选填）</label>
                <input
                  type="text"
                  value={form.note ?? ''}
                  onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))}
                  placeholder="如：合作伙伴、内测用户等"
                  className="w-full px-3 py-2 bg-muted border border-border rounded-lg text-sm text-foreground placeholder-gray-600 focus:outline-none focus:border-amber-500"
                />
              </div>
            </div>

            <div className="px-6 py-4 border-t border-border flex justify-end gap-3">
              <button
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 rounded-lg text-sm text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
              >
                取消
              </button>
              <button
                onClick={handleSave}
                disabled={saving || (modalMode === 'create' && (!form.email || !form.password))}
                className="px-4 py-2 rounded-lg text-sm font-medium bg-amber-600 hover:bg-amber-700 text-background transition-colors disabled:opacity-50 cursor-pointer"
              >
                {saving ? '保存中…' : '保存'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
