'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { apiFetch } from '@/lib/api';
import { getUser } from '@/lib/auth';
import {
  Send, RefreshCw, XCircle, ExternalLink, Clock, CheckCircle2,
  AlertCircle, Plug, Trash2, Copy, Play, Search, Zap, AlertTriangle,
} from 'lucide-react';
import { UpgradeModal, isQuotaError } from '@/components/ui/upgrade-modal';

const PUBLISH_UPGRADE_PLANS = [
  '基础版 ¥399/月：每月发布 60 次',
  '专业版 ¥999/月：每月发布 180 次',
  '旗舰版 ¥2,999/月：每月发布 900 次',
];

interface Content { id: string; title: string; status: string; }
interface PlatformAccount { id: string; platform: string; displayName: string; status: string; }
interface Publication {
  id: string; contentTitle: string; contentBody?: string; contentHtml?: string;
  productName: string; platform: string; accountName?: string; accountStatus?: string;
  status: string; url?: string; retryCount: number; maxRetries: number;
  errorMsg?: string; publishedAt?: string; createdAt: string;
}
interface ExtensionStatus { connected: boolean; online?: boolean; lastSeen?: string; }

const PLATFORMS = [
  { id: 'zhihu', label: '知乎' },
  { id: 'sohu', label: '搜狐号' },
  { id: 'toutiao', label: '今日头条' },
  { id: 'xiaohongshu', label: '小红书' },
  { id: 'baijiahao', label: '百家号' },
  { id: 'csdn', label: 'CSDN' },
];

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

  // 数据状态
  const [pubs, setPubs] = useState<Publication[]>([]);
  const [contents, setContents] = useState<Content[]>([]);
  const [accounts, setAccounts] = useState<PlatformAccount[]>([]);
  const [extensionStatus, setExtensionStatus] = useState<ExtensionStatus>({ connected: false });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showUpgrade, setShowUpgrade] = useState(false);

  // 新建发布
  const [selectedContent, setSelectedContent] = useState('');
  const [selectedPlatforms, setSelectedPlatforms] = useState<string[]>([]);
  const [publishing, setPublishing] = useState(false);

  // 记录操作
  const [copiedId, setCopiedId] = useState('');
  const [execStep, setExecStep] = useState<Record<string, 'title' | 'body'>>({});
  const [confirmingId, setConfirmingId] = useState('');
  const [confirmUrl, setConfirmUrl] = useState('');

  // 筛选
  const [searchQuery, setSearchQuery] = useState('');
  const [filterPlatform, setFilterPlatform] = useState('');
  const [filterStatus, setFilterStatus] = useState('');

  useEffect(() => {
    if (!getUser()) { router.replace('/login'); return; }
    loadAll();
  }, [router]);

  // 活跃任务轮询
  useEffect(() => {
    const hasActive = pubs.some((p) => ['QUEUED', 'PENDING_EXTENSION', 'PUBLISHING', 'RETRYING'].includes(p.status));
    if (!hasActive) return;
    const timer = setInterval(() => loadPublications(), 5000);
    return () => clearInterval(timer);
  }, [pubs]);

  const loadAll = useCallback(async () => {
    try {
      setLoading(true);
      const [pubData, contentData, accData, extStatus] = await Promise.all([
        apiFetch<Publication[]>('/publish'),
        apiFetch<Content[]>('/content'),
        apiFetch<PlatformAccount[]>('/extension/web/accounts'),
        apiFetch<ExtensionStatus>('/extension/web/status').catch(() => ({ connected: false })),
      ]);
      setPubs(pubData);
      setContents(contentData.filter((c: any) => c.status === 'CHECKED' || c.status === 'GENERATED'));
      setAccounts(accData.filter((a) => a.status === 'CONNECTED'));
      setExtensionStatus(extStatus);
    } catch {} finally {
      setLoading(false);
    }
  }, []);

  async function loadPublications() {
    try { setPubs(await apiFetch<Publication[]>('/publish')); } catch {}
  }

  function togglePlatform(id: string) {
    setSelectedPlatforms((prev) =>
      prev.includes(id) ? prev.filter((p) => p !== id) : [...prev, id]
    );
  }

  // 为每个平台分别创建发布任务
  async function handlePublish(mode: 'auto' | 'manual') {
    if (!selectedContent || selectedPlatforms.length === 0) {
      setError('请选择文章和至少一个平台');
      return;
    }
    setPublishing(true);
    setError('');
    try {
      for (const platform of selectedPlatforms) {
        const acc = accounts.find((a) => a.platform === platform);
        await apiFetch('/publish', {
          method: 'POST',
          body: { contentId: selectedContent, platform, accountId: acc?.id },
        });
      }
      setSelectedContent('');
      setSelectedPlatforms([]);
      await loadPublications();
    } catch (err: any) {
      const msg = err.message || '';
      if (isQuotaError(msg)) {
        setShowUpgrade(true);
      } else {
        setError(msg);
      }
    } finally {
      setPublishing(false);
    }
  }

  async function handleExec(pub: Publication) {
    const step = execStep[pub.id];
    if (!step) {
      try { await navigator.clipboard.writeText(pub.contentTitle); } catch {}
      setCopiedId(`${pub.id}-title`);
      setTimeout(() => setCopiedId(''), 2000);
      setExecStep((prev) => ({ ...prev, [pub.id]: 'title' }));
      const url = PUBLISH_URLS[pub.platform];
      if (url) window.open(url, '_blank');
      return;
    }
    if (step === 'title') {
      const html = pub.contentHtml || '';
      const plain = pub.contentBody || '';
      try {
        if (html) {
          await navigator.clipboard.write([
            new ClipboardItem({ 'text/html': new Blob([html], { type: 'text/html' }), 'text/plain': new Blob([plain], { type: 'text/plain' }) }),
          ]);
        } else {
          await navigator.clipboard.writeText(plain);
        }
      } catch {}
      setCopiedId(`${pub.id}-body`);
      setTimeout(() => setCopiedId(''), 2000);
      setExecStep((prev) => ({ ...prev, [pub.id]: 'body' }));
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
            new ClipboardItem({ 'text/html': new Blob([html], { type: 'text/html' }), 'text/plain': new Blob([plain], { type: 'text/plain' }) }),
          ]);
        } else {
          await navigator.clipboard.writeText(plain);
        }
        setCopiedId(`${pub.id}-body`);
      }
      setTimeout(() => setCopiedId(''), 2000);
    } catch { setError('剪贴板复制失败'); }
  }

  async function handleConfirmSubmit(id: string) {
    if (!confirmUrl.trim()) { setError('请填写发布后的文章链接'); return; }
    try {
      try { await apiFetch(`/publish/${id}/ack`, { method: 'POST' }); } catch {}
      await apiFetch(`/publish/${id}/confirm`, { method: 'POST', body: { url: confirmUrl.trim() } });
      setExecStep((prev) => { const n = { ...prev }; delete n[id]; return n; });
      setConfirmingId(''); setConfirmUrl('');
      await loadPublications();
    } catch (err: any) { setError(err.message); }
  }

  async function handleUpdateUrl(id: string) {
    if (!confirmUrl.trim()) { setError('请填写文章链接'); return; }
    try {
      await apiFetch(`/publish/${id}/url`, { method: 'POST', body: { url: confirmUrl.trim() } });
      setConfirmingId(''); setConfirmUrl('');
      await loadPublications();
    } catch (err: any) { setError(err.message); }
  }

  async function handleRetry(id: string) {
    try { await apiFetch(`/publish/${id}/retry`, { method: 'POST' }); await loadPublications(); } catch (err: any) { setError(err.message); }
  }

  async function handleCancel(id: string) {
    try { await apiFetch(`/publish/${id}/cancel`, { method: 'POST' }); await loadPublications(); } catch (err: any) { setError(err.message); }
  }

  async function handleDelete(id: string) {
    if (!confirm('确定删除此发布记录？')) return;
    try { await apiFetch(`/publish/${id}`, { method: 'DELETE' }); await loadPublications(); } catch (err: any) { setError(err.message); }
  }

  const filteredPubs = pubs.filter((p) => {
    if (filterPlatform && p.platform !== filterPlatform) return false;
    if (filterStatus && p.status !== filterStatus) return false;
    if (searchQuery && !p.contentTitle.toLowerCase().includes(searchQuery.toLowerCase())) return false;
    return true;
  });

  if (loading) return <div className="flex items-center justify-center min-h-[400px] text-muted-foreground">加载中...</div>;

  const pluginOnline = extensionStatus.online;
  const pluginConnected = extensionStatus.connected;

  return (
    <div className="space-y-5 max-w-5xl mx-auto">
      {showUpgrade && (
        <UpgradeModal
          onClose={() => setShowUpgrade(false)}
          title="免费发布次数已用完"
          description="免费版每月仅提供 2 次内容发布，升级后每月可发布 60–900 次，支持全平台多账号分发。"
          plans={PUBLISH_UPGRADE_PLANS}
        />
      )}
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-bold text-foreground">发布管理</h1>
        <button onClick={loadAll} className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1 cursor-pointer">
          <RefreshCw size={12} /> 刷新
        </button>
      </div>

      {/* ── 插件状态栏（醒目提示） ── */}
      {!pluginOnline && (
        <div className={`flex items-start gap-3 p-4 rounded-lg border ${
          pluginConnected
            ? 'bg-amber-500/10 border-amber-500/30'
            : 'bg-destructive/10 border-destructive/30'
        }`}>
          <AlertTriangle size={18} className={`flex-shrink-0 mt-0.5 ${pluginConnected ? 'text-amber-500' : 'text-destructive'}`} />
          <div className="flex-1 min-w-0">
            <p className={`text-sm font-semibold ${pluginConnected ? 'text-amber-700' : 'text-destructive'}`}>
              {pluginConnected ? '插件已配对但当前不在线' : '⚠️ 发布前必须安装浏览器插件'}
            </p>
            <p className="text-xs text-muted-foreground mt-0.5">
              {pluginConnected
                ? '一键自动发布需要插件在线运行。请打开 Chrome 并确保插件正常运行。半自动发布（手动粘贴）不受影响。'
                : '插件负责自动填充内容并执行发布，没有插件只能使用半自动（手动复制粘贴）方式。请先完成插件安装和配对。'}
            </p>
          </div>
          <Link
            href="/publish/accounts"
            className="flex-shrink-0 px-3 py-1.5 text-xs font-medium bg-foreground text-background rounded-lg hover:bg-foreground/90 transition-colors"
          >
            {pluginConnected ? '查看状态' : '去安装插件 →'}
          </Link>
        </div>
      )}

      {pluginOnline && (
        <div className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/20">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse flex-shrink-0" />
          <p className="text-xs text-emerald-700 font-medium flex-1">插件已在线，支持一键自动发布</p>
          <Link href="/publish/accounts" className="text-xs text-emerald-600 hover:underline">管理账号</Link>
        </div>
      )}

      {error && (
        <div className="p-3 rounded-lg bg-destructive/10 border border-destructive/20 text-sm text-destructive flex items-center gap-2">
          <AlertCircle size={14} className="flex-shrink-0" />
          <span className="flex-1">{error}</span>
          <button onClick={() => setError('')} className="text-xs underline cursor-pointer">关闭</button>
        </div>
      )}

      {/* ── 发布操作区 ── */}
      <div className="bg-card rounded-lg border border-border p-5 space-y-4">
        <h2 className="text-sm font-semibold text-foreground">选择文章和发布平台</h2>

        {/* 选择文章 */}
        <div>
          <label className="block text-xs text-muted-foreground mb-1.5">选择文章</label>
          {contents.length === 0 ? (
            <p className="text-sm text-muted-foreground">暂无可发布文章，请先在「文章管理」中生成文章。</p>
          ) : (
            <select
              value={selectedContent}
              onChange={(e) => setSelectedContent(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-border text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-foreground/20 bg-card cursor-pointer"
            >
              <option value="" className="bg-card text-foreground">-- 选择文章 --</option>
              {contents.map((c) => (
                <option key={c.id} value={c.id} className="bg-card text-foreground">{c.title}</option>
              ))}
            </select>
          )}
        </div>

        {/* 选择平台（多选） */}
        <div>
          <label className="block text-xs text-muted-foreground mb-1.5">
            选择发布平台
            <span className="ml-1 text-muted-foreground/60">（可多选，每个平台创建独立任务）</span>
          </label>
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
            {PLATFORMS.map((p) => {
              const selected = selectedPlatforms.includes(p.id);
              const hasAccount = accounts.some((a) => a.platform === p.id);
              return (
                <button
                  key={p.id}
                  onClick={() => togglePlatform(p.id)}
                  className={`relative px-3 py-2 rounded-lg border text-xs font-medium transition-all cursor-pointer ${
                    selected
                      ? 'border-foreground bg-foreground text-background'
                      : 'border-border text-foreground hover:border-foreground/40 hover:bg-muted/40'
                  }`}
                >
                  {p.label}
                  {hasAccount && (
                    <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-emerald-500 border border-card" title="已关联账号" />
                  )}
                </button>
              );
            })}
          </div>
          <p className="text-[11px] text-muted-foreground mt-1.5">绿点 = 已关联账号，插件可自动发布；无绿点的平台仅支持半自动</p>
        </div>

        {/* 操作按钮 */}
        <div className="flex items-center gap-3 pt-1">
          <button
            onClick={() => handlePublish('auto')}
            disabled={publishing || !selectedContent || selectedPlatforms.length === 0}
            className="flex items-center gap-2 px-5 py-2.5 rounded-lg bg-indigo-500 text-white text-sm font-medium hover:bg-indigo-600 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            <Zap size={14} />
            {publishing ? '提交中...' : '一键自动发布'}
          </button>
          <button
            onClick={() => handlePublish('manual')}
            disabled={publishing || !selectedContent || selectedPlatforms.length === 0}
            className="flex items-center gap-2 px-5 py-2.5 rounded-lg border border-border text-foreground text-sm font-medium hover:bg-muted/50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            <Send size={14} />
            {publishing ? '提交中...' : '半自动发布'}
          </button>
          <p className="text-xs text-muted-foreground hidden sm:block">
            {pluginOnline ? '自动：插件自动填写并发布｜半自动：手动复制粘贴到平台' : '插件不在线，只能使用半自动'}
          </p>
        </div>
      </div>

      {/* ── 发布记录 ── */}
      <div className="bg-card rounded-lg border border-border overflow-hidden">
        <div className="px-5 py-3 border-b border-border flex items-center justify-between">
          <h2 className="text-sm font-semibold text-foreground">发布记录</h2>
          <span className="text-xs text-muted-foreground">{pubs.length} 条</span>
        </div>

        {pubs.length > 0 && (
          <div className="px-5 py-3 border-b border-border flex items-center gap-3 flex-wrap">
            <div className="relative flex-1 min-w-[160px]">
              <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="搜索文章标题..."
                className="w-full h-8 pl-8 pr-3 rounded-md border border-border text-xs bg-card focus:outline-none focus:ring-2 focus:ring-foreground/20"
              />
            </div>
            <select value={filterPlatform} onChange={(e) => setFilterPlatform(e.target.value)}
              className="h-8 px-2.5 rounded-md border border-border text-xs bg-card focus:outline-none">
              <option value="">所有平台</option>
              {Object.entries(PLATFORM_NAMES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
            <select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)}
              className="h-8 px-2.5 rounded-md border border-border text-xs bg-card focus:outline-none">
              <option value="">所有状态</option>
              <option value="PENDING_EXTENSION">待发布</option>
              <option value="PUBLISHING">发布中</option>
              <option value="SUCCESS">已发布</option>
              <option value="FAILED">失败</option>
            </select>
            {(searchQuery || filterPlatform || filterStatus) && (
              <button onClick={() => { setSearchQuery(''); setFilterPlatform(''); setFilterStatus(''); }}
                className="text-xs text-muted-foreground hover:text-foreground cursor-pointer">清除</button>
            )}
          </div>
        )}

        {filteredPubs.length === 0 ? (
          <p className="text-sm text-muted-foreground py-12 text-center">
            {pubs.length === 0 ? '暂无发布记录' : '没有匹配的记录'}
          </p>
        ) : (
          <div className="divide-y divide-border">
            {filteredPubs.map((pub) => {
              const st = statusMap[pub.status] || { label: pub.status, color: 'text-muted-foreground bg-muted', icon: Clock };
              const StIcon = st.icon;
              const step = execStep[pub.id];
              const pendingTooLong = pub.status === 'PENDING_EXTENSION' &&
                Date.now() - new Date(pub.createdAt).getTime() > 3 * 60 * 1000;
              return (
                <div key={pub.id} className="hover:bg-muted/20 transition-colors">
                  <div className="px-5 py-3.5 flex items-center justify-between gap-4">
                    <div className="flex-1 min-w-0">
                      <h3 className="text-sm font-medium text-foreground truncate">{pub.contentTitle}</h3>
                      <div className="flex items-center gap-3 mt-1 text-xs text-muted-foreground">
                        <span className="px-1.5 py-0.5 bg-muted rounded text-[11px]">{PLATFORM_NAMES[pub.platform] || pub.platform}</span>
                        {pub.accountName && <span>{pub.accountName}</span>}
                        <span>{new Date(pub.createdAt).toLocaleString()}</span>
                        {pub.retryCount > 0 && <span>重试 {pub.retryCount}/{pub.maxRetries}</span>}
                      </div>
                      {pub.errorMsg && (
                        <p className="text-[11px] text-destructive mt-1 break-words whitespace-normal leading-relaxed">
                          {pub.errorMsg}
                          {pub.retryCount >= pub.maxRetries && (
                            <span className="ml-1 text-muted-foreground">（重试已达上限，请手动复制粘贴发布）</span>
                          )}
                        </p>
                      )}
                      {pendingTooLong && (
                        <p className="text-[11px] text-amber-600 mt-1">
                          等待超过 3 分钟——请确认浏览器已打开且插件正在运行，或切换为半自动手动发布。
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-2 flex-shrink-0">
                      <span className={`inline-flex items-center gap-1 text-xs px-2 py-1 rounded-full font-medium ${st.color}`}>
                        <StIcon size={11} className={pub.status === 'PUBLISHING' || pub.status === 'RETRYING' ? 'animate-spin' : ''} />
                        {st.label}
                      </span>

                      {/* 半自动操作 */}
                      {['PENDING_EXTENSION', 'QUEUED', 'PUBLISHING'].includes(pub.status) && confirmingId !== pub.id && (
                        <div className="flex items-center gap-1.5">
                          <button onClick={() => handleCopyManual(pub, 'title')}
                            className={`flex items-center gap-1 px-2 py-1 text-[11px] rounded border transition-colors cursor-pointer ${copiedId === `${pub.id}-title` ? 'border-emerald-400 text-emerald-600 bg-emerald-500/10' : 'border-border text-muted-foreground hover:text-foreground'}`}>
                            <Copy size={10} /> {copiedId === `${pub.id}-title` ? '已复制' : '复制标题'}
                          </button>
                          <button onClick={() => handleCopyManual(pub, 'body')}
                            className={`flex items-center gap-1 px-2 py-1 text-[11px] rounded border transition-colors cursor-pointer ${copiedId === `${pub.id}-body` ? 'border-emerald-400 text-emerald-600 bg-emerald-500/10' : 'border-border text-muted-foreground hover:text-foreground'}`}>
                            <Copy size={10} /> {copiedId === `${pub.id}-body` ? '已复制' : '复制正文'}
                          </button>
                          <span className="w-px h-4 bg-border mx-0.5" />
                          {/* 已发布就直接确认，否则引导打开平台 */}
                          {pub.status === 'PUBLISHING' ? (
                            <button onClick={() => { setConfirmingId(pub.id); setConfirmUrl(''); }}
                              className="flex items-center gap-1 px-2.5 py-1 text-[11px] bg-emerald-500 text-white rounded hover:bg-emerald-600 transition-colors font-medium cursor-pointer">
                              <CheckCircle2 size={10} /> 已发布，填写链接
                            </button>
                          ) : (
                            <>
                              {!step && (
                                <button onClick={() => handleExec(pub)}
                                  className="flex items-center gap-1 px-2.5 py-1 text-[11px] bg-indigo-500 text-white rounded hover:bg-indigo-600 transition-colors font-medium cursor-pointer">
                                  <Play size={10} /> 打开平台
                                </button>
                              )}
                              {step === 'title' && (
                                <button onClick={() => handleExec(pub)}
                                  className="flex items-center gap-1 px-2.5 py-1 text-[11px] bg-emerald-500 text-white rounded hover:bg-emerald-600 transition-colors font-medium animate-pulse cursor-pointer">
                                  <Copy size={10} /> 复制正文
                                </button>
                              )}
                              {(step === 'body' || step === 'title') && (
                                <button onClick={() => { setConfirmingId(pub.id); setConfirmUrl(''); }}
                                  className="flex items-center gap-1 px-2.5 py-1 text-[11px] bg-emerald-500 text-white rounded hover:bg-emerald-600 transition-colors font-medium cursor-pointer">
                                  <CheckCircle2 size={10} /> 确认已发布
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      )}

                      {pub.status === 'SUCCESS' && pub.url && confirmingId !== pub.id && (
                        <a href={pub.url} target="_blank" rel="noopener"
                          className="flex items-center gap-1 px-3 py-1.5 text-xs bg-muted text-foreground rounded-lg hover:bg-muted/80 transition-colors font-medium">
                          <ExternalLink size={12} /> 查看原文
                        </a>
                      )}
                      {pub.status === 'SUCCESS' && !pub.url && confirmingId !== pub.id && (
                        <button onClick={() => { setConfirmingId(pub.id); setConfirmUrl(''); }}
                          className="flex items-center gap-1 px-3 py-1.5 text-xs border border-amber-200 text-amber-600 rounded-lg hover:bg-muted transition-colors font-medium">
                          <ExternalLink size={12} /> 补填链接
                        </button>
                      )}
                      {pub.status === 'FAILED' && pub.retryCount < pub.maxRetries && (
                        <button onClick={() => handleRetry(pub.id)} className="text-xs text-amber-600 hover:underline cursor-pointer">重试</button>
                      )}
                      {pub.status === 'FAILED' && pub.retryCount >= pub.maxRetries && (
                        <button
                          onClick={() => handleCopyManual(pub, 'body')}
                          className="flex items-center gap-1 px-2.5 py-1 text-[11px] border border-amber-200 text-amber-600 rounded hover:bg-amber-50 transition-colors cursor-pointer"
                        >
                          <Copy size={10} /> 手动发布
                        </button>
                      )}
                      {/* 所有非终态（含 PUBLISHING）均可强制取消 */}
                      {['QUEUED', 'PENDING_EXTENSION', 'PUBLISHING', 'RETRYING'].includes(pub.status) && (
                        <button onClick={() => handleCancel(pub.id)} className="text-muted-foreground/60 hover:text-destructive transition-colors cursor-pointer" title="取消任务">
                          <XCircle size={14} />
                        </button>
                      )}
                      {/* 所有状态均可删除记录 */}
                      <button onClick={() => handleDelete(pub.id)} className="text-muted-foreground/60 hover:text-destructive transition-colors cursor-pointer" title="删除记录">
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>

                  {/* 确认发布弹出行 */}
                  {confirmingId === pub.id && (
                    <div className="px-5 pb-3.5 flex items-center gap-2">
                      <input
                        type="url"
                        value={confirmUrl}
                        onChange={(e) => setConfirmUrl(e.target.value)}
                        placeholder="粘贴已发布的文章链接（必填）"
                        className="flex-1 h-9 px-3 rounded-lg border border-border text-sm focus:outline-none focus:ring-2 focus:ring-foreground/20 bg-card"
                        autoFocus
                        onKeyDown={(e) => { if (e.key === 'Enter') pub.status === 'SUCCESS' ? handleUpdateUrl(pub.id) : handleConfirmSubmit(pub.id); }}
                      />
                      <button onClick={() => pub.status === 'SUCCESS' ? handleUpdateUrl(pub.id) : handleConfirmSubmit(pub.id)}
                        className="px-4 h-9 text-xs bg-emerald-500 text-white rounded-lg hover:bg-emerald-600 transition-colors font-medium cursor-pointer">确认</button>
                      <button onClick={() => setConfirmingId('')}
                        className="px-3 h-9 text-xs text-muted-foreground hover:text-foreground cursor-pointer">取消</button>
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
