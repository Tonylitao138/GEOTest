'use client';

import { useState, useEffect, useCallback } from 'react';
import { Plus, Pencil, Trash2, Star, X, Eye, EyeOff, Search, ChevronLeft, ChevronRight } from 'lucide-react';
import { apiFetch } from '@/lib/api';

const ROLES = [
  { value: 'OWNER', label: '主账号' },
  { value: 'OPERATOR', label: '操作员' },
] as const;

const PLAN_TYPES = [
  { value: 'FREE', label: '免费' },
  { value: 'REFERRAL', label: '推荐' },
  { value: 'SPECIAL', label: '特殊账户' },
  { value: 'BASIC', label: '基础版' },
  { value: 'PRO', label: '专业版' },
  { value: 'ULTIMATE', label: '旗舰版' },
] as const;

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

interface UserItem {
  id: string;
  email: string | null;
  phone: string | null;
  role: string;
  status: string;
  planType: string;
  createdAt: string;
  lastLoginAt: string | null;
  company: { id: string; name: string } | null;
  _count: { subAccounts: number };
  specialConfig?: SpecialConfig | null;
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

const PLAN_LABELS: Record<string, string> = {
  FREE: '免费', REFERRAL: '推荐', SPECIAL: '特殊',
  BASIC: '基础版', PRO: '专业版', ULTIMATE: '旗舰版',
};
const ROLE_LABELS: Record<string, string> = { SUPER_ADMIN: '超级管理员', OWNER: '主账号', OPERATOR: '操作员' };
const STATUS_LABELS: Record<string, string> = { ACTIVE: '正常', INVITED: '已邀请', DISABLED: '已禁用' };

export default function AccountPermissionsPage() {
  const [adminCreatedUsers, setAdminCreatedUsers] = useState<UserItem[]>([]);
  const [adminCreatedLoading, setAdminCreatedLoading] = useState(false);
  const [selfRegUsers, setSelfRegUsers] = useState<UserItem[]>([]);
  const [selfRegTotal, setSelfRegTotal] = useState(0);
  const [selfRegPage, setSelfRegPage] = useState(1);
  const [selfRegSearch, setSelfRegSearch] = useState('');
  const [selfRegPlanFilter, setSelfRegPlanFilter] = useState('');
  const [selfRegLoading, setSelfRegLoading] = useState(false);

  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState({
    email: '',
    password: '',
    role: 'OWNER' as (typeof ROLES)[number]['value'],
    planType: 'FREE' as (typeof PLAN_TYPES)[number]['value'],
    ...defaultQuota,
  });
  const [createShowPwd, setCreateShowPwd] = useState(false);
  const [createSaving, setCreateSaving] = useState(false);

  const [editUser, setEditUser] = useState<UserItem | null>(null);
  const [editForm, setEditForm] = useState<{ email: string; role: string; planType: string; status: string; password: string } & SpecialConfig>({
    email: '', role: 'OWNER', planType: 'FREE', status: 'ACTIVE', password: '', ...defaultQuota,
  });
  const [editShowPwd, setEditShowPwd] = useState(false);
  const [editSaving, setEditSaving] = useState(false);

  const fetchAdminCreated = useCallback(async () => {
    setAdminCreatedLoading(true);
    try {
      const res = await apiFetch<{ users: UserItem[]; total: number }>(`/admin/users?list=admin_created&size=100`);
      setAdminCreatedUsers(res.users);
    } finally {
      setAdminCreatedLoading(false);
    }
  }, []);

  const fetchSelfReg = useCallback(async () => {
    setSelfRegLoading(true);
    try {
      const params = new URLSearchParams({ list: 'self_registered', page: String(selfRegPage), size: '20' });
      if (selfRegSearch) params.set('search', selfRegSearch);
      if (selfRegPlanFilter) params.set('plan', selfRegPlanFilter);
      const res = await apiFetch<{ users: UserItem[]; total: number }>(`/admin/users?${params}`);
      setSelfRegUsers(res.users);
      setSelfRegTotal(res.total);
    } finally {
      setSelfRegLoading(false);
    }
  }, [selfRegPage, selfRegSearch, selfRegPlanFilter]);

  useEffect(() => { fetchAdminCreated(); }, [fetchAdminCreated]);
  useEffect(() => { fetchSelfReg(); }, [fetchSelfReg]);

  const handleCreate = async () => {
    if (!createForm.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(createForm.email)) {
      alert('请输入有效邮箱');
      return;
    }
    if (!createForm.password || createForm.password.length < 6) {
      alert('密码至少6位');
      return;
    }
    setCreateSaving(true);
    try {
      const body: Record<string, unknown> = {
        email: createForm.email.trim(),
        password: createForm.password,
        role: createForm.role,
        planType: createForm.planType,
      };
      if (createForm.planType === 'SPECIAL') {
        body.note = createForm.note || undefined;
        body.articlesPerMonth = createForm.articlesPerMonth;
        body.distillsPerMonth = createForm.distillsPerMonth;
        body.publishesPerMonth = createForm.publishesPerMonth;
        body.storageMB = createForm.storageMB;
        body.maxSubAccounts = createForm.maxSubAccounts;
        body.citationMonitor = createForm.citationMonitor;
        body.advancedCitation = createForm.advancedCitation;
      }
      await apiFetch('/admin/accounts', { method: 'POST', body });
      setCreateOpen(false);
      setCreateForm({ email: '', password: '', role: 'OWNER', planType: 'FREE', ...defaultQuota });
      fetchAdminCreated();
    } catch (err: unknown) {
      alert((err as Error)?.message || '创建失败');
    } finally {
      setCreateSaving(false);
    }
  };

  const openEdit = (u: UserItem) => {
    setEditUser(u);
    setEditForm({
      email: u.email ?? '',
      role: u.role,
      planType: u.planType,
      status: u.status,
      password: '',
      ...(u.specialConfig ?? defaultQuota),
    });
    setEditShowPwd(false);
  };

  const handleEditSave = async () => {
    if (!editUser) return;
    setEditSaving(true);
    try {
      const body: Record<string, unknown> = {};
      if (editUser.role === 'SUPER_ADMIN') {
        if (editForm.email) body.email = editForm.email.trim();
        if (editForm.password) body.password = editForm.password;
      } else {
        body.role = editForm.role;
        body.planType = editForm.planType;
        body.status = editForm.status;
        if (editForm.email) body.email = editForm.email.trim();
        if (editForm.password) body.password = editForm.password;
        if (editForm.planType === 'SPECIAL') {
          body.note = editForm.note ?? undefined;
          body.articlesPerMonth = editForm.articlesPerMonth;
          body.distillsPerMonth = editForm.distillsPerMonth;
          body.publishesPerMonth = editForm.publishesPerMonth;
          body.storageMB = editForm.storageMB;
          body.maxSubAccounts = editForm.maxSubAccounts;
          body.citationMonitor = editForm.citationMonitor;
          body.advancedCitation = editForm.advancedCitation;
        }
      }
      await apiFetch(`/admin/users/${editUser.id}/permissions`, { method: 'PATCH', body });
      setEditUser(null);
      fetchAdminCreated();
      fetchSelfReg();
    } catch (err: unknown) {
      alert((err as Error)?.message || '保存失败');
    } finally {
      setEditSaving(false);
    }
  };

  const handleDelete = async (u: UserItem) => {
    if (u.role === 'SUPER_ADMIN') return;
    const account = u.email || u.phone || u.id;
    if (!confirm(`确认删除账号「${account}」？此操作不可恢复。`)) return;
    try {
      await apiFetch(`/admin/users/${u.id}`, { method: 'DELETE' });
      fetchAdminCreated();
      fetchSelfReg();
    } catch (err: unknown) {
      alert((err as Error)?.message || '删除失败');
    }
  };

  const setEditNum = (key: keyof SpecialConfig, val: string) => {
    const n = parseInt(val, 10);
    setEditForm((f) => ({ ...f, [key]: isNaN(n) ? 0 : n }));
  };
  const setCreateNum = (key: keyof SpecialConfig, val: string) => {
    const n = parseInt(val, 10);
    setCreateForm((f) => ({ ...f, [key]: isNaN(n) ? 0 : n }));
  };

  const selfRegTotalPages = Math.ceil(selfRegTotal / 20) || 1;

  return (
    <div className="account-permissions-page space-y-6 max-w-[1200px]">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Star size={18} className="text-amber-400" />
          <h1 className="text-xl font-bold text-foreground">账户与权限管理</h1>
          <span className="text-xs text-muted-foreground ml-1">仅超级管理员可操作</span>
        </div>
        <button
          onClick={() => { setCreateOpen(true); setCreateForm({ email: '', password: '', role: 'OWNER', planType: 'FREE', ...defaultQuota }); }}
          className="flex items-center gap-1.5 px-3 py-2 bg-amber-600 hover:bg-amber-700 text-background rounded-lg text-sm font-medium transition-colors cursor-pointer"
        >
          <Plus size={14} />
          创建账户
        </button>
      </div>

      {/* 创建区 */}
      <section className="bg-card border border-border rounded-lg p-4">
        <h2 className="text-sm font-semibold text-foreground mb-3">创建区</h2>
        <p className="text-xs text-muted-foreground mb-3">在此创建系统内任意类型账户（主账号/操作员 × 各套餐）。</p>
        {!createOpen ? (
          <button
            onClick={() => setCreateOpen(true)}
            className="text-sm text-amber-500 hover:text-amber-400 cursor-pointer"
          >
            + 展开创建表单
          </button>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-muted-foreground mb-1">邮箱</label>
                <input
                  type="email"
                  value={createForm.email}
                  onChange={(e) => setCreateForm((f) => ({ ...f, email: e.target.value }))}
                  placeholder="user@example.com"
                  className="w-full px-3 py-2 bg-muted border border-border rounded-lg text-sm text-foreground"
                />
              </div>
              <div>
                <label className="block text-xs text-muted-foreground mb-1">登录密码</label>
                <div className="relative">
                  <input
                    type={createShowPwd ? 'text' : 'password'}
                    value={createForm.password}
                    onChange={(e) => setCreateForm((f) => ({ ...f, password: e.target.value }))}
                    placeholder="至少6位"
                    className="w-full px-3 py-2 pr-10 bg-muted border border-border rounded-lg text-sm text-foreground"
                  />
                  <button type="button" onClick={() => setCreateShowPwd(!createShowPwd)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground cursor-pointer">
                    {createShowPwd ? <EyeOff size={14} /> : <Eye size={14} />}
                  </button>
                </div>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-muted-foreground mb-1">角色</label>
                <select
                  value={createForm.role}
                  onChange={(e) => setCreateForm((f) => ({ ...f, role: e.target.value as (typeof ROLES)[number]['value'] }))}
                  className="w-full px-3 py-2 bg-muted border border-border rounded-lg text-sm text-foreground"
                >
                  {ROLES.map((r) => (
                    <option key={r.value} value={r.value} className="bg-card text-card-foreground">
                      {r.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-muted-foreground mb-1">套餐类型</label>
                <select
                  value={createForm.planType}
                  onChange={(e) => setCreateForm((f) => ({ ...f, planType: e.target.value as (typeof PLAN_TYPES)[number]['value'] }))}
                  className="w-full px-3 py-2 bg-muted border border-border rounded-lg text-sm text-foreground"
                >
                  {PLAN_TYPES.map((p) => (
                    <option key={p.value} value={p.value} className="bg-card text-card-foreground">
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            {createForm.planType === 'SPECIAL' && (
              <div className="border-t border-border pt-4 space-y-3">
                <p className="text-xs font-medium text-muted-foreground">特殊账户权益</p>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  {(['articlesPerMonth', 'distillsPerMonth', 'publishesPerMonth', 'storageMB', 'maxSubAccounts'] as const).map((key) => (
                    <div key={key}>
                      <label className="block text-xs text-muted-foreground mb-1">
                        {key === 'articlesPerMonth' ? '文章/月' : key === 'distillsPerMonth' ? '蒸馏/月' : key === 'publishesPerMonth' ? '发布/月' : key === 'storageMB' ? '存储MB' : '子账号数'}
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={createForm[key]}
                        onChange={(e) => setCreateNum(key, e.target.value)}
                        className="w-full px-3 py-2 bg-muted border border-border rounded-lg text-sm text-foreground"
                      />
                    </div>
                  ))}
                </div>
                <div className="flex gap-4">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input type="checkbox" checked={createForm.citationMonitor} onChange={(e) => setCreateForm((f) => ({ ...f, citationMonitor: e.target.checked }))} className="rounded" />
                    <span className="text-xs text-muted-foreground">引用监测</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input type="checkbox" checked={createForm.advancedCitation} onChange={(e) => setCreateForm((f) => ({ ...f, advancedCitation: e.target.checked }))} className="rounded" />
                    <span className="text-xs text-muted-foreground">高级引用</span>
                  </label>
                </div>
                <div>
                  <label className="block text-xs text-muted-foreground mb-1">备注</label>
                  <input type="text" value={createForm.note ?? ''} onChange={(e) => setCreateForm((f) => ({ ...f, note: e.target.value }))} placeholder="选填" className="w-full px-3 py-2 bg-muted border border-border rounded-lg text-sm text-foreground" />
                </div>
              </div>
            )}
            <div className="flex gap-2">
              <button onClick={handleCreate} disabled={createSaving || !createForm.email || !createForm.password} className="px-4 py-2 rounded-lg text-sm font-medium bg-amber-600 hover:bg-amber-700 text-background disabled:opacity-50 cursor-pointer">
                {createSaving ? '创建中…' : '创建'}
              </button>
              <button onClick={() => setCreateOpen(false)} className="px-4 py-2 rounded-lg text-sm text-muted-foreground hover:bg-muted cursor-pointer">收起</button>
            </div>
          </div>
        )}
      </section>

      {/* 超级管理员创建的账号区 */}
      <section className="bg-card border border-border rounded-lg overflow-hidden">
        <h2 className="text-sm font-semibold text-foreground px-4 py-3 border-b border-border">超级管理员创建的账号</h2>
        <p className="text-xs text-muted-foreground px-4 py-2">超级管理员账号与在创建区新建的账户，可在此查看状态并编辑。</p>
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-muted-foreground text-xs">
              <th className="text-left px-4 py-3 font-medium">账号</th>
              <th className="text-center px-4 py-3 font-medium">角色</th>
              <th className="text-center px-4 py-3 font-medium">套餐</th>
              <th className="text-center px-4 py-3 font-medium">类型</th>
              <th className="text-center px-4 py-3 font-medium">状态</th>
              <th className="text-left px-4 py-3 font-medium">创建时间</th>
              <th className="text-center px-4 py-3 font-medium">操作</th>
            </tr>
          </thead>
          <tbody>
            {adminCreatedUsers.map((u) => (
              <tr key={u.id} className="border-b border-border/50 hover:bg-muted/30">
                <td className="px-4 py-3 text-foreground">{u.phone || u.email || '—'}</td>
                <td className="px-4 py-3 text-center text-muted-foreground">{ROLE_LABELS[u.role] || u.role}</td>
                <td className="px-4 py-3 text-center text-muted-foreground">{PLAN_LABELS[u.planType] || u.planType}</td>
                <td className="px-4 py-3 text-center">
                  <span className={`text-xs px-2 py-0.5 rounded ${u.role === 'SUPER_ADMIN' ? 'bg-rose-900/50 text-rose-300' : u.planType === 'SPECIAL' ? 'bg-amber-900/50 text-amber-300' : 'bg-muted text-muted-foreground'}`}>
                    {u.role === 'SUPER_ADMIN' ? '超级管理员' : u.planType === 'SPECIAL' ? '特殊账户' : '后台创建'}
                  </span>
                </td>
                <td className="px-4 py-3 text-center">
                  <span className={`inline-block px-2 py-0.5 rounded text-xs ${u.status === 'ACTIVE' ? 'bg-green-900 text-green-300' : u.status === 'DISABLED' ? 'bg-red-900 text-red-300' : 'bg-muted text-muted-foreground'}`}>
                    {STATUS_LABELS[u.status] || u.status}
                  </span>
                </td>
                <td className="px-4 py-3 text-muted-foreground text-xs">{new Date(u.createdAt).toISOString().slice(0, 10)}</td>
                <td className="px-4 py-3">
                  <div className="flex items-center justify-center gap-1">
                    <button onClick={() => openEdit(u)} title="编辑" className="p-1.5 rounded-lg hover:bg-muted cursor-pointer"><Pencil size={13} className="text-foreground" /></button>
                    {u.role !== 'SUPER_ADMIN' && (
                      <button onClick={() => handleDelete(u)} title="删除" className="p-1.5 rounded-lg hover:bg-muted cursor-pointer text-destructive"><Trash2 size={13} /></button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
            {adminCreatedUsers.length === 0 && !adminCreatedLoading && (
              <tr><td colSpan={7} className="text-center py-12 text-muted-foreground">暂无此类账号</td></tr>
            )}
          </tbody>
        </table>
      </section>

      {/* 其他用户自己注册的账号区 */}
      <section className="bg-card border border-border rounded-lg overflow-hidden">
        <h2 className="text-sm font-semibold text-foreground px-4 py-3 border-b border-border">其他用户自己注册的账号</h2>
        <div className="p-4 flex items-center gap-3">
          <div className="relative flex-1 max-w-xs">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input value={selfRegSearch} onChange={(e) => { setSelfRegSearch(e.target.value); setSelfRegPage(1); }} placeholder="搜索邮箱或手机号" className="w-full pl-9 pr-3 py-2 bg-muted border border-border rounded-lg text-sm text-foreground" />
          </div>
          <select value={selfRegPlanFilter} onChange={(e) => { setSelfRegPlanFilter(e.target.value); setSelfRegPage(1); }} className="px-3 py-2 bg-muted border border-border rounded-lg text-sm text-foreground">
            <option value="" className="bg-card text-card-foreground">全部套餐</option>
            {PLAN_TYPES.filter((p) => p.value !== 'SPECIAL').map((p) => (
              <option key={p.value} value={p.value} className="bg-card text-card-foreground">
                {p.label}
              </option>
            ))}
          </select>
          <span className="text-xs text-muted-foreground">共 {selfRegTotal} 人</span>
        </div>
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-muted-foreground text-xs">
              <th className="text-left px-4 py-3 font-medium">账号</th>
              <th className="text-center px-4 py-3 font-medium">角色</th>
              <th className="text-center px-4 py-3 font-medium">套餐</th>
              <th className="text-center px-4 py-3 font-medium">状态</th>
              <th className="text-left px-4 py-3 font-medium">创建时间</th>
              <th className="text-center px-4 py-3 font-medium">操作</th>
            </tr>
          </thead>
          <tbody>
            {selfRegUsers.map((u) => (
              <tr key={u.id} className="border-b border-border/50 hover:bg-muted/30">
                <td className="px-4 py-3 text-foreground">{u.phone || u.email || '—'}</td>
                <td className="px-4 py-3 text-center text-muted-foreground">{ROLE_LABELS[u.role] || u.role}</td>
                <td className="px-4 py-3 text-center text-muted-foreground">{PLAN_LABELS[u.planType] || u.planType}</td>
                <td className="px-4 py-3 text-center">
                  <span className={`inline-block px-2 py-0.5 rounded text-xs ${u.status === 'ACTIVE' ? 'bg-green-900 text-green-300' : u.status === 'DISABLED' ? 'bg-red-900 text-red-300' : 'bg-muted text-muted-foreground'}`}>
                    {STATUS_LABELS[u.status] || u.status}
                  </span>
                </td>
                <td className="px-4 py-3 text-muted-foreground text-xs">{new Date(u.createdAt).toISOString().slice(0, 10)}</td>
                <td className="px-4 py-3">
                  <div className="flex items-center justify-center gap-1">
                    <button onClick={() => openEdit(u)} title="编辑权限" className="p-1.5 rounded-lg hover:bg-muted cursor-pointer"><Pencil size={13} className="text-foreground" /></button>
                    <button onClick={() => handleDelete(u)} title="删除" className="p-1.5 rounded-lg hover:bg-muted cursor-pointer text-destructive"><Trash2 size={13} /></button>
                  </div>
                </td>
              </tr>
            ))}
            {selfRegUsers.length === 0 && !selfRegLoading && (
              <tr><td colSpan={6} className="text-center py-12 text-muted-foreground">暂无自注册用户</td></tr>
            )}
          </tbody>
        </table>
        {selfRegTotalPages > 1 && (
          <div className="flex justify-center gap-2 py-3 border-t border-border">
            <button disabled={selfRegPage <= 1} onClick={() => setSelfRegPage((p) => p - 1)} className="p-2 rounded-lg bg-muted border border-border text-muted-foreground disabled:opacity-30 cursor-pointer"><ChevronLeft size={14} /></button>
            <span className="text-sm text-muted-foreground">{selfRegPage} / {selfRegTotalPages}</span>
            <button disabled={selfRegPage >= selfRegTotalPages} onClick={() => setSelfRegPage((p) => p + 1)} className="p-2 rounded-lg bg-muted border border-border text-muted-foreground disabled:opacity-30 cursor-pointer"><ChevronRight size={14} /></button>
          </div>
        )}
      </section>

      {/* 编辑权限弹窗 */}
      {editUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60">
          <div className="bg-card border border-border rounded-lg w-[520px] max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between px-6 py-4 border-b border-border">
              <h2 className="text-base font-semibold text-foreground">编辑权限 · {editUser.email || editUser.phone || editUser.id}</h2>
              <button onClick={() => setEditUser(null)} className="p-1 rounded-lg hover:bg-muted cursor-pointer"><X size={16} className="text-muted-foreground" /></button>
            </div>
            <div className="px-6 py-5 space-y-4">
              {editUser.role === 'SUPER_ADMIN' ? (
                <>
                  <p className="text-xs text-amber-500/90">超级管理员：所有功能无限使用，此处仅可修改登录账号与密码。</p>
                  <div>
                    <label className="block text-xs text-muted-foreground mb-1">登录邮箱</label>
                    <input type="email" value={editForm.email} onChange={(e) => setEditForm((f) => ({ ...f, email: e.target.value }))} className="w-full px-3 py-2 bg-muted border border-border rounded-lg text-sm text-foreground" placeholder="admin@example.com" />
                  </div>
                  <div>
                    <label className="block text-xs text-muted-foreground mb-1">修改密码（留空不修改）</label>
                    <div className="relative">
                      <input type={editShowPwd ? 'text' : 'password'} value={editForm.password} onChange={(e) => setEditForm((f) => ({ ...f, password: e.target.value }))} placeholder="至少6位" className="w-full px-3 py-2 pr-10 bg-muted border border-border rounded-lg text-sm text-foreground" />
                      <button type="button" onClick={() => setEditShowPwd(!editShowPwd)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground cursor-pointer">{editShowPwd ? <EyeOff size={14} /> : <Eye size={14} />}</button>
                    </div>
                  </div>
                </>
              ) : (
                <>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs text-muted-foreground mb-1">角色</label>
                  <select value={editForm.role} onChange={(e) => setEditForm((f) => ({ ...f, role: e.target.value }))} className="w-full px-3 py-2 bg-muted border border-border rounded-lg text-sm text-foreground">
                    {ROLES.map((r) => (
                    <option key={r.value} value={r.value} className="bg-card text-card-foreground">
                      {r.label}
                    </option>
                  ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-muted-foreground mb-1">套餐</label>
                  <select value={editForm.planType} onChange={(e) => setEditForm((f) => ({ ...f, planType: e.target.value }))} className="w-full px-3 py-2 bg-muted border border-border rounded-lg text-sm text-foreground">
                    {PLAN_TYPES.map((p) => (
                    <option key={p.value} value={p.value} className="bg-card text-card-foreground">
                      {p.label}
                    </option>
                  ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-muted-foreground mb-1">状态</label>
                  <select value={editForm.status} onChange={(e) => setEditForm((f) => ({ ...f, status: e.target.value }))} className="w-full px-3 py-2 bg-muted border border-border rounded-lg text-sm text-foreground">
                    <option value="ACTIVE" className="bg-card text-card-foreground">正常</option>
                    <option value="DISABLED" className="bg-card text-card-foreground">禁用</option>
                    <option value="INVITED" className="bg-card text-card-foreground">已邀请</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs text-muted-foreground mb-1">邮箱（选填）</label>
                <input type="email" value={editForm.email} onChange={(e) => setEditForm((f) => ({ ...f, email: e.target.value }))} className="w-full px-3 py-2 bg-muted border border-border rounded-lg text-sm text-foreground" placeholder="留空不修改" />
              </div>
              <div>
                <label className="block text-xs text-muted-foreground mb-1">修改密码（留空不修改）</label>
                <div className="relative">
                  <input type={editShowPwd ? 'text' : 'password'} value={editForm.password} onChange={(e) => setEditForm((f) => ({ ...f, password: e.target.value }))} placeholder="至少6位" className="w-full px-3 py-2 pr-10 bg-muted border border-border rounded-lg text-sm text-foreground" />
                  <button type="button" onClick={() => setEditShowPwd(!editShowPwd)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground cursor-pointer">{editShowPwd ? <EyeOff size={14} /> : <Eye size={14} />}</button>
                </div>
              </div>
              {editForm.planType === 'SPECIAL' && (
                <div className="border-t border-border pt-4 space-y-3">
                  <p className="text-xs font-medium text-muted-foreground">特殊账户权益</p>
                  <div className="grid grid-cols-2 gap-3">
                    {(['articlesPerMonth', 'distillsPerMonth', 'publishesPerMonth', 'storageMB', 'maxSubAccounts'] as const).map((key) => (
                      <div key={key}>
                        <label className="block text-xs text-muted-foreground mb-1">{key === 'articlesPerMonth' ? '文章/月' : key === 'distillsPerMonth' ? '蒸馏/月' : key === 'publishesPerMonth' ? '发布/月' : key === 'storageMB' ? '存储MB' : '子账号数'}</label>
                        <input type="number" min={0} value={editForm[key]} onChange={(e) => setEditNum(key, e.target.value)} className="w-full px-3 py-2 bg-muted border border-border rounded-lg text-sm text-foreground" />
                      </div>
                    ))}
                  </div>
                  <div className="flex gap-4">
                    <label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={editForm.citationMonitor} onChange={(e) => setEditForm((f) => ({ ...f, citationMonitor: e.target.checked }))} className="rounded" /><span className="text-xs text-muted-foreground">引用监测</span></label>
                    <label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={editForm.advancedCitation} onChange={(e) => setEditForm((f) => ({ ...f, advancedCitation: e.target.checked }))} className="rounded" /><span className="text-xs text-muted-foreground">高级引用</span></label>
                  </div>
                  <div>
                    <label className="block text-xs text-muted-foreground mb-1">备注</label>
                    <input type="text" value={editForm.note ?? ''} onChange={(e) => setEditForm((f) => ({ ...f, note: e.target.value }))} className="w-full px-3 py-2 bg-muted border border-border rounded-lg text-sm text-foreground" />
                  </div>
                </div>
              )}
                </>
              )}
            </div>
            <div className="px-6 py-4 border-t border-border flex justify-end gap-3">
              <button onClick={() => setEditUser(null)} className="px-4 py-2 rounded-lg text-sm text-muted-foreground hover:bg-muted cursor-pointer">取消</button>
              <button onClick={handleEditSave} disabled={editSaving} className="px-4 py-2 rounded-lg text-sm font-medium bg-amber-600 hover:bg-amber-700 text-background disabled:opacity-50 cursor-pointer">{editSaving ? '保存中…' : '保存'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
