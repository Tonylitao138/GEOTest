'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Beaker, Search, CheckCircle2, Play, Lock, AlertCircle } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { getUser } from '@/lib/auth';
import { UpgradeModal, isQuotaError } from '@/components/ui/upgrade-modal';

interface Product {
  id: string;
  name: string;
}

interface QuotaInfo {
  used: number;
  limit: number;
  remaining: number;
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
  const [error, setError] = useState('');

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
    setError('');
    try {
      const seedKeywords = keyword.split(/[,，、\s]+/).map(s => s.trim()).filter(Boolean);
      const res = await apiFetch<{ jobId: string }>('/keywords/distill', {
        method: 'POST',
        body: { productId: selectedProduct, seedKeywords },
      });
      sessionStorage.setItem(`distill_job_${selectedProduct}`, res.jobId);
      router.push(`/keywords/${selectedProduct}`);
    } catch (err: any) {
      const msg = err.message || '';
      if (isQuotaError(msg)) {
        setShowUpgrade(true);
      } else {
        setError(msg || '启动蒸馏任务失败，请稍后重试');
      }
      setDistilling(false);
    }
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

            {error && (
              <div className="flex items-center gap-2 p-3 rounded-lg bg-destructive/10 border border-destructive/20 text-sm text-destructive">
                <AlertCircle size={14} className="flex-shrink-0" />
                {error}
              </div>
            )}

            <div className="pt-4">
              <button
                onClick={handleDistill}
                disabled={distilling || !keyword.trim() || !selectedProduct}
                className="w-full h-12 flex items-center justify-center gap-2 bg-primary text-background rounded-lg font-medium hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed transition-all shadow-sm shadow-primary/20"
              >
                {distilling ? (
                  <>
                    <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    <span>提交中，即将跳转...</span>
                  </>
                ) : (
                  <>
                    <Play size={18} />
                    <span>开始蒸馏</span>
                  </>
                )}
              </button>
              <p className="text-xs text-muted-foreground text-center mt-2">提交后自动跳转到蒸馏结果页，AI 在后台处理（约 1-3 分钟）</p>
            </div>
          </div>
        </div>

        {isQuotaExhausted && (
          <div className="bg-gradient-to-r from-muted/50 to-muted/50 border border-border rounded-lg p-6 flex items-center justify-between gap-4">
            <div>
              <h3 className="font-semibold text-foreground mb-1">解锁更多蒸馏次数</h3>
              <p className="text-sm text-muted-foreground">升级套餐，每月可蒸馏 10~150 次，批量生成高质量 GEO 内容</p>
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
