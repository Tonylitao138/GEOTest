'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import {
  Crown,
  Users,
  Loader2,
  AlertCircle,
  Copy,
  Check,
  ChevronRight,
  Zap,
  FileText,
  Beaker,
  Send,
  HardDrive,
  UserPlus,
  BarChart3,
  LogOut,
  Package,
  ShoppingCart,
  Sparkles,
  X,
  Rocket,
  Star,
} from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { getUser, logout } from '@/lib/auth';

interface SubscriptionData {
  plan: {
    type: string;
    name: string;
    priceCentsMonthly: number;
    priceCentsYearly: number;
    billingCycle: string;
  };
  subscription: {
    status: string;
    currentPeriodStart: string;
    currentPeriodEnd: string;
    cancelledAt: string | null;
  } | null;
  usage: {
    planType: string;
    planName: string;
    isLifetime: boolean;
    articles: { used: number; limit: number };
    distills: { used: number; limit: number };
    publishes: { used: number; limit: number };
    booster?: { articles: number; distills: number; publishes: number };
    storageMB: number;
    maxSubAccounts: number;
    citationMonitor: boolean;
  };
}

interface BoosterPack {
  id: string;
  name: string;
  priceCents: number;
  articles: number;
  distills: number;
  publishes: number;
  tag?: string;
}

const PLAN_COLORS: Record<string, string> = {
  FREE: 'from-gray-400 to-gray-500',
  REFERRAL: 'from-muted to-muted/500',
  YEARLY_STARTER: 'from-amber-400 to-orange-500',
  YEARLY_PRO: 'from-emerald-400 to-teal-500',
  YEARLY_ULTIMATE: 'from-rose-500 to-pink-600',
  SPECIAL: 'from-muted/500 to-foreground/80',
};

const PLAN_CARD_STYLES: Record<string, { border: string; badge: string; btn: string }> = {
  YEARLY_STARTER: { border: 'border-amber-200 hover:border-amber-300', badge: 'bg-muted text-amber-600', btn: 'bg-muted0 hover:bg-amber-600' },
  YEARLY_PRO: { border: 'border-emerald-200 hover:border-emerald-300', badge: 'bg-emerald-50 text-emerald-600', btn: 'bg-emerald-500 hover:bg-emerald-600' },
  YEARLY_ULTIMATE: { border: 'border-rose-200 hover:border-rose-300', badge: 'bg-destructive/10 text-destructive', btn: 'bg-destructive/100 hover:bg-rose-600' },
};

const UPGRADE_MODAL_PLANS = [
  {
    type: 'YEARLY_STARTER',
    name: '基础版',
    tag: '入门首选',
    desc: '轻松开启 GEO 之路',
    priceText: '¥99/月',
    features: ['每月生成文章 10 篇', '关键词蒸馏 5 个', '平台账号 5 个', '每月发布 10 篇', '存储空间 20MB'],
  },
  {
    type: 'YEARLY_PRO',
    name: 'Plus',
    tag: '最受欢迎',
    desc: '个人创作者与小团队首选',
    priceText: '¥199/月',
    features: ['每月生成文章 100 篇', '关键词蒸馏 50 个', '平台账号不限', '每月发布 100 篇', '存储空间 50MB'],
  },
  {
    type: 'YEARLY_ULTIMATE',
    name: 'Pro',
    tag: '运营必备',
    desc: '专业内容团队标配方案',
    priceText: '¥299/月',
    features: ['每月生成文章 300 篇', '关键词蒸馏 200 个', '平台账号不限', '每月发布 300 篇', '存储空间 100MB'],
  },
] as const;

