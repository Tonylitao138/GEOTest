'use client';

import { X, Lock, Zap } from 'lucide-react';

export interface UpgradeModalProps {
  onClose: () => void;
  title?: string;
  description?: string;
  plans?: string[];
}

// 单一数据源：修改价格/配额时只改这里
const PLAN_OPTIONS = [
  { name: '基础版', price: '¥399/月', distills: 10, articles: 20, publishes: 60 },
  { name: '专业版', price: '¥999/月', distills: 30, articles: 60, publishes: 180 },
  { name: '旗舰版', price: '¥2,999/月', distills: 150, articles: 300, publishes: 900 },
];

const DEFAULT_PLANS: string[] = PLAN_OPTIONS.map(
  (p) => `${p.name} ${p.price}：蒸馏 ${p.distills} 次，文章 ${p.articles} 篇，发布 ${p.publishes} 次`,
);

export function UpgradeModal({
  onClose,
  title = '免费次数已用完',
  description = '免费版的本月使用额度已耗尽，升级套餐即可继续使用并解锁更多权益。',
  plans = DEFAULT_PLANS,
}: UpgradeModalProps) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} />
      <div className="relative bg-card rounded-lg shadow-2xl w-full max-w-md p-8 text-center">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 w-8 h-8 flex items-center justify-center rounded-lg text-muted-foreground hover:bg-muted/80 transition-colors cursor-pointer"
        >
          <X size={16} />
        </button>
        <div className="w-14 h-14 rounded-lg bg-muted flex items-center justify-center mx-auto mb-5">
          <Lock size={24} className="text-foreground" />
        </div>
        <h2 className="text-xl font-bold text-foreground mb-2">{title}</h2>
        <p className="text-sm text-muted-foreground mb-6 leading-relaxed">{description}</p>
        <div className="space-y-3 text-left mb-6">
          {plans.map((item) => (
            <div key={item} className="flex items-center gap-2.5 text-sm text-muted-foreground">
              <Zap size={14} className="text-foreground/80 flex-shrink-0" />
              {item}
            </div>
          ))}
        </div>
        <a
          href="/account?upgrade=1"
          className="block w-full py-3 bg-foreground text-background text-sm font-semibold rounded-lg hover:opacity-90 transition-opacity cursor-pointer"
        >
          查看升级方案
        </a>
        <button
          onClick={onClose}
          className="mt-3 text-xs text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
        >
          暂不升级
        </button>
      </div>
    </div>
  );
}

/** 判断一个 API 错误是否属于配额耗尽 */
export function isQuotaError(msg: string): boolean {
  return (
    msg.includes('配额') ||
    msg.includes('4003') ||
    msg.includes('quota') ||
    msg.includes('次数已用完') ||
    msg.includes('额度已用完') ||
    msg.includes('已用完')
  );
}
