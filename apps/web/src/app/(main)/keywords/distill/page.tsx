'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Beaker, Search, CheckCircle2, Play, Lock, X, Zap } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { getUser } from '@/lib/auth';

interface Product {
  id: string;
  name: string;
}

interface QuotaInfo {
  used: number;
  limit: number;
  remaining: number;
}

function UpgradeModal({ onClose }: { onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} />
      <div className="relative bg-card rounded-lg shadow-2xl w-full max-w-md p-8 text-center">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 w-8 h-8 flex items-center justify-center rounded-lg text-muted-foreground hover:text-muted-foreground hover:bg-muted/80 transition-colors cursor-pointer"
        >
          <X size={16} />
        </button>
        <div className="w-14 h-14 rounded-lg bg-muted flex items-center justify-center mx-auto mb-5">
          <Lock size={24} className="text-foreground" />
        </div>
        <h2 className="text-xl font-bold text-foreground mb-2">需要升级才能继续</h2>
        <p className="text-sm text-muted-foreground mb-6 leading-relaxed">
          注册体验版仅提供 1 次关键词蒸馏。<br />
          升级基础版，解锁更多蒸馏次数和完整 GEO 功能。
        </p>
        <div className="space-y-3 text-left mb-6">
          {[
            '基础版 ¥99/月：每月蒸馏 5 次，生成文章 10 篇',
            'Plus ¥199/月：每月蒸馏 50 次，生成文章 100 篇',
            'Pro ¥299/月：每月蒸馏 200 次，生成文章 300 篇',
          ].map((item) => (
            <div key={item} className="flex items-center gap-2.5 text-sm text-muted-foreground">
              <Zap size={14} className="text-foreground/80 flex-shrink-0" />
              {item}
            </div>
          ))}
        </div>
        <button
          onClick={onClose}
          className="w-full py-3 bg-foreground text-background text-sm font-semibold rounded-lg hover:bg-foreground text-background transition-colors cursor-pointer"
        >
          查看升级方案
        </button>
        <button
          onClick={onClose}
          className="mt-3 text-xs text-muted-foreground hover:text-muted-foreground transition-colors cursor-pointer"
        >
          暂不升级
        </button>
      </div>
    </div>
  );
}

