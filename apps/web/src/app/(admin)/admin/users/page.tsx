'use client';

import { useState, useEffect, useCallback } from 'react';
import { Search, ChevronLeft, ChevronRight, Ban, CheckCircle, Crown, Trash2, X } from 'lucide-react';
import { apiFetch } from '@/lib/api';

interface UserItem {
  id: string; email: string | null; phone: string | null; role: string; status: string; planType: string;
  createdAt: string; lastLoginAt: string | null;
  company: { id: string; name: string } | null;
  _count: { subAccounts: number };
}

type PlanType = 'FREE' | 'REFERRAL' | 'YEARLY_STARTER' | 'YEARLY_PRO' | 'YEARLY_ULTIMATE' | 'SPECIAL';

const PLAN_LABELS: Record<string, string> = {
  FREE: '免费', REFERRAL: '推荐', YEARLY_STARTER: '初级', YEARLY_PRO: '中级', YEARLY_ULTIMATE: '高级', SPECIAL: '特殊',
};

const PLAN_BADGE: Record<string, string> = {
  FREE: 'bg-gray-700 text-muted-foreground/60', REFERRAL: 'bg-foreground text-background',
  YEARLY_STARTER: 'bg-amber-900 text-amber-300', YEARLY_PRO: 'bg-emerald-900 text-emerald-300',
  YEARLY_ULTIMATE: 'bg-rose-900 text-rose-300', SPECIAL: 'bg-foreground text-background',
};

const STATUS_LABELS: Record<string, string> = {
  ACTIVE: '已激活', INVITED: '已邀请', DISABLED: '已禁用',
};

const STATUS_BADGE: Record<string, string> = {
  ACTIVE: 'bg-green-900 text-green-300', INVITED: 'bg-foreground text-background', DISABLED: 'bg-red-900 text-red-300',
};

const PLAN_RIGHTS = [
  {
    type: 'FREE',
    name: '免费',
    details: ['关键词蒸馏 1 次', '文章生成 0 篇', '发布 0 次', '存储 0 MB', '子账号 0 个', '引用监测：否'],
  },
  {
    type: 'REFERRAL',
    name: '推荐',
    details: ['一次性额度（非月度）', '关键词蒸馏 3 次', '文章生成 3 篇', '发布 3 次', '存储 10 MB', '子账号 0 个'],
  },
  {
    type: 'YEARLY_STARTER',
    name: '初级',
    details: ['每月关键词蒸馏 50 次', '每月文章生成 100 篇', '每月发布 100 次', '存储 500 MB', '子账号 3 个', '引用监测：是'],
  },
  {
    type: 'YEARLY_PRO',
    name: '中级',
    details: ['每月关键词蒸馏 150 次', '每月文章生成 300 篇', '每月发布 300 次', '存储 2 GB', '子账号 5 个', '引用监测/高级分析：是'],
  },
  {
    type: 'YEARLY_ULTIMATE',
    name: '高级',
    details: ['每月关键词蒸馏 300 次', '每月文章生成 500 篇', '每月发布 500 次', '存储 5 GB', '子账号 10 个', '引用监测/高级分析：是'],
  },
  {
    type: 'SPECIAL',
    name: '特殊',
    details: ['额度按账户单独配置', '支持单独设置文章/蒸馏/发布', '支持单独设置存储与子账号上限', '支持单独设置引用监测与高级分析'],
  },
];