export default function AccountPage() {
  const [subData, setSubData] = useState<SubscriptionData | null>(null);
  const [boosters, setBoosters] = useState<BoosterPack[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [buyingId, setBuyingId] = useState<string | null>(null);
  const [showUpgrade, setShowUpgrade] = useState(false);
  const [upgradingType, setUpgradingType] = useState<string | null>(null);
  const [paymentPolling, setPaymentPolling] = useState<string | null>(null);
  const [paymentSuccess, setPaymentSuccess] = useState(false);

  const user = getUser();
  const isOwner = user?.role === 'OWNER';
  const isPaid = subData?.plan?.type && !['FREE', 'REFERRAL'].includes(subData.plan.type);
  const isSpecial = subData?.plan?.type === 'SPECIAL';
  const isNoQuota = !isPaid && !isSpecial;

  const fetchData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [sub, packs] = await Promise.all([
        apiFetch<SubscriptionData>('/subscription'),
        apiFetch<BoosterPack[]>('/subscription/boosters'),
      ]);
      setSubData(sub);
      setBoosters(packs);
    } catch (err: any) {
      setError(err.message || '加载失败');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleCopyReferral = () => {
    const code = user?.id?.slice(0, 8) || '';
    navigator.clipboard.writeText(`${window.location.origin}/register?ref=${code}`);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const handleBuyBooster = async (packId: string) => {
    setBuyingId(packId);
    try {
      const result = await apiFetch<{ outTradeNo: string; payUrl: string }>('/payment/create-booster', {
        method: 'POST',
        body: { packId },
      });
      if (result.payUrl) {
        window.open(result.payUrl, '_blank');
        startPolling(result.outTradeNo);
      }
    } catch (err: any) {
      alert(err.message || '创建订单失败');
    } finally {
      setBuyingId(null);
    }
  };

  const handleUpgrade = async (planType: string) => {
    setUpgradingType(planType);
    try {
      const result = await apiFetch<{ outTradeNo: string; payUrl: string }>('/payment/create-upgrade', {
        method: 'POST',
        body: { planType },
      });
      if (result.payUrl) {
        window.open(result.payUrl, '_blank');
        setShowUpgrade(false);
        startPolling(result.outTradeNo);
      }
    } catch (err: any) {
      alert(err.message || '创建订单失败');
    } finally {
      setUpgradingType(null);
    }
  };

  const startPolling = (outTradeNo: string) => {
    setPaymentPolling(outTradeNo);
    const timer = setInterval(async () => {
      try {
        const res = await apiFetch<{ status: string }>(`/payment/status/${outTradeNo}`);
        if (res.status === 'PAID') {
          clearInterval(timer);
          setPaymentPolling(null);
          setPaymentSuccess(true);
          fetchData();
          setTimeout(() => setPaymentSuccess(false), 5000);
        } else if (res.status === 'EXPIRED') {
          clearInterval(timer);
          setPaymentPolling(null);
        }
      } catch {
        clearInterval(timer);
        setPaymentPolling(null);
      }
    }, 3000);
    setTimeout(() => {
      clearInterval(timer);
      setPaymentPolling(null);
    }, 10 * 60 * 1000);
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-[60vh]">
        <Loader2 size={32} className="animate-spin text-foreground" />
      </div>
    );
  }

  if (error && !subData) {
    return (
      <div className="flex items-center justify-center h-[60vh]">
        <div className="flex flex-col items-center gap-3">
          <AlertCircle size={32} className="text-destructive" />
          <span className="text-sm text-muted-foreground">{error}</span>
          <button onClick={fetchData} className="text-sm text-foreground hover:text-foreground cursor-pointer">重试</button>
        </div>
      </div>
    );
  }

  const plan = subData?.plan;
  const usage = subData?.usage;
  const subscription = subData?.subscription;
  const planColor = PLAN_COLORS[plan?.type || 'FREE'] || PLAN_COLORS.FREE;

  function renderQuotaBar(label: string, icon: React.ElementType, used: number, limit: number, boosterExtra?: number) {
    const Icon = icon;
    const pct = limit > 0 ? Math.min((used / limit) * 100, 100) : 0;
    const isWarning = limit > 0 && pct >= 80;
    const isDanger = limit > 0 && pct >= 100;

    return (
      <div className="p-4 border border-border rounded-lg">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            <Icon size={14} className="text-muted-foreground" />
            <span className="text-sm text-muted-foreground">{label}</span>
          </div>
          <div className="flex items-center gap-1">
            <span className={`text-sm font-medium ${isDanger ? 'text-destructive' : isWarning ? 'text-foreground/80' : 'text-foreground'}`}>
              {used} / {limit}
            </span>
            {boosterExtra && boosterExtra > 0 ? (
              <span className="text-xs text-foreground/80 bg-muted px-1.5 py-0.5 rounded">+{boosterExtra}</span>
            ) : null}
          </div>
        </div>
        <div className="w-full h-2 bg-muted/80 rounded-full overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-500 ${isDanger ? 'bg-destructive' : isWarning ? 'bg-amber-400' : 'bg-foreground text-background'}`}
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-[1000px] mx-auto">

      {/* 个人信息 */}
      <div className="bg-card rounded-lg p-6 shadow-sm border border-border">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-full bg-foreground flex items-center justify-center text-background text-2xl font-bold shadow-lg">
              {(user?.phone || user?.email || '?').charAt(0).toUpperCase()}
            </div>
            <div>
              <h2 className="text-lg font-bold text-foreground">{user?.phone || user?.email}</h2>
              <p className="text-sm text-muted-foreground mt-0.5">
                {user?.role === 'OWNER' ? '主账号' : user?.role === 'OPERATOR' ? '操作员' : '查看者'}
                {plan?.name ? ` · ${plan.name}` : ''}
              </p>
            </div>
          </div>
          <button
            onClick={logout}
            className="flex items-center gap-1.5 px-4 py-2 text-sm text-destructive border border-destructive/20 rounded-lg hover:bg-destructive/10 transition-colors cursor-pointer"
          >
            <LogOut size={14} />
            退出登录
          </button>
        </div>
      </div>

      {/* 支付状态 */}
      {paymentPolling && (
        <div className="bg-muted border border-amber-200 rounded-lg p-4 flex items-center gap-3">
          <Loader2 size={18} className="animate-spin text-foreground/80" />
          <div>
            <p className="text-sm font-medium text-amber-700">等待支付完成…</p>
            <p className="text-xs text-foreground/80 mt-0.5">请在新窗口中完成支付，支付成功后此页面将自动刷新</p>
          </div>
        </div>
      )}
      {paymentSuccess && (
        <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-lg p-4 flex items-center gap-3">
          <Check size={18} className="text-emerald-500" />
          <p className="text-sm font-medium text-emerald-600">支付成功！套餐已更新</p>
        </div>
      )}

      {/* 当前套餐 */}
      <div className={`bg-gradient-to-r ${planColor} rounded-lg p-6 text-background shadow-lg`}>
        <div className="flex items-center justify-between">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <Crown size={20} />
              <h2 className="text-lg font-bold">{plan?.name || '未知套餐'}</h2>
            </div>
            {subscription ? (
              <div className="text-sm opacity-80">
                <p>有效期至：{new Date(subscription.currentPeriodEnd).toLocaleDateString('zh-CN')}</p>
                {subscription.cancelledAt && <p className="mt-1">已取消自动续费</p>}
              </div>
            ) : plan?.type === 'REFERRAL' ? (
              <p className="text-sm opacity-80">一次性额度，用完即止</p>
            ) : plan?.type === 'FREE' ? (
              <p className="text-sm opacity-80">功能未开放，升级后可使用全部功能</p>
            ) : null}
          </div>
          <div className="text-right">
            {plan && plan.priceCentsYearly > 0 && (
              <div>
                <span className="text-3xl font-bold">¥{(plan.priceCentsMonthly / 100).toFixed(0)}</span>
                <span className="text-sm opacity-80">/月</span>
                <p className="text-xs opacity-70 mt-1">年付 ¥{(plan.priceCentsYearly / 100).toFixed(0)}</p>
              </div>
            )}
            {isOwner && !isSpecial && (
              <button
                onClick={() => setShowUpgrade(true)}
                className="mt-2 px-5 py-2 bg-card/20 hover:bg-card/30 rounded-lg text-sm font-medium transition-colors cursor-pointer backdrop-blur-sm"
              >
                {isPaid ? '变更套餐' : '升级套餐'} <ChevronRight size={14} className="inline" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 用量统计 — 有配额的用户（付费或特殊账户） */}
      {usage && !isNoQuota && (
        <div className="bg-card rounded-lg p-6 shadow-sm border border-border">
          <div className="flex items-center justify-between mb-5">
            <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
              <Zap size={16} className="text-foreground/80" />
              {usage.isLifetime ? '总用量（一次性额度）' : '本月用量'}
            </h3>
            {!usage.isLifetime && (
              <span className="text-xs text-muted-foreground">每月1日重置</span>
            )}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {renderQuotaBar('文章生成', FileText, usage.articles.used, usage.articles.limit, usage.booster?.articles)}
            {renderQuotaBar('关键词蒸馏', Beaker, usage.distills.used, usage.distills.limit, usage.booster?.distills)}
            {renderQuotaBar('发布次数', Send, usage.publishes.used, usage.publishes.limit, usage.booster?.publishes)}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-4">
            <div className="p-4 border border-border rounded-lg">
              <div className="flex items-center gap-2 mb-1">
                <HardDrive size={14} className="text-muted-foreground" />
                <span className="text-sm text-muted-foreground">存储空间</span>
              </div>
              <span className="text-sm font-medium text-foreground">
                {usage.storageMB >= 1024 ? `${(usage.storageMB / 1024).toFixed(0)} GB` : `${usage.storageMB} MB`}
              </span>
            </div>
            <div className="p-4 border border-border rounded-lg">
              <div className="flex items-center gap-2 mb-1">
                <UserPlus size={14} className="text-muted-foreground" />
                <span className="text-sm text-muted-foreground">子账号上限</span>
              </div>
              <span className="text-sm font-medium text-foreground">{usage.maxSubAccounts} 个</span>
            </div>
            <div className="p-4 border border-border rounded-lg">
              <div className="flex items-center gap-2 mb-1">
                <BarChart3 size={14} className="text-muted-foreground" />
                <span className="text-sm text-muted-foreground">引用监测</span>
              </div>
              <span className={`text-sm font-medium ${usage.citationMonitor ? 'text-emerald-600' : 'text-muted-foreground'}`}>
                {usage.citationMonitor ? '已开放' : '未开放'}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* 用量统计 — 无配额用户，引导升级 */}
      {isNoQuota && (
        <div className="bg-card rounded-lg p-6 shadow-sm border border-border">
          <div className="flex flex-col items-center justify-center py-8 text-center">
            <div className="w-16 h-16 rounded-full bg-muted flex items-center justify-center mb-4">
              <Rocket size={28} className="text-foreground/80" />
            </div>
            <h3 className="text-base font-bold text-foreground mb-2">
              {plan?.type === 'FREE' ? '当前为免费版，功能尚未开放' : '推荐版额度有限'}
            </h3>
            <p className="text-sm text-muted-foreground mb-5 max-w-md">
              {plan?.type === 'FREE'
                ? '升级到付费套餐后，即可使用关键词蒸馏、文章生成、自动发布等全部功能'
                : '推荐版仅含 3 次使用额度，升级后每月可获得更多配额'}
            </p>
            {isOwner && (
              <button
                onClick={() => setShowUpgrade(true)}
                className="flex items-center gap-2 px-6 py-2.5 text-sm text-background bg-gradient-to-r from-amber-500 to-orange-500 rounded-lg hover:from-amber-600 hover:to-orange-600 transition-all cursor-pointer shadow-md"
              >
                <Star size={16} />
                查看套餐并升级
              </button>
            )}
            {!isOwner && (
              <p className="text-xs text-muted-foreground">请联系主账号升级套餐</p>
            )}
          </div>
        </div>
      )}

      {/* 充值包（仅付费用户，特殊账户不需要购买） */}
      {isPaid && !isSpecial && (
        <div className="bg-card rounded-lg p-6 shadow-sm border border-border">
          <div className="flex items-center justify-between mb-5">
            <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
              <Package size={16} className="text-foreground/80" />
              加油包
            </h3>
            <span className="text-xs text-muted-foreground">购买后立即生效，当月有效</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {boosters.map((pack) => (
              <div
                key={pack.id}
                className="relative border border-border rounded-lg p-5 hover:border-border hover:shadow-md transition-all group"
              >
                {pack.tag && (
                  <span className="absolute -top-2.5 right-3 px-2.5 py-0.5 text-xs font-medium text-background bg-gradient-to-r from-muted/500 to-foreground/80 rounded-full shadow-sm">
                    {pack.tag}
                  </span>
                )}
                <div className="flex items-center gap-2 mb-3">
                  <Sparkles size={16} className="text-foreground/80" />
                  <h4 className="text-sm font-bold text-foreground">{pack.name}</h4>
                </div>
                <div className="space-y-2 mb-4">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-muted-foreground">文章生成</span>
                    <span className="text-foreground font-medium">+{pack.articles} 篇</span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-muted-foreground">关键词蒸馏</span>
                    <span className="text-foreground font-medium">+{pack.distills} 次</span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-muted-foreground">发布次数</span>
                    <span className="text-foreground font-medium">+{pack.publishes} 次</span>
                  </div>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-lg font-bold text-foreground">¥{(pack.priceCents / 100).toFixed(0)}</span>
                  <button
                    onClick={() => handleBuyBooster(pack.id)}
                    disabled={buyingId === pack.id}
                    className="flex items-center gap-1.5 px-4 py-2 text-sm text-background bg-muted0 rounded-lg hover:bg-foreground text-background transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {buyingId === pack.id ? (
                      <Loader2 size={14} className="animate-spin" />
                    ) : (
                      <ShoppingCart size={14} />
                    )}
                    购买
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 快捷入口 */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {isOwner && (
          <Link href="/account/team" className="bg-card rounded-lg p-5 shadow-sm border border-border hover:border-foreground/20 hover:shadow-md transition-all group">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-muted flex items-center justify-center">
                  <Users size={20} className="text-foreground" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-foreground">子账号管理</h4>
                  <p className="text-xs text-muted-foreground mt-0.5">添加、管理子账号权限</p>
                </div>
              </div>
              <ChevronRight size={16} className="text-muted-foreground/60 group-hover:text-foreground transition-colors" />
            </div>
          </Link>
        )}
        {isOwner && (
          <div className="bg-card rounded-lg p-5 shadow-sm border border-border">
            <div className="flex items-center gap-3 mb-3">
              <div className="w-10 h-10 rounded-lg bg-muted flex items-center justify-center">
                <Users size={20} className="text-foreground" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-foreground">推荐好友</h4>
                <p className="text-xs text-muted-foreground mt-0.5">好友注册可获 3 次免费额度</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <div className="flex-1 bg-muted border border-border rounded-lg px-3 py-2 text-xs text-muted-foreground truncate">
                {typeof window !== 'undefined' ? `${window.location.origin}/register?ref=${user?.id?.slice(0, 8) || ''}` : ''}
              </div>
              <button
                onClick={handleCopyReferral}
                className="flex items-center gap-1 px-3 py-2 text-xs text-background bg-foreground text-background rounded-lg hover:bg-foreground/90 transition-colors cursor-pointer"
              >
                {copiedCode ? <Check size={12} /> : <Copy size={12} />}
                {copiedCode ? '已复制' : '复制'}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* 升级套餐弹窗 */}
      {showUpgrade && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 backdrop-blur-sm">
          <div className="bg-card rounded-lg p-6 w-[720px] max-h-[80vh] overflow-y-auto shadow-2xl relative">
            <button
              onClick={() => setShowUpgrade(false)}
              className="absolute top-4 right-4 w-8 h-8 rounded-full bg-muted/80 flex items-center justify-center hover:bg-muted/50 transition-colors cursor-pointer"
            >
              <X size={16} className="text-muted-foreground" />
            </button>
            <h2 className="text-lg font-bold text-foreground mb-1">选择套餐</h2>
            <p className="text-sm text-muted-foreground mb-6">选择适合你的套餐，升级后立即生效</p>

            <div className="grid grid-cols-3 gap-4">
              {UPGRADE_MODAL_PLANS.map((p) => {
                const style = PLAN_CARD_STYLES[p.type] || PLAN_CARD_STYLES.YEARLY_STARTER;
                const isCurrent = p.type === plan?.type;
                return (
                  <div
                    key={p.type}
                    className={`relative border-2 rounded-lg p-5 transition-all ${isCurrent ? 'border-border bg-muted/30' : style.border}`}
                  >
                    {isCurrent && (
                      <span className="absolute -top-2.5 left-4 px-2.5 py-0.5 text-xs font-medium text-background bg-foreground text-background rounded-full">当前套餐</span>
                    )}
                    <div className="mb-4">
                      <span className={`inline-flex self-start px-2 py-0.5 rounded-full text-[10px] font-medium mb-3 ${style.badge}`}>
                        {p.tag}
                      </span>
                      <h3 className="text-sm font-bold text-foreground mb-1">{p.name}</h3>
                      <p className="text-xs text-muted-foreground mb-3">{p.desc}</p>
                      <span className="text-2xl font-bold text-foreground">{p.priceText}</span>
                    </div>
                    <div className="space-y-2 text-xs mb-5">
                      {p.features.map((f) => (
                        <div key={f} className="flex items-center gap-2 text-muted-foreground">
                          <span className="text-foreground/80">✓</span>
                          <span>{f}</span>
                        </div>
                      ))}
                    </div>
                    {isCurrent ? (
                      <div className="text-center text-xs text-foreground font-medium py-2">当前方案</div>
                    ) : (
                      <button
                        onClick={() => handleUpgrade(p.type)}
                        disabled={upgradingType === p.type}
                        className={`w-full py-2 text-sm text-background rounded-lg transition-colors cursor-pointer disabled:opacity-50 ${style.btn}`}
                      >
                        {upgradingType === p.type ? <Loader2 size={14} className="animate-spin inline mr-1" /> : null}
                        {isPaid ? '变更到此套餐' : '立即开通'}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