export default function KeywordDistillPage() {
  const router = useRouter();
  const [keyword, setKeyword] = useState('');
  const [distilling, setDistilling] = useState(false);
  const [products, setProducts] = useState<Product[]>([]);
  const [selectedProduct, setSelectedProduct] = useState('');
  const [loading, setLoading] = useState(true);
  const [quota, setQuota] = useState<QuotaInfo | null>(null);
  const [showUpgrade, setShowUpgrade] = useState(false);

  const user = getUser();
  const isFree = user?.planType === 'FREE';

  useEffect(() => {
    if (!getUser()) { router.replace('/login'); return; }
    loadProducts();
    loadQuota();
  }, [router]);

  async function loadProducts() {
    try {
      const data = await apiFetch<Product[]>('/company/products');
      setProducts(data || []);
      if (data && data.length > 0) setSelectedProduct(data[0].id);
    } catch {
    } finally {
      setLoading(false);
    }
  }

  async function loadQuota() {
    try {
      const data = await apiFetch<{ usage: { distills: QuotaInfo } }>('/subscription');
      setQuota(data.usage.distills);
    } catch {}
  }

  const handleDistill = async () => {
    if (!keyword.trim() || !selectedProduct) return;

    if (isFree && quota && quota.remaining <= 0) {
      setShowUpgrade(true);
      return;
    }

    setDistilling(true);
    setTimeout(() => {
      setDistilling(false);
      router.push(`/keywords/${selectedProduct}`);
    }, 2000);
  };

  const isQuotaExhausted = isFree && quota !== null && quota.remaining <= 0;

  return (
    <>
      {showUpgrade && <UpgradeModal onClose={() => setShowUpgrade(false)} />}

      <div className="max-w-4xl mx-auto space-y-8">
        <div className="text-center py-8">
          <div className="w-16 h-16 bg-primary/10 text-primary rounded-lg flex items-center justify-center mx-auto mb-4">
            <Beaker size={32} />
          </div>
          <h1 className="text-2xl font-bold text-foreground mb-2">需要优化的关键词</h1>
          <p className="text-muted-foreground">输入目标关键词，AI将分析并生成用户真实搜索的相关话题，为文章创作提供精准方向</p>

          {isFree && quota !== null && (
            <div className={`inline-flex items-center gap-2 mt-4 px-4 py-2 rounded-full text-sm font-medium ${
              isQuotaExhausted
                ? 'bg-destructive/10 text-destructive border border-destructive/20'
                : 'bg-muted text-foreground border border-border'
            }`}>
              {isQuotaExhausted ? (
                <><Lock size={14} /> 免费体验次数已用完，请升级套餐</>
              ) : (
                <><Beaker size={14} /> 免费体验：还剩 {quota.remaining}/{quota.limit} 次蒸馏</>
              )}
            </div>
          )}
        </div>

        <div className={`bg-card rounded-lg shadow-sm border p-8 ${isQuotaExhausted ? 'border-destructive/20 opacity-60 pointer-events-none select-none' : 'border-border'}`}>
          <div className="space-y-6">
            <div>
              <label className="block text-sm font-medium text-foreground mb-2">选择关联产品/服务</label>
              {loading ? (
                <div className="animate-pulse h-10 bg-muted/80 rounded-lg" />
              ) : products.length > 0 ? (
                <select
                  value={selectedProduct}
                  onChange={(e) => setSelectedProduct(e.target.value)}
                  className="w-full h-11 px-4 rounded-lg border border-border bg-card text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
                >
                  {products.map(p => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              ) : (
                <div className="p-4 rounded-lg bg-orange-50 text-orange-600 text-sm border border-orange-100 flex items-center justify-between">
                  <span>您还没有添加产品/服务，请先在企业画像中添加。</span>
                  <button onClick={() => router.push('/company')} className="font-medium underline">去添加</button>
                </div>
              )}
            </div>

            <div>
              <label className="block text-sm font-medium text-foreground mb-2">输入核心关键词</label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                  <Search size={18} className="text-muted-foreground" />
                </div>
                <input
                  type="text"
                  value={keyword}
                  onChange={(e) => setKeyword(e.target.value)}
                  placeholder="例如：英国留学、Python培训、ERP系统..."
                  className="w-full h-12 pl-11 pr-4 rounded-lg border border-border bg-muted/50 text-base focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
                  onKeyDown={(e) => e.key === 'Enter' && handleDistill()}
                />
              </div>
              <p className="text-xs text-muted-foreground mt-2 flex items-center gap-1">
                <CheckCircle2 size={12} className="text-emerald-500" />
                建议输入您核心业务的精准词汇，越具体效果越好
              </p>
            </div>

            <div className="pt-4">
              <button
                onClick={handleDistill}
                disabled={distilling || !keyword.trim() || !selectedProduct}
                className="w-full h-12 flex items-center justify-center gap-2 bg-primary text-background rounded-lg font-medium hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed transition-all shadow-sm shadow-primary/20"
              >
                {distilling ? (
                  <>
                    <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    <span>AI分析中 (预计需要10-30秒)...</span>
                  </>
                ) : (
                  <>
                    <Play size={18} />
                    <span>开始优化</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        {isQuotaExhausted && (
          <div className="bg-gradient-to-r from-muted/50 to-muted/50 border border-border rounded-lg p-6 flex items-center justify-between gap-4">
            <div>
              <h3 className="font-semibold text-foreground mb-1">解锁更多蒸馏次数</h3>
              <p className="text-sm text-muted-foreground">升级套餐，每月可蒸馏 50~300 个关键词，批量生成高质量 GEO 内容</p>
            </div>
            <button
              onClick={() => setShowUpgrade(true)}
              className="flex-shrink-0 px-5 py-2.5 bg-foreground text-background text-sm font-semibold rounded-lg hover:bg-foreground text-background transition-colors cursor-pointer whitespace-nowrap"
            >
              立即升级
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-4">
          {[
            { step: '1', title: '输入核心词', desc: '输入代表您核心业务的行业大词' },
            { step: '2', title: 'AI深度分析', desc: '系统自动挖掘用户的真实搜索意图' },
            { step: '3', title: '获取长尾话题', desc: '生成高转化率的长尾关键词话题树' },
          ].map((item, idx) => (
            <div key={idx} className="flex items-start gap-4">
              <div className="w-8 h-8 rounded-full bg-primary/10 text-primary flex items-center justify-center font-bold flex-shrink-0">
                {item.step}
              </div>
              <div>
                <h4 className="text-sm font-semibold text-foreground mb-1">{item.title}</h4>
                <p className="text-xs text-muted-foreground">{item.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
