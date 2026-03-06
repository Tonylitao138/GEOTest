'use client';

import { useState, useEffect, useCallback } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { apiFetch } from '@/lib/api';

interface OrderItem {
  id: string; outTradeNo: string; userId: string; userEmail: string;
  type: string; targetId: string; totalFee: number; status: string;
  paidAt: string | null; createdAt: string;
}

const STATUS_BADGE: Record<string, string> = {
  PENDING: 'bg-amber-900 text-amber-300', PAID: 'bg-green-900 text-green-300',
  EXPIRED: 'bg-gray-700 text-muted-foreground', REFUNDED: 'bg-red-900 text-red-300',
};

const STATUS_LABEL: Record<string, string> = {
  PENDING: '待支付', PAID: '已支付', EXPIRED: '已过期', REFUNDED: '已退款',
};

const TYPE_LABEL: Record<string, string> = {
  UPGRADE: '套餐升级', BOOSTER: '充值包',
};

export default function AdminOrdersPage() {
  const [orders, setOrders] = useState<OrderItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');

  const fetchOrders = useCallback(async () => {
    const params = new URLSearchParams({ page: String(page), size: '20' });
    if (statusFilter) params.set('status', statusFilter);
    if (typeFilter) params.set('type', typeFilter);
    const res = await apiFetch<{ orders: OrderItem[]; total: number }>(`/admin/orders?${params}`);
    setOrders(res.orders);
    setTotal(res.total);
  }, [page, statusFilter, typeFilter]);

  useEffect(() => { fetchOrders(); }, [fetchOrders]);

  const totalPages = Math.ceil(total / 20);

  return (
    <div className="space-y-4 max-w-[1200px]">
      <h1 className="text-xl font-bold text-foreground">订单管理</h1>

      <div className="flex items-center gap-3">
        <select value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
          className="px-3 py-2 bg-card border border-border rounded-lg text-sm text-foreground focus:outline-none">
          <option value="">全部状态</option>
          {Object.entries(STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <select value={typeFilter} onChange={(e) => { setTypeFilter(e.target.value); setPage(1); }}
          className="px-3 py-2 bg-card border border-border rounded-lg text-sm text-foreground focus:outline-none">
          <option value="">全部类型</option>
          {Object.entries(TYPE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <span className="text-xs text-muted-foreground">共 {total} 笔订单</span>
      </div>

      <div className="bg-card border border-border rounded-lg overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-muted-foreground text-xs">
              <th className="text-left px-4 py-3 font-medium">订单号</th>
              <th className="text-left px-4 py-3 font-medium">用户</th>
              <th className="text-center px-4 py-3 font-medium">类型</th>
              <th className="text-center px-4 py-3 font-medium">目标</th>
              <th className="text-right px-4 py-3 font-medium">金额</th>
              <th className="text-center px-4 py-3 font-medium">状态</th>
              <th className="text-left px-4 py-3 font-medium">支付时间</th>
              <th className="text-left px-4 py-3 font-medium">创建时间</th>
            </tr>
          </thead>
          <tbody>
            {orders.map((o) => (
              <tr key={o.id} className="border-b border-border/50 hover:bg-muted/30 transition-colors">
                <td className="px-4 py-3 text-muted-foreground/60 font-mono text-xs">{o.outTradeNo}</td>
                <td className="px-4 py-3 text-muted-foreground text-xs">{o.userEmail}</td>
                <td className="px-4 py-3 text-center text-xs text-muted-foreground/60">{TYPE_LABEL[o.type] || o.type}</td>
                <td className="px-4 py-3 text-center text-xs text-muted-foreground">{o.targetId}</td>
                <td className="px-4 py-3 text-right font-medium text-foreground">¥{(o.totalFee / 100).toFixed(2)}</td>
                <td className="px-4 py-3 text-center">
                  <span className={`inline-block px-2 py-0.5 rounded text-xs font-medium ${STATUS_BADGE[o.status] || ''}`}>
                    {STATUS_LABEL[o.status] || o.status}
                  </span>
                </td>
                <td className="px-4 py-3 text-muted-foreground text-xs">{o.paidAt ? new Date(o.paidAt).toLocaleString('zh-CN') : '—'}</td>
                <td className="px-4 py-3 text-muted-foreground text-xs">{new Date(o.createdAt).toLocaleString('zh-CN')}</td>
              </tr>
            ))}
            {orders.length === 0 && (
              <tr><td colSpan={8} className="text-center py-12 text-muted-foreground">暂无订单</td></tr>
            )}
          </tbody>
        </table>
      </div>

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
