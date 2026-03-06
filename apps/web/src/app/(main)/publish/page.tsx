'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { apiFetch } from '@/lib/api';
import { getUser } from '@/lib/auth';
import { Send, RefreshCw, XCircle, ExternalLink, Clock, CheckCircle2, AlertCircle, Plug, Trash2, Copy, Play, Search } from 'lucide-react';

interface Content {
  id: string;
  title: string;
  status: string;
}

interface PlatformAccount {
  id: string;
  platform: string;
  displayName: string;
  status: string;
}

interface Publication {
  id: string;
  contentTitle: string;
  contentBody?: string;
  contentHtml?: string;
  productName: string;
  platform: string;
  accountName?: string;
  accountStatus?: string;
  status: string;
  url?: string;
  retryCount: number;
  maxRetries: number;
  errorMsg?: string;
  publishedAt?: string;
  createdAt: string;
}

const PUBLISH_URLS: Record<string, string> = {
  zhihu: 'https://zhuanlan.zhihu.com/write',
  sohu: 'https://mp.sohu.com/mpfe/v3/main/new-article',
  toutiao: 'https://mp.toutiao.com/profile_v4/graphic/publish',
  xiaohongshu: 'https://creator.xiaohongshu.com/publish/publish',
  baijiahao: 'https://baijiahao.baidu.com/builder/rc/edit',
  csdn: 'https://mp.csdn.net/mp_blog/creation/editor',
};

const PLATFORM_NAMES: Record<string, string> = {
  zhihu: '知乎', sohu: '搜狐号', toutiao: '今日头条',
  xiaohongshu: '小红书', baijiahao: '百家号', csdn: 'CSDN',
};

const statusMap: Record<string, { label: string; color: string; icon: typeof Clock }> = {
  QUEUED: { label: '排队中', color: 'text-muted-foreground bg-muted', icon: Clock },
  PENDING_EXTENSION: { label: '待发布', color: 'text-foreground bg-muted', icon: Plug },
  PUBLISHING: { label: '发布中', color: 'text-foreground/80 bg-muted', icon: RefreshCw },
  SUCCESS: { label: '已发布', color: 'text-emerald-600 bg-emerald-500/10', icon: CheckCircle2 },
  FAILED: { label: '失败', color: 'text-destructive bg-destructive/10', icon: AlertCircle },
  RETRYING: { label: '重试中', color: 'text-foreground/80 bg-muted', icon: RefreshCw },
};

