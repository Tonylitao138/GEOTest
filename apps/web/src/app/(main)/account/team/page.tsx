'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import {
  Crown,
  Users,
  Plus,
  Shield,
  Eye,
  Loader2,
  AlertCircle,
  ChevronLeft,
} from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { getUser } from '@/lib/auth';

interface SubAccount {
  id: string;
  email?: string | null;
  phone?: string | null;
  role: string;
  status: string;
  lastLoginAt: string | null;
  createdAt: string;
}

const ROLE_LABELS: Record<string, { text: string; icon: React.ElementType; color: string }> = {
  OWNER: { text: '主账号', icon: Crown, color: 'text-amber-600 bg-muted' },
  OPERATOR: { text: '操作员', icon: Shield, color: 'text-foreground bg-muted' },
  VIEWER: { text: '查看者', icon: Eye, color: 'text-muted-foreground bg-muted' },
};

const STATUS_LABELS: Record<string, { text: string; color: string }> = {
  ACTIVE: { text: '正常', color: 'text-emerald-600 bg-emerald-500/10' },
  INVITED: { text: '待激活', color: 'text-yellow-600 bg-yellow-50' },
  DISABLED: { text: '已禁用', color: 'text-destructive bg-destructive/10' },
};

export default function TeamPage() {
  const [accounts, setAccounts] = useState<SubAccount[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [addEmail, setAddEmail] = useState('');
  const [addRole, setAddRole] = useState<'OPERATOR' | 'VIEWER'>('OPERATOR');
  const [isAdding, setIsAdding] = useState(false);

  const user = getUser();
  const isOwner = user?.role === 'OWNER';

  const fetchData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const accs = await apiFetch<SubAccount[]>('/accounts');
      setAccounts(accs);
    } catch (err: any) {
      setError(err.message || '加载失败');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleAddAccount = async () => {
    if (!addEmail.trim()) return;
    setIsAdding(true);
    try {
      await apiFetch('/accounts', {
        method: 'POST',
        body: { email: addEmail.trim(), role: addRole },
      });
      setShowAddModal(false);
      setAddEmail('');
      fetchData();
    } catch (err: any) {
      alert(err.message || '添加失败');
    } finally {
      setIsAdding(false);
    }
  };

  const handleToggleStatus = async (id: string, currentStatus: string) => {
    const newStatus = currentStatus === 'ACTIVE' ? 'DISABLED' : 'ACTIVE';
    try {
      await apiFetch(`/accounts/${id}`, { method: 'PATCH', body: { status: newStatus } });
      fetchData();
    } catch (err: any) {
      alert(err.message || '操作失败');
    }
  };

  const handleChangeRole = async (id: string, newRole: string) => {
    try {
      await apiFetch(`/accounts/${id}`, { method: 'PATCH', body: { role: newRole } });
      fetchData();
    } catch (err: any) {
      alert(err.message || '操作失败');
    }
  };

  if (!isOwner) {
    return (
      <div className="flex items-center justify-center h-[60vh]">
        <p className="text-sm text-muted-foreground">仅主账号可管理子账号</p>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-[60vh]">
        <Loader2 size={32} className="animate-spin text-foreground" />
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-[1000px] mx-auto">

      {/* 返回 + 标题 */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link href="/account" className="w-8 h-8 rounded-lg border border-border flex items-center justify-center hover:bg-muted/50 transition-colors cursor-pointer">
            <ChevronLeft size={16} className="text-muted-foreground" />
          </Link>
          <div>
            <h1 className="text-base font-bold text-foreground">子账号管理</h1>
            <p className="text-xs text-muted-foreground mt-0.5">管理团队成员权限，子账号只能操作不能删除数据</p>
          </div>
        </div>
        <button
          onClick={() => setShowAddModal(true)}
          className="flex items-center gap-1.5 px-4 py-2 text-sm text-background bg-foreground text-background rounded-lg hover:bg-foreground/90 transition-colors cursor-pointer"
        >
          <Plus size={14} /> 添加子账号
        </button>
      </div>

      {error && (
        <div className="bg-destructive/10 border border-destructive/20 rounded-lg p-4 text-sm text-destructive flex items-center gap-2">
          <AlertCircle size={16} /> {error}
        </div>
      )}

      {/* 账号列表 */}
      {accounts.length > 0 ? (
        <div className="bg-card rounded-lg shadow-sm border border-border divide-y divide-gray-50">
          {accounts.map((acc) => {
            const roleInfo = ROLE_LABELS[acc.role] || ROLE_LABELS.VIEWER;
            const statusInfo = STATUS_LABELS[acc.status] || STATUS_LABELS.ACTIVE;
            const RoleIcon = roleInfo.icon;
            return (
              <div key={acc.id} className="flex items-center justify-between p-5">
                <div className="flex items-center gap-4">
                  <div className="w-10 h-10 rounded-full bg-gradient-to-tr from-muted to-muted flex items-center justify-center text-background text-sm font-medium">
                    {(acc.phone || acc.email || '?').charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <p className="text-sm font-medium text-foreground">{acc.phone || acc.email}</p>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      加入于 {new Date(acc.createdAt).toLocaleDateString('zh-CN')}
                      {acc.lastLoginAt && ` · 最近登录 ${new Date(acc.lastLoginAt).toLocaleDateString('zh-CN')}`}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <select
                    value={acc.role}
                    onChange={(e) => handleChangeRole(acc.id, e.target.value)}
                    className="text-xs border border-border rounded-lg px-2 py-1 bg-card cursor-pointer focus:outline-none focus:ring-1 focus:ring-foreground"
                  >
                    <option value="OPERATOR">操作员</option>
                    <option value="VIEWER">查看者</option>
                  </select>
                  <span className={`text-xs px-2 py-0.5 rounded-full ${statusInfo.color}`}>
                    {statusInfo.text}
                  </span>
                  <button
                    onClick={() => handleToggleStatus(acc.id, acc.status)}
                    className={`text-xs px-3 py-1 rounded-lg border transition-colors cursor-pointer ${
                      acc.status === 'ACTIVE'
                        ? 'border-destructive/20 text-destructive hover:bg-destructive/10'
                        : 'border-emerald-500/20 text-emerald-600 hover:bg-emerald-500/10'
                    }`}
                  >
                    {acc.status === 'ACTIVE' ? '禁用' : '启用'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="bg-card rounded-lg p-12 shadow-sm border border-border flex flex-col items-center text-muted-foreground/60">
          <Users size={48} strokeWidth={1} />
          <p className="text-sm mt-3">暂无子账号</p>
          <p className="text-xs mt-1">点击右上角"添加子账号"开始邀请团队成员</p>
        </div>
      )}

      {/* 添加子账号弹窗 */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 backdrop-blur-sm">
          <div className="bg-card rounded-lg p-6 w-[420px] shadow-xl">
            <h3 className="text-base font-bold text-foreground mb-4">添加子账号</h3>
            <div className="space-y-4">
              <div>
                <label className="text-sm text-muted-foreground block mb-1.5">邮箱地址</label>
                <input
                  type="email"
                  value={addEmail}
                  onChange={(e) => setAddEmail(e.target.value)}
                  placeholder="请输入子账号邮箱"
                  className="w-full px-3 py-2 text-sm border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-foreground focus:border-border"
                />
              </div>
              <div>
                <label className="text-sm text-muted-foreground block mb-1.5">角色权限</label>
                <div className="flex gap-3">
                  <label className={`flex-1 flex items-center gap-2 p-3 border rounded-lg cursor-pointer transition-colors ${addRole === 'OPERATOR' ? 'border-border bg-muted' : 'border-border'}`}>
                    <input type="radio" name="role" checked={addRole === 'OPERATOR'} onChange={() => setAddRole('OPERATOR')} className="accent-sky-500" />
                    <div>
                      <p className="text-sm font-medium text-foreground">操作员</p>
                      <p className="text-xs text-muted-foreground">可执行生成、发布等操作</p>
                    </div>
                  </label>
                  <label className={`flex-1 flex items-center gap-2 p-3 border rounded-lg cursor-pointer transition-colors ${addRole === 'VIEWER' ? 'border-border bg-muted' : 'border-border'}`}>
                    <input type="radio" name="role" checked={addRole === 'VIEWER'} onChange={() => setAddRole('VIEWER')} className="accent-sky-500" />
                    <div>
                      <p className="text-sm font-medium text-foreground">查看者</p>
                      <p className="text-xs text-muted-foreground">只能查看，不能操作</p>
                    </div>
                  </label>
                </div>
              </div>
              <p className="text-xs text-muted-foreground">子账号只能操作，不能删除任何数据。权限由主账号统一管理。</p>
            </div>
            <div className="flex justify-end gap-3 mt-6">
              <button onClick={() => setShowAddModal(false)} className="px-4 py-2 text-sm border border-border rounded-lg hover:bg-muted/50 transition-colors cursor-pointer">
                取消
              </button>
              <button
                onClick={handleAddAccount}
                disabled={isAdding || !addEmail.trim()}
                className="px-4 py-2 text-sm text-background bg-foreground text-background rounded-lg hover:bg-foreground/90 transition-colors cursor-pointer disabled:opacity-50"
              >
                {isAdding ? <Loader2 size={14} className="animate-spin inline mr-1" /> : null}
                确认添加
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
