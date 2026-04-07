'use client';

import { useState, useEffect, useCallback, useRef, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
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
    usedStorageMB?: number;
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

// FREE=灰 BASIC=绿 PRO=蓝 ULTIMATE=金
const PLAN_COLORS: Record<string, string> = {
  FREE:     'from-gray-400 to-gray-500',
  REFERRAL: 'from-gray-400 to-gray-500',
  BASIC:    'from-green-500 to-emerald-600',
  PRO:      'from-blue-500 to-blue-700',
  ULTIMATE: 'from-amber-400 to-yellow-500',
  SPECIAL:  'from-slate-500 to-slate-700',
};

const PLAN_BADGE: Record<string, string> = {
  FREE:     'bg-gray-100 text-gray-500',
  REFERRAL: 'bg-gray-100 text-gray-500',
  BASIC:    'bg-green-50 text-green-600',
  PRO:      'bg-blue-50 text-blue-600',
  ULTIMATE: 'bg-amber-50 text-amber-600',
  SPECIAL:  'bg-slate-100 text-slate-600',
};

const PLAN_CARD_STYLES: Record<string, { border: string; badge: string; btn: string }> = {
  BASIC:    { border: 'border-green-200 hover:border-green-300',   badge: PLAN_BADGE.BASIC,    btn: 'bg-green-500 hover:bg-green-600' },
  PRO:      { border: 'border-blue-200 hover:border-blue-300',     badge: PLAN_BADGE.PRO,      btn: 'bg-blue-500 hover:bg-blue-600' },
  ULTIMATE: { border: 'border-amber-200 hover:border-amber-300',   badge: PLAN_BADGE.ULTIMATE, btn: 'bg-amber-500 hover:bg-amber-600' },
};

// 表头：顶部彩色粗边框标识当前套餐，无背景
// 当前套餐列高亮色（用于 box-shadow 四周边框 + 顶部粗线）
const PLAN_CURRENT_ACCENT: Record<string, string> = {
  FREE:     '#9ca3af',
  BASIC:    '#22c55e',
  PRO:      '#3b82f6',
  ULTIMATE: '#f59e0b',
};
// box-shadow 实现四周完整圆角高亮，不影响原有 border 布局
function planCurrentShadow(type: string): React.CSSProperties {
  const color = PLAN_CURRENT_ACCENT[type] || '#9ca3af';
  return { boxShadow: `inset 0 0 0 2px ${color}`, borderRadius: '6px' };
}

const UPGRADE_MODAL_PLANS = [
  { type: 'BASIC',   name: '基础版', tag: '小微企业首选', monthlyPrice: 39900,  yearlyPrice: 358800  },
  { type: 'PRO',     name: '专业版', tag: '成长型企业',   monthlyPrice: 99900,  yearlyPrice: 958800  },
  { type: 'ULTIMATE',name: '旗舰版', tag: '大客户/代理商',monthlyPrice: 299900, yearlyPrice: 2998800 },
];

// 对比表格行定义：label 显示名，values 按 FREE/BASIC/PRO/ULTIMATE 顺序
// true=✓绿色  false=—灰色  string=具体文字
const COMPARE_ROWS: { group?: string; label: string; values: [string | boolean, string | boolean, string | boolean, string | boolean] }[] = [
  { group: '配额', label: '文章生成',     values: ['2 篇/月',  '20 篇/月',   '60 篇/月',    '300 篇/月'] },
  {               label: '关键词蒸馏',   values: ['1 次/月',  '10 次/月',   '30 次/月',    '150 次/月'] },
  {               label: '内容发布',     values: ['2 次/月',  '60 次/月',   '180 次/月',   '900 次/月'] },
  {               label: '批量生成上限', values: [false,      '5 篇/批',    '20 篇/批',    '不限'] },
  {               label: '存储空间',     values: ['100 MB',   '500 MB',     '2 GB',        '10 GB'] },
  {               label: '操作员席位',   values: [false,      '1 个',       '3 个',        '10 个'] },
  { group: '发布与流程', label: '一键流水线', values: [false, true, true, true] },
  { group: '引用监测', label: '引用监测频率',     values: [false,       '每 24 小时', '每 6 小时',   '每 2 小时'] },
  {                   label: '强/中/弱分级',      values: [false,       true,         true,          true] },
  {                   label: '高级引用分析',       values: [false,       false,        true,          true] },
  {                   label: '效果归因时间轴',     values: [false,       false,        true,          true] },
  {                   label: '72h 提醒监测',       values: [false,       false,        true,          true] },
  {                   label: '72h 自动监测',       values: [false,       false,        false,         true] },
  {                   label: '收录+引用一体化看板', values: [false,      false,        true,          true] },
  { group: 'GEO 评分', label: 'GEO 评分（总分+等级）', values: [false, true,  true,          true] },
  {                    label: '扣分明细',              values: [false, false, true,          true] },
  {                    label: 'URL/文本 GEO 诊断',     values: [false, false, '10 次/月',    '不限'] },
  { group: '高级功能', label: '内容质检',   values: [true,  true,  true,  true] },
  {                   label: 'API 接入',   values: [false, false, false, '1 万次/月'] },
  {                   label: '白标定制',   values: [false, false, false, true] },
];

function AccountPageInner() {
  const searchParams = useSearchParams();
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
  const [paidPlanName, setPaidPlanName] = useState('');

  const [upgradeBillingCycle, setUpgradeBillingCycle] = useState<'monthly' | 'yearly'>('yearly');
  const [referralUrl, setReferralUrl] = useState('');

  const user = getUser();

  useEffect(() => {
    if (typeof window !== 'undefined' && user?.id) {
      setReferralUrl(`${window.location.origin}/login?ref=${user.referralCode}`);
    }
  }, [user?.referralCode]);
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

  // 从首页 pricing 点击跳转过来时，自动打开升级弹窗并预选套餐
  useEffect(() => {
    if (searchParams.get('upgrade') === '1' && !isLoading) {
      const pendingPlan = sessionStorage.getItem('pendingPlan');
      const pendingCycle = sessionStorage.getItem('pendingBillingCycle') as 'monthly' | 'yearly' | null;
      if (pendingCycle) setUpgradeBillingCycle(pendingCycle);
      setShowUpgrade(true);
      sessionStorage.removeItem('pendingPlan');
      sessionStorage.removeItem('pendingBillingCycle');
      // 如果有 pendingPlan 且与当前套餐不同，直接高亮对应套餐（已在弹窗里通过 isCurrent 判断）
      void pendingPlan;
    }
  }, [searchParams, isLoading]);

  const handleCopyReferral = () => {
    navigator.clipboard.writeText(`${window.location.origin}/login?ref=${user?.referralCode || ''}`);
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
      setError(err.message || '创建订单失败，请联系管理员');
    } finally {
      setBuyingId(null);
    }
  };

  const handleUpgrade = async (planType: string, planName: string) => {
    setUpgradingType(planType);
    try {
      const result = await apiFetch<{ outTradeNo: string; payUrl: string }>('/payment/create-upgrade', {
        method: 'POST',
        body: { planType, billingCycle: upgradeBillingCycle },
      });
      if (result.payUrl) {
        window.open(result.payUrl, '_blank');
        setShowUpgrade(false);
        setPaidPlanName(planName);
        startPolling(result.outTradeNo);
      }
    } catch (err: any) {
      setError(err.message || '创建订单失败，请联系管理员');
    } finally {
      setUpgradingType(null);
    }
  };

  const pollingTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const pollingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (pollingTimerRef.current) clearInterval(pollingTimerRef.current);
      if (pollingTimeoutRef.current) clearTimeout(pollingTimeoutRef.current);
    };
  }, []);

  const startPolling = (outTradeNo: string) => {
    if (pollingTimerRef.current) clearInterval(pollingTimerRef.current);
    if (pollingTimeoutRef.current) clearTimeout(pollingTimeoutRef.current);
    setPaymentPolling(outTradeNo);
    const timer = setInterval(async () => {
      try {
        const res = await apiFetch<{ status: string }>(`/payment/status/${outTradeNo}`);
        if (res.status === 'PAID') {
          clearInterval(timer);
          pollingTimerRef.current = null;
          setPaymentPolling(null);
          setPaymentSuccess(true);
          fetchData();
          setTimeout(() => setPaymentSuccess(false), 5000);
        } else if (res.status === 'EXPIRED') {
          clearInterval(timer);
          pollingTimerRef.current = null;
          setPaymentPolling(null);
        }
      } catch {
        clearInterval(timer);
        pollingTimerRef.current = null;
        setPaymentPolling(null);
      }
    }, 3000);
    pollingTimerRef.current = timer;
    pollingTimeoutRef.current = setTimeout(() => {
      clearInterval(timer);
      pollingTimerRef.current = null;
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

      {/* 操作错误提示 */}
      {error && subData && (
        <div className="flex items-center justify-between gap-3 p-3 rounded-lg bg-destructive/10 border border-destructive/20 text-sm text-destructive">
          <div className="flex items-center gap-2">
            <AlertCircle size={14} className="flex-shrink-0" />
            {error}
          </div>
          <button onClick={() => setError(null)} className="text-destructive/70 hover:text-destructive cursor-pointer flex-shrink-0">
            <X size={14} />
          </button>
        </div>
      )}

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
        <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-lg p-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-full bg-emerald-500/20 flex items-center justify-center flex-shrink-0">
              <Check size={16} className="text-emerald-500" />
            </div>
            <div>
              <p className="text-sm font-semibold text-emerald-600">支付成功！{paidPlanName ? `${paidPlanName}已激活` : '套餐已更新'}</p>
              <p className="text-xs text-muted-foreground mt-0.5">可随时在此页升级或降级套餐，变更下一计费周期生效</p>
            </div>
          </div>
          <button onClick={() => setPaymentSuccess(false)} className="text-muted-foreground hover:text-foreground cursor-pointer flex-shrink-0" style={{ background: 'none', border: 'none', padding: 0 }}>
            <X size={14} />
          </button>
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
                <p>
                  有效期至：{new Date(subscription.currentPeriodEnd).toISOString().slice(0, 10)}
                  {plan?.billingCycle === 'monthly' ? '（月付）' : '（年付）'}
                </p>
                {subscription.cancelledAt && <p className="mt-1">已取消自动续费</p>}
              </div>
            ) : plan?.type === 'REFERRAL' ? (
              <p className="text-sm opacity-80">一次性额度，用完即止</p>
            ) : plan?.type === 'FREE' ? (
              <p className="text-sm opacity-80">免费体验，每月 2 篇文章配额，升级后解锁全部功能</p>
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
              {usage.storageMB < 0 ? (
                <span className="text-sm font-medium text-foreground">不限</span>
              ) : (() => {
                const usedMB = usage.usedStorageMB ?? 0;
                const limitMB = usage.storageMB;
                const pct = limitMB > 0 ? Math.min(100, Math.round(usedMB / limitMB * 100)) : 0;
                const usedLabel = usedMB >= 1024 ? `${(usedMB / 1024).toFixed(1)} GB` : `${usedMB} MB`;
                const limitLabel = limitMB >= 1024 ? `${(limitMB / 1024).toFixed(0)} GB` : `${limitMB} MB`;
                return (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium text-foreground">{usedLabel} / {limitLabel}</span>
                      <span className={`text-xs ${pct >= 90 ? 'text-destructive' : 'text-muted-foreground'}`}>{pct}%</span>
                    </div>
                    <div className="h-1.5 w-full bg-muted rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${pct >= 90 ? 'bg-destructive' : pct >= 70 ? 'bg-amber-500' : 'bg-primary'}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })()}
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
                className="flex items-center gap-2 px-6 py-2.5 text-sm text-white bg-gradient-to-r from-green-500 to-blue-500 rounded-lg hover:from-green-600 hover:to-blue-600 transition-all cursor-pointer shadow-md"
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

      {/* 充值包（付费用户及特殊账户均可购买） */}
      {(isPaid || isSpecial) && (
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
                    className="flex items-center gap-1.5 px-4 py-2 text-sm text-background bg-foreground rounded-lg hover:bg-foreground/90 transition-colors cursor-pointer disabled:opacity-50"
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
                {referralUrl}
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
          <div className="bg-card rounded-lg p-6 w-[900px] max-h-[90vh] overflow-y-auto shadow-2xl relative">
            <button
              onClick={() => setShowUpgrade(false)}
              className="absolute top-4 right-4 w-8 h-8 rounded-full bg-muted/80 flex items-center justify-center hover:bg-muted/50 transition-colors cursor-pointer"
            >
              <X size={16} className="text-muted-foreground" />
            </button>
            <h2 className="text-lg font-bold text-foreground mb-1">选择套餐</h2>
            <p className="text-sm text-muted-foreground mb-4">选择适合你的套餐，升级后立即生效</p>

            {/* 月付/年付切换 */}
            <div className="flex items-center mb-6">
              <div className="flex items-center p-1 rounded-xl bg-muted border border-border">
                <button
                  onClick={() => setUpgradeBillingCycle('monthly')}
                  className={`px-5 py-2 rounded-lg text-sm font-medium transition-all cursor-pointer ${upgradeBillingCycle === 'monthly' ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}
                >
                  月付
                </button>
                <button
                  onClick={() => setUpgradeBillingCycle('yearly')}
                  className={`flex items-center gap-2 px-5 py-2 rounded-lg text-sm font-medium transition-all cursor-pointer ${upgradeBillingCycle === 'yearly' ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}
                >
                  年付
                  <span className="text-[11px] px-2 py-0.5 rounded-full font-semibold" style={{ background: '#1a7a5e', color: '#d4f5eb' }}>省 25%</span>
                </button>
              </div>
              <p className="ml-4 text-xs text-muted-foreground">年付按年结算，随时可申请降级</p>
            </div>

            {/* 套餐表头 + 对比表格 */}
            <div className="border border-border rounded-xl overflow-hidden">
              {/* 表头：套餐名/价格/按钮（FREE 列 + 3 个付费套餐） */}
              <div className="grid grid-cols-[150px_1fr_1fr_1fr_1fr] bg-muted/40">
                <div className="p-4 border-r border-border" />

                {/* 免费试用列 */}
                <div className="p-4 border-r border-border" style={plan?.type === 'FREE' ? planCurrentShadow('FREE') : {}}>
                  <div className="mb-3">
                    <span className="inline-flex px-2 py-0.5 rounded-full text-[10px] font-medium mb-2 bg-gray-100 text-gray-500">永久免费</span>
                    <div className="flex items-baseline gap-1">
                      <span className="text-foreground font-black text-xl">¥0</span>
                      <span className="text-muted-foreground text-xs">/月</span>
                    </div>
                    <p className="text-[11px] text-muted-foreground mt-0.5">注册即获得</p>
                  </div>
                  {plan?.type === 'FREE' ? (
                    <div className="text-center text-[11px] font-medium py-1.5 rounded-lg border" style={{ borderColor: PLAN_CURRENT_ACCENT.FREE, color: PLAN_CURRENT_ACCENT.FREE }}>当前计划</div>
                  ) : (
                    <div className="text-center text-[11px] text-muted-foreground/40 py-1.5">—</div>
                  )}
                </div>

                {UPGRADE_MODAL_PLANS.map((p) => {
                  const style = PLAN_CARD_STYLES[p.type] || PLAN_CARD_STYLES.BASIC;
                  const isCurrent = p.type === plan?.type;
                  const displayPrice = upgradeBillingCycle === 'yearly'
                    ? `¥${Math.round(p.yearlyPrice / 12 / 100)}`
                    : `¥${(p.monthlyPrice / 100).toFixed(0)}`;
                  const subPrice = upgradeBillingCycle === 'yearly'
                    ? `年付 ¥${Math.round(p.yearlyPrice / 100)}`
                    : '按月计费';
                  return (
                    <div key={p.type} className="p-4 border-r border-border last:border-r-0" style={isCurrent ? planCurrentShadow(p.type) : {}}>
                      <div className="mb-3">
                        <span className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-medium mb-2 ${style.badge}`}>{p.tag}</span>
                        <div className="flex items-baseline gap-1">
                          <span className="text-foreground font-black text-xl">{displayPrice}</span>
                          <span className="text-muted-foreground text-xs">/月</span>
                        </div>
                        <p className="text-[11px] text-muted-foreground mt-0.5">{subPrice}</p>
                      </div>
                      {isCurrent ? (
                        <div className="text-center text-[11px] font-medium py-1.5 border rounded-lg" style={{ borderColor: PLAN_CURRENT_ACCENT[p.type], color: PLAN_CURRENT_ACCENT[p.type] }}>当前计划</div>
                      ) : (
                        <button
                          onClick={() => handleUpgrade(p.type, p.name)}
                          disabled={upgradingType === p.type}
                          className={`w-full py-1.5 text-xs text-white rounded-lg transition-colors cursor-pointer disabled:opacity-50 ${style.btn}`}
                        >
                          {upgradingType === p.type ? <Loader2 size={12} className="animate-spin inline mr-1" /> : null}
                          {isPaid
                            ? (UPGRADE_MODAL_PLANS.findIndex(x => x.type === plan?.type) < UPGRADE_MODAL_PLANS.findIndex(x => x.type === p.type) ? '升级' : '降级')
                            : '立即开通'}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* 对比行：values 顺序为 FREE / BASIC / PRO / ULTIMATE */}
              {COMPARE_ROWS.map((row, idx) => (
                <div key={`${row.label}-${idx}`}>
                  {/* 分组标题 */}
                  {row.group && (
                    <div className="grid grid-cols-[150px_1fr_1fr_1fr_1fr] border-t border-border bg-muted/25">
                      <div className="col-span-5 px-4 py-1">
                        <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-widest">{row.group}</span>
                      </div>
                    </div>
                  )}
                  {/* 功能行 */}
                  <div className={`grid grid-cols-[150px_1fr_1fr_1fr_1fr] border-t border-border ${idx % 2 === 0 ? '' : 'bg-muted/10'}`}>
                    <div className="px-4 py-2 border-r border-border text-xs text-foreground">{row.label}</div>
                    {/* FREE 列（index 0） */}
                    {(() => {
                      const val = row.values[0];
                      const isCurrent = plan?.type === 'FREE';
                      return (
                        <div className="px-4 py-2 border-r border-border text-center">
                          {val === true  && <span className="text-emerald-500 font-bold">✓</span>}
                          {val === false && <span className="text-muted-foreground/30">—</span>}
                          {typeof val === 'string' && <span className="text-xs text-foreground">{val}</span>}
                        </div>
                      );
                    })()}
                    {/* BASIC / PRO / ULTIMATE 列（index 1-3） */}
                    {row.values.slice(1).map((val, vi) => {
                      const isCurrent = UPGRADE_MODAL_PLANS[vi].type === plan?.type;
                      return (
                        <div key={vi} className="px-4 py-2 border-r border-border last:border-r-0 text-center">
                          {val === true  && <span className="text-emerald-500 font-bold">✓</span>}
                          {val === false && <span className="text-muted-foreground/30">—</span>}
                          {typeof val === 'string' && <span className="text-xs text-foreground">{val}</span>}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            <p className="text-center text-xs text-muted-foreground mt-4">
              <a href="/pricing" className="text-foreground underline" target="_blank">查看完整定价页</a>
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

export default function AccountPage() {
  return (
    <Suspense>
      <AccountPageInner />
    </Suspense>
  );
}