export default function PublishPage() {
  const router = useRouter();
  const [pubs, setPubs] = useState<Publication[]>([]);
  const [contents, setContents] = useState<Content[]>([]);
  const [accounts, setAccounts] = useState<PlatformAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [copiedId, setCopiedId] = useState('');
  const [execStep, setExecStep] = useState<Record<string, 'title' | 'body'>>({});
  const [confirmingId, setConfirmingId] = useState('');
  const [confirmUrl, setConfirmUrl] = useState('');

  const [selectedContent, setSelectedContent] = useState('');
  const [selectedPlatform, setSelectedPlatform] = useState('');
  const [selectedAccount, setSelectedAccount] = useState('');
  const [publishing, setPublishing] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [filterPlatform, setFilterPlatform] = useState('');
  const [filterStatus, setFilterStatus] = useState('');

  useEffect(() => {
    if (!getUser()) { router.replace('/login'); return; }
    loadAll();
  }, [router]);

  useEffect(() => {
    const hasActive = pubs.some((p) => ['QUEUED', 'PENDING_EXTENSION', 'PUBLISHING', 'RETRYING'].includes(p.status));
    if (!hasActive) return;
    const timer = setInterval(() => { loadPublications(); }, 5000);
    return () => clearInterval(timer);
  }, [pubs]);

  const loadAll = useCallback(async () => {
    try {
      setLoading(true);
      const [pubData, contentData, accData] = await Promise.all([
        apiFetch<Publication[]>('/publish'),
        apiFetch<Content[]>('/content'),
        apiFetch<PlatformAccount[]>('/extension/web/accounts'),
      ]);
      setPubs(pubData);
      setContents(contentData.filter((c: any) => c.status === 'CHECKED' || c.status === 'GENERATED'));
      setAccounts(accData.filter((a) => a.status === 'CONNECTED'));
    } catch {} finally {
      setLoading(false);
    }
  }, []);

  async function loadPublications() {
    try {
      const data = await apiFetch<Publication[]>('/publish');
      setPubs(data);
    } catch {}
  }

  async function handlePublish() {
    if (!selectedContent || !selectedPlatform) {
      setError('请选择内容和平台');
      return;
    }
    try {
      setPublishing(true);
      setError('');
      await apiFetch('/publish', {
        method: 'POST',
        body: {
          contentId: selectedContent,
          platform: selectedPlatform,
          accountId: selectedAccount || undefined,
        },
      });
      setSelectedContent('');
      setSelectedPlatform('');
      setSelectedAccount('');
      await loadPublications();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setPublishing(false);
    }
  }

  async function handleExec(pub: Publication) {
    const step = execStep[pub.id];

    if (!step) {
      try {
        await navigator.clipboard.writeText(pub.contentTitle);
        setCopiedId(`${pub.id}-title`);
        setTimeout(() => setCopiedId(''), 2000);
        setExecStep((prev) => ({ ...prev, [pub.id]: 'title' }));
      } catch {
        setError('剪贴板复制失败');
      }
      const url = PUBLISH_URLS[pub.platform];
      if (url) window.open(url, '_blank');
      return;
    }

    if (step === 'title') {
      const html = pub.contentHtml || '';
      const plain = pub.contentBody || '';
      try {
        if (html) {
          const blob = new Blob([html], { type: 'text/html' });
          const plainBlob = new Blob([plain], { type: 'text/plain' });
          await navigator.clipboard.write([
            new ClipboardItem({ 'text/html': blob, 'text/plain': plainBlob }),
          ]);
        } else {
          await navigator.clipboard.writeText(plain);
        }
        setCopiedId(`${pub.id}-body`);
        setTimeout(() => setCopiedId(''), 2000);
        setExecStep((prev) => ({ ...prev, [pub.id]: 'body' }));
      } catch {
        setError('剪贴板复制失败');
      }
    }
  }

  async function handleCopyManual(pub: Publication, type: 'title' | 'body') {
    try {
      if (type === 'title') {
        await navigator.clipboard.writeText(pub.contentTitle);
        setCopiedId(`${pub.id}-title`);
      } else {
        const html = pub.contentHtml || '';
        const plain = pub.contentBody || '';
        if (html) {
          await navigator.clipboard.write([
            new ClipboardItem({
              'text/html': new Blob([html], { type: 'text/html' }),
              'text/plain': new Blob([plain], { type: 'text/plain' }),
            }),
          ]);
        } else {
          await navigator.clipboard.writeText(plain);
        }
        setCopiedId(`${pub.id}-body`);
      }
      setTimeout(() => setCopiedId(''), 2000);
    } catch {
      setError('剪贴板复制失败');
    }
  }

  async function handleConfirmSubmit(id: string) {
    if (!confirmUrl.trim()) {
      setError('请填写发布后的文章链接');
      return;
    }
    try {
      try { await apiFetch(`/publish/${id}/ack`, { method: 'POST' }); } catch {}
      await apiFetch(`/publish/${id}/confirm`, { method: 'POST', body: { url: confirmUrl.trim() } });
      setExecStep((prev) => { const n = { ...prev }; delete n[id]; return n; });
      setConfirmingId('');
      setConfirmUrl('');
      await loadPublications();
    } catch (err: any) {
      setError(err.message);
    }
  }

  async function handleUpdateUrl(id: string) {
    if (!confirmUrl.trim()) {
      setError('请填写文章链接');
      return;
    }
    try {
      await apiFetch(`/publish/${id}/url`, { method: 'POST', body: { url: confirmUrl.trim() } });
      setConfirmingId('');
      setConfirmUrl('');
      await loadPublications();
    } catch (err: any) {
      setError(err.message);
    }
  }

  async function handleRetry(id: string) {
    try {
      await apiFetch(`/publish/${id}/retry`, { method: 'POST' });
      await loadPublications();
    } catch (err: any) {
      setError(err.message);
    }
  }

  async function handleCancel(id: string) {
    try {
      await apiFetch(`/publish/${id}/cancel`, { method: 'POST' });
      await loadPublications();
    } catch (err: any) {
      setError(err.message);
    }
  }

  async function handleDelete(id: string) {
    if (!confirm('确定删除此发布记录？')) return;
    try {
      await apiFetch(`/publish/${id}`, { method: 'DELETE' });
      await loadPublications();
    } catch (err: any) {
      setError(err.message);
    }
  }

  const filteredAccounts = accounts.filter((a) => a.platform === selectedPlatform);

  const filteredPubs = pubs.filter((p) => {
    if (filterPlatform && p.platform !== filterPlatform) return false;
    if (filterStatus && p.status !== filterStatus) return false;
    if (searchQuery && !p.contentTitle.toLowerCase().includes(searchQuery.toLowerCase())) return false;
    return true;
  });

  if (loading) return <div className="flex items-center justify-center min-h-[400px] text-muted-foreground">加载中...</div>;

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <h1 className="text-xl font-semibold text-foreground">发布任务</h1>

      {error && (
        <div className="p-3 rounded-md bg-destructive/10 border border-destructive/20 text-sm text-destructive">
          {error}
          <button onClick={() => setError('')} className="ml-2 underline">关闭</button>
        </div>
      )}

      {/* 新建发布 */}
      <div className="bg-card rounded-lg border border-border p-5 space-y-4">
        <h2 className="text-sm font-bold text-foreground">创建发布任务</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs text-muted-foreground mb-1">选择内容</label>
            <select
              value={selectedContent}
              onChange={(e) => setSelectedContent(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-border text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-foreground/20 bg-card"
            >
              <option value="" className="bg-card text-foreground">-- 选择已通过质检的内容 --</option>
              {contents.map((c) => (
                <option key={c.id} value={c.id} className="bg-card text-foreground">{c.title}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs text-muted-foreground mb-1">目标平台</label>
            <select
              value={selectedPlatform}
              onChange={(e) => { setSelectedPlatform(e.target.value); setSelectedAccount(''); }}
              className="w-full h-10 px-3 rounded-lg border border-border text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-foreground/20 bg-card"
            >
              <option value="" className="bg-card text-foreground">-- 选择平台 --</option>
              <option value="zhihu" className="bg-card text-foreground">知乎</option>
              <option value="sohu" className="bg-card text-foreground">搜狐号</option>
              <option value="baijiahao" className="bg-card text-foreground">百家号</option>
              <option value="toutiao" className="bg-card text-foreground">今日头条</option>
              <option value="xiaohongshu" className="bg-card text-foreground">小红书</option>
              <option value="csdn" className="bg-card text-foreground">CSDN</option>
            </select>
          </div>
          <div>
            <label className="block text-xs text-muted-foreground mb-1">发布账号</label>
            <select
              value={selectedAccount}
              onChange={(e) => setSelectedAccount(e.target.value)}
              disabled={!selectedPlatform || filteredAccounts.length === 0}
              className="w-full h-10 px-3 rounded-lg border border-border text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-foreground/20 bg-card disabled:opacity-50"
            >
              <option value="" className="bg-card text-foreground">{filteredAccounts.length === 0 ? '无可用账号' : '-- 选择账号 --'}</option>
              {filteredAccounts.map((a) => (
                <option key={a.id} value={a.id} className="bg-card text-foreground">{a.displayName}</option>
              ))}
            </select>
          </div>
        </div>
        <button
          onClick={handlePublish}
          disabled={publishing || !selectedContent || !selectedPlatform}
          className="px-6 py-2.5 bg-foreground text-background text-sm font-medium rounded-lg hover:bg-foreground/90 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center gap-2"
        >
          <Send size={14} />
          {publishing ? '提交中...' : '创建发布任务'}
        </button>
      </div>

      {/* 发布记录列表 */}
      <div className="bg-card rounded-lg border border-border overflow-hidden">
        <div className="px-5 py-3 border-b border-border flex items-center justify-between">
          <h2 className="text-sm font-bold text-foreground">发布记录</h2>
          <button onClick={loadPublications} className="text-xs text-muted-foreground hover:text-muted-foreground flex items-center gap-1">
            <RefreshCw size={12} /> 刷新
          </button>
        </div>

        {pubs.length > 0 && (
          <div className="px-5 py-3 border-b border-border flex items-center gap-3 flex-wrap">
            <div className="relative flex-1 min-w-[160px]">
              <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="搜索文章标题..."
                className="w-full h-8 pl-8 pr-3 rounded-md border border-border text-xs text-foreground bg-card focus:outline-none focus:ring-2 focus:ring-foreground/20"
              />
            </div>
            <select
              value={filterPlatform}
              onChange={(e) => setFilterPlatform(e.target.value)}
              className="h-8 px-2.5 rounded-md border border-border text-xs text-foreground bg-card focus:outline-none focus:ring-2 focus:ring-foreground/20"
            >
              <option value="" className="bg-card text-foreground">所有平台</option>
              {Object.entries(PLATFORM_NAMES).map(([k, v]) => (
                <option key={k} value={k} className="bg-card text-foreground">{v}</option>
              ))}
            </select>
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="h-8 px-2.5 rounded-md border border-border text-xs text-foreground bg-card focus:outline-none focus:ring-2 focus:ring-foreground/20"
            >
              <option value="" className="bg-card text-foreground">所有状态</option>
              <option value="PENDING_EXTENSION" className="bg-card text-foreground">待发布</option>
              <option value="PUBLISHING" className="bg-card text-foreground">发布中</option>
              <option value="SUCCESS" className="bg-card text-foreground">已发布</option>
              <option value="FAILED" className="bg-card text-foreground">失败</option>
            </select>
            {(searchQuery || filterPlatform || filterStatus) && (
              <button
                onClick={() => { setSearchQuery(''); setFilterPlatform(''); setFilterStatus(''); }}
                className="text-xs text-muted-foreground hover:text-foreground cursor-pointer"
              >
                清除筛选
              </button>
            )}
          </div>
        )}

        {filteredPubs.length === 0 ? (
          <p className="text-sm text-muted-foreground py-12 text-center">{pubs.length === 0 ? '暂无发布记录' : '没有匹配的记录'}</p>
        ) : (
          <div className="divide-y divide-gray-50">
            {filteredPubs.map((pub) => {
              const st = statusMap[pub.status] || { label: pub.status, color: 'text-muted-foreground bg-muted', icon: Clock };
              const StIcon = st.icon;
              const step = execStep[pub.id];
              return (
                <div key={pub.id} className="hover:bg-muted/50/30 transition-colors">
                  <div className="px-5 py-3.5 flex items-center justify-between gap-4">
                    <div className="flex-1 min-w-0">
                      <h3 className="text-sm font-medium text-foreground truncate">{pub.contentTitle}</h3>
                      <div className="flex items-center gap-3 mt-1 text-xs text-muted-foreground">
                        <span className="px-1.5 py-0.5 bg-muted/80 text-muted-foreground rounded text-[11px]">{PLATFORM_NAMES[pub.platform] || pub.platform}</span>
                        {pub.accountName && <span>{pub.accountName}</span>}
                        <span>{new Date(pub.createdAt).toLocaleString()}</span>
                        {pub.retryCount > 0 && <span className="text-foreground/80">重试 {pub.retryCount}/{pub.maxRetries}</span>}
                      </div>
                      {pub.errorMsg && <p className="text-[11px] text-destructive mt-1 truncate">{pub.errorMsg}</p>}
                    </div>
                    <div className="flex items-center gap-2 flex-shrink-0">
                      <span className={`inline-flex items-center gap-1 text-xs px-2 py-1 rounded-full font-medium ${st.color}`}>
                        <StIcon size={12} /> {st.label}
                      </span>

                      {['PENDING_EXTENSION', 'QUEUED', 'PUBLISHING'].includes(pub.status) && (
                        <div className="flex items-center gap-1.5">
                          <button
                            onClick={() => handleCopyManual(pub, 'title')}
                            className={`flex items-center gap-1 px-2 py-1 text-[11px] rounded border transition-colors cursor-pointer ${copiedId === `${pub.id}-title` ? 'border-emerald-400 text-emerald-600 bg-emerald-500/10' : 'border-border text-muted-foreground hover:text-foreground'}`}
                          >
                            <Copy size={10} /> {copiedId === `${pub.id}-title` ? '已复制' : '复制标题'}
                          </button>
                          <button
                            onClick={() => handleCopyManual(pub, 'body')}
                            className={`flex items-center gap-1 px-2 py-1 text-[11px] rounded border transition-colors cursor-pointer ${copiedId === `${pub.id}-body` ? 'border-emerald-400 text-emerald-600 bg-emerald-500/10' : 'border-border text-muted-foreground hover:text-foreground'}`}
                          >
                            <Copy size={10} /> {copiedId === `${pub.id}-body` ? '已复制' : '复制正文'}
                          </button>

                          <span className="w-px h-4 bg-border mx-0.5" />

                          {!step && (
                            <button
                              onClick={() => handleExec(pub)}
                              className="flex items-center gap-1 px-2.5 py-1 text-[11px] bg-indigo-500 text-white rounded hover:bg-indigo-600 transition-colors font-medium cursor-pointer"
                            >
                              <Play size={10} /> 1. 复制标题并打开
                            </button>
                          )}
                          {step === 'title' && (
                            <button
                              onClick={() => handleExec(pub)}
                              className="flex items-center gap-1 px-2.5 py-1 text-[11px] bg-emerald-500 text-white rounded hover:bg-emerald-600 transition-colors font-medium animate-pulse cursor-pointer"
                            >
                              <Copy size={10} /> 2. 复制正文
                            </button>
                          )}
                          {step === 'body' && confirmingId !== pub.id && (
                            <>
                              <button
                                onClick={() => { setConfirmingId(pub.id); setConfirmUrl(''); }}
                                className="flex items-center gap-1 px-2.5 py-1 text-[11px] bg-emerald-500 text-white rounded hover:bg-emerald-600 transition-colors font-medium cursor-pointer"
                              >
                                <CheckCircle2 size={10} /> 3. 确认已发布
                              </button>
                              <button onClick={() => handleCancel(pub.id)} className="text-[11px] text-destructive hover:underline cursor-pointer">失败</button>
                            </>
                          )}
                        </div>
                      )}

                      {pub.status === 'SUCCESS' && pub.url && confirmingId !== pub.id && (
                        <a href={pub.url} target="_blank" rel="noopener" className="flex items-center gap-1 px-3 py-1.5 text-xs bg-muted text-foreground rounded-lg hover:bg-muted/80 transition-colors font-medium">
                          <ExternalLink size={12} /> 查看原文
                        </a>
                      )}
                      {pub.status === 'SUCCESS' && !pub.url && confirmingId !== pub.id && (
                        <button
                          onClick={() => { setConfirmingId(pub.id); setConfirmUrl(''); }}
                          className="flex items-center gap-1 px-3 py-1.5 text-xs border border-amber-200 text-amber-600 rounded-lg hover:bg-muted transition-colors font-medium"
                        >
                          <ExternalLink size={12} /> 补填链接
                        </button>
                      )}
                      {pub.status === 'FAILED' && (
                        <button onClick={() => handleRetry(pub.id)} className="text-xs text-amber-600 hover:underline">重试</button>
                      )}
                      {['QUEUED', 'PENDING_EXTENSION'].includes(pub.status) && (
                        <button onClick={() => handleCancel(pub.id)} className="text-xs text-muted-foreground hover:text-destructive" title="取消任务">
                          <XCircle size={14} />
                        </button>
                      )}
                      {['FAILED', 'SUCCESS'].includes(pub.status) && (
                        <button onClick={() => handleDelete(pub.id)} className="text-muted-foreground/60 hover:text-destructive transition-colors" title="删除记录">
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                  </div>

                  {confirmingId === pub.id && (
                    <div className="px-5 pb-3.5 flex items-center gap-2">
                      <input
                        type="url"
                        value={confirmUrl}
                        onChange={(e) => setConfirmUrl(e.target.value)}
                        placeholder="粘贴已发布的文章链接（必填）"
                        className="flex-1 h-9 px-3 rounded-lg border border-border text-sm focus:outline-none focus:ring-2 focus:ring-green-200"
                        autoFocus
                        onKeyDown={(e) => { if (e.key === 'Enter') (pub.status === 'SUCCESS' ? handleUpdateUrl(pub.id) : handleConfirmSubmit(pub.id)); }}
                      />
                      <button
                        onClick={() => pub.status === 'SUCCESS' ? handleUpdateUrl(pub.id) : handleConfirmSubmit(pub.id)}
                        className="px-4 h-9 text-xs bg-emerald-500 text-white rounded-lg hover:bg-green-600 transition-colors font-medium"
                      >
                        确认
                      </button>
                      <button
                        onClick={() => setConfirmingId('')}
                        className="px-3 h-9 text-xs text-muted-foreground hover:text-muted-foreground"
                      >
                        取消
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