export default function AdminUsersPage() {
  const [users, setUsers] = useState<UserItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [planFilter, setPlanFilter] = useState('');
  const [loading, setLoading] = useState(false);
  const [planModalUser, setPlanModalUser] = useState<UserItem | null>(null);
  const [selectedPlan, setSelectedPlan] = useState<PlanType>('FREE');
  const [savingPlan, setSavingPlan] = useState(false);

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), size: '20' });
      if (search) params.set('search', search);
      if (planFilter) params.set('plan', planFilter);
      const res = await apiFetch<{ users: UserItem[]; total: number }>(`/admin/users?${params}`);
      setUsers(res.users);
      setTotal(res.total);
    } finally {
      setLoading(false);
    }
  }, [page, search, planFilter]);

  useEffect(() => { fetchUsers(); }, [fetchUsers]);

  const handleToggleStatus = async (id: string, current: string) => {
    const newStatus = current === 'ACTIVE' ? 'DISABLED' : 'ACTIVE';
    if (!confirm(`确认${newStatus === 'ACTIVE' ? '启用' : '禁用'}此用户？`)) return;
    await apiFetch(`/admin/users/${id}/status`, { method: 'PATCH', body: { status: newStatus } });
    fetchUsers();
  };

  const openPlanModal = (user: UserItem) => {
    setPlanModalUser(user);
    setSelectedPlan((user.planType as PlanType) || 'FREE');
  };

  const handleChangePlan = async () => {
    if (!planModalUser) return;
    setSavingPlan(true);
    try {
      await apiFetch(`/admin/users/${planModalUser.id}/plan`, { method: 'PATCH', body: { planType: selectedPlan } });
      setPlanModalUser(null);
      fetchUsers();
    } catch (err: any) {
      alert(err.message);
    } finally {
      setSavingPlan(false);
    }
  };

  const handleDelete = async (id: string, account: string) => {
    if (!confirm(`确认删除用户 ${account}？此操作不可恢复！`)) return;
    try {
      await apiFetch(`/admin/users/${id}`, { method: 'DELETE' });
      fetchUsers();
    } catch (err: any) {
      alert(err.message || '删除失败');
    }
  };

  const totalPages = Math.ceil(total / 20);

  return (
    <div className="space-y-4 max-w-[1200px]">
      <h1 className="text-xl font-bold text-foreground">用户管理</h1>

      <div className="rounded-lg border border-border bg-card p-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-foreground">账户类型权益说明</h2>
          <span className="text-xs text-muted-foreground">用于快速核对用户套餐包含内容</span>
        </div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {PLAN_RIGHTS.map((plan) => (
            <div key={plan.type} className="rounded-lg border border-border bg-muted/30 p-3">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-sm font-medium text-foreground">{plan.name}</span>
                <span className="rounded bg-card px-2 py-0.5 text-[10px] text-muted-foreground">{plan.type}</span>
              </div>
              <div className="space-y-1">
                {plan.details.map((item) => (
                  <p key={item} className="text-xs text-muted-foreground">{item}</p>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="flex items-center gap-3">
        <div className="relative flex-1 max-w-xs">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            placeholder="搜索邮箱或手机号…"
            className="w-full pl-9 pr-3 py-2 bg-card border border-border rounded-lg text-sm text-foreground placeholder-gray-600 focus:outline-none focus:border-amber-500"
          />
        </div>
        <select
          value={planFilter}
          onChange={(e) => { setPlanFilter(e.target.value); setPage(1); }}
          className="px-3 py-2 bg-card border border-border rounded-lg text-sm text-foreground focus:outline-none"
        >
          <option value="">全部套餐</option>
          {Object.entries(PLAN_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <span className="text-xs text-muted-foreground">共 {total} 位用户</span>
      </div>

      <div className="bg-card border border-border rounded-lg overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-muted-foreground text-xs">
              <th className="text-left px-4 py-3 font-medium">账号</th>
              <th className="text-left px-4 py-3 font-medium">企业</th>
              <th className="text-center px-4 py-3 font-medium">套餐</th>
              <th className="text-center px-4 py-3 font-medium">状态</th>
              <th className="text-center px-4 py-3 font-medium">子账号</th>
              <th className="text-left px-4 py-3 font-medium">注册时间</th>
              <th className="text-center px-4 py-3 font-medium">操作</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id} className="border-b border-border/50 hover:bg-muted/30 transition-colors">
                <td className="px-4 py-3 text-foreground">{u.phone || u.email || '—'}</td>
                <td className="px-4 py-3 text-muted-foreground text-xs">{u.company?.name || '—'}</td>
                <td className="px-4 py-3 text-center">
                  <span className={`inline-block px-2 py-0.5 rounded text-xs font-medium ${PLAN_BADGE[u.planType] || 'bg-gray-700 text-muted-foreground/60'}`}>
                    {PLAN_LABELS[u.planType] || u.planType}
                  </span>
                </td>
                <td className="px-4 py-3 text-center">
                  <span className={`inline-block px-2 py-0.5 rounded text-xs font-medium ${STATUS_BADGE[u.status] || ''}`}>
                    {STATUS_LABELS[u.status] || u.status}
                  </span>
                </td>
                <td className="px-4 py-3 text-center text-muted-foreground">{u._count.subAccounts}</td>
                <td className="px-4 py-3 text-muted-foreground text-xs">{new Date(u.createdAt).toLocaleDateString('zh-CN')}</td>
                <td className="px-4 py-3 text-center">
                  <div className="flex items-center justify-center gap-1">
                    <button
                      onClick={() => handleToggleStatus(u.id, u.status)}
                      title={u.status === 'ACTIVE' ? '禁用' : '启用'}
                      className="p-1.5 rounded-lg hover:bg-gray-700 transition-colors cursor-pointer"
                    >
                      {u.status === 'ACTIVE' ? <Ban size={14} className="text-destructive" /> : <CheckCircle size={14} className="text-emerald-500" />}
                    </button>
                    <button
                      onClick={() => openPlanModal(u)}
                      title="变更套餐"
                      className="p-1.5 rounded-lg hover:bg-gray-700 transition-colors cursor-pointer"
                    >
                      <Crown size={14} className="text-amber-400" />
                    </button>
                    <button
                      onClick={() => handleDelete(u.id, u.phone || u.email || u.id)}
                      title="删除用户"
                      className="p-1.5 rounded-lg hover:bg-gray-700 transition-colors cursor-pointer"
                    >
                      <Trash2 size={14} className="text-destructive" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {users.length === 0 && !loading && (
              <tr><td colSpan={7} className="text-center py-12 text-muted-foreground">暂无用户</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {planModalUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60">
          <div className="w-[420px] rounded-lg border border-border bg-card">
            <div className="flex items-center justify-between border-b border-border px-5 py-4">
              <div>
                <h2 className="text-base font-semibold text-foreground">变更套餐</h2>
                <p className="mt-1 text-xs text-muted-foreground">{planModalUser.email}</p>
              </div>
              <button
                onClick={() => setPlanModalUser(null)}
                className="rounded-lg p-1 text-muted-foreground hover:bg-muted"
              >
                <X size={16} />
              </button>
            </div>
            <div className="space-y-4 px-5 py-4">
              <div>
                <label className="mb-1 block text-xs text-muted-foreground">选择套餐</label>
                <select
                  value={selectedPlan}
                  onChange={(e) => setSelectedPlan(e.target.value as PlanType)}
                  className="w-full rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground focus:outline-none focus:border-amber-500"
                >
                  <option value="FREE" className="bg-card text-foreground">免费</option>
                  <option value="REFERRAL" className="bg-card text-foreground">推荐</option>
                  <option value="YEARLY_STARTER" className="bg-card text-foreground">初级</option>
                  <option value="YEARLY_PRO" className="bg-card text-foreground">中级</option>
                  <option value="YEARLY_ULTIMATE" className="bg-card text-foreground">高级</option>
                  <option value="SPECIAL" className="bg-card text-foreground">特殊</option>
                </select>
              </div>
              <p className="text-xs text-muted-foreground">确认后将立即更新该用户套餐。</p>
            </div>
            <div className="flex justify-end gap-2 border-t border-border px-5 py-4">
              <button
                onClick={() => setPlanModalUser(null)}
                className="rounded-lg px-3 py-2 text-sm text-muted-foreground hover:bg-muted"
              >
                取消
              </button>
              <button
                onClick={handleChangePlan}
                disabled={savingPlan}
                className="rounded-lg bg-amber-600 px-3 py-2 text-sm font-medium text-background hover:bg-amber-700 disabled:opacity-60"
              >
                {savingPlan ? '保存中…' : '确认变更'}
              </button>
            </div>
          </div>
        </div>
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-2">
          <button disabled={page <= 1} onClick={() => setPage(page - 1)} className="p-2 rounded-lg bg-card border border-border text-muted-foreground disabled:opacity-30 cursor-pointer"><ChevronLeft size={14} /></button>
          <span className="text-sm text-muted-foreground">{page} / {totalPages}</span>
          <button disabled={page >= totalPages} onClick={() => setPage(page + 1)} className="p-2 rounded-lg bg-card border border-border text-muted-foreground disabled:opacity-30 cursor-pointer"><ChevronRight size={14} /></button>
        </div>
      )}
    </div>
  );
}
