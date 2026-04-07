'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { Globe, CheckCircle, AlertCircle, ExternalLink, Plus, Trash2, RefreshCw, Plug, Download, ChevronRight } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { getUser } from '@/lib/auth';

interface PlatformAccount {
  id: string;
  platform: string;
  displayName: string;
  username?: string;
  avatarUrl?: string;
  profileUrl?: string;
  status: 'PENDING' | 'CONNECTED' | 'EXPIRED' | 'BANNED';
  healthStatus: string;
  lastUsedAt?: string;
}

interface ExtensionStatus {
  connected: boolean;
  online?: boolean;
  lastSeen?: string;
}

const PLATFORM_GROUPS = [
  {
    label: '全模型高权重（优先投放）',
    hint: '以下平台被多个AI模型高权重收录',
    platforms: [
      { id: 'zhihu', name: '知乎', description: '高质量问答社区，多模型通用高权重', llmTags: ['通义千问', '智谱清言', 'Kimi', 'DeepSeek'], loginUrl: 'https://www.zhihu.com/signin' },
      { id: 'sohu', name: '搜狐号', description: '传统权威媒体，多模型补充源', llmTags: ['文心一言', '豆包', '通义千问'], loginUrl: 'https://mp.sohu.com/' },
    ],
  },
  {
    label: '百度系（文心一言优先收录）',
    hint: '百度生态内容被文心一言高权重引用',
    platforms: [
      { id: 'baijiahao', name: '百家号', description: '百度核心信源', llmTags: ['文心一言'], loginUrl: 'https://baijiahao.baidu.com/' },
    ],
  },
  {
    label: '字节系（豆包优先收录）',
    hint: '字节生态内容被豆包高权重引用',
    platforms: [
      { id: 'toutiao', name: '今日头条', description: '豆包核心信源', llmTags: ['豆包'], loginUrl: 'https://mp.toutiao.com/' },
      { id: 'xiaohongshu', name: '小红书', description: '种草社区', llmTags: ['豆包'], loginUrl: 'https://creator.xiaohongshu.com/' },
    ],
  },
  {
    label: '技术社区（DeepSeek/智谱优先收录）',
    hint: '技术类内容首选',
    platforms: [
      { id: 'csdn', name: 'CSDN', description: '技术社区核心', llmTags: ['DeepSeek', '智谱清言'], loginUrl: 'https://mp.csdn.net/' },
    ],
  },
];

const statusConfig: Record<string, { label: string; color: string; icon: typeof Globe; hint: string }> = {
  CONNECTED: { label: '已关联', color: 'text-emerald-600 bg-emerald-500/10', icon: CheckCircle, hint: '账号正常，可以发布内容' },
  EXPIRED: { label: '需重新登录', color: 'text-amber-600 bg-muted', icon: AlertCircle, hint: '登录已过期，请在浏览器中重新登录该平台' },
  PENDING: { label: '等待确认', color: 'text-foreground/80 bg-muted', icon: Globe, hint: '请在浏览器中登录该平台，插件会自动检测' },
  BANNED: { label: '已封禁', color: 'text-destructive bg-destructive/10', icon: AlertCircle, hint: '该账号已被平台封禁，请更换账号' },
};

export default function PlatformAccountsPage() {
  const router = useRouter();
  const [accounts, setAccounts] = useState<PlatformAccount[]>([]);
  const [extensionStatus, setExtensionStatus] = useState<ExtensionStatus>({ connected: false });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showGuide, setShowGuide] = useState(false);

  const [autoPairDone, setAutoPairDone] = useState(false);

  useEffect(() => {
    const user = getUser();
    if (!user) { router.replace('/login'); return; }
    if (user.planType === 'FREE') { router.replace('/pricing'); return; }
    loadData();
  }, [router]);

  // 监听插件 bridge，自动配对
  useEffect(() => {
    function handleBridgeMessage(event: MessageEvent) {
      if (event.source !== window) return;
      const msg = event.data;
      if (!msg || msg.source !== 'zhijiantong-ext') return;

      if (msg.type === 'BRIDGE_READY' && !msg.paired) {
        autoPairExtension();
      }
      if (msg.type === 'AUTO_PAIR_RESULT' && msg.ok) {
        setAutoPairDone(true);
        setExtensionStatus({ connected: true, online: true });
        setTimeout(() => loadData(), 2000);
      }
    }

    async function autoPairExtension() {
      try {
        const data = await apiFetch<{ token: string }>('/extension/web/token', { method: 'POST' });
        const apiBase = `${window.location.origin}/api/v1`;
        window.postMessage({
          source: 'zhijiantong-web',
          type: 'AUTO_PAIR',
          token: data.token,
          apiBase,
        }, '*');
      } catch {}
    }

    window.addEventListener('message', handleBridgeMessage);
    return () => window.removeEventListener('message', handleBridgeMessage);
  }, []);

  useEffect(() => {
    const hasPending = accounts.some(a => a.status === 'PENDING' || a.status === 'EXPIRED');
    if (!hasPending) return;
    const timer = setInterval(async () => {
      try {
        const accs = await apiFetch<PlatformAccount[]>('/extension/web/accounts');
        setAccounts(accs);
        if (!accs.some(a => a.status === 'PENDING' || a.status === 'EXPIRED')) {
          clearInterval(timer);
        }
      } catch {}
    }, 5000);
    return () => clearInterval(timer);
  }, [accounts.some(a => a.status === 'PENDING' || a.status === 'EXPIRED')]);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const [accs, status] = await Promise.all([
        apiFetch<PlatformAccount[]>('/extension/web/accounts'),
        apiFetch<ExtensionStatus>('/extension/web/status'),
      ]);
      setAccounts(accs);
      setExtensionStatus(status);
      if (!status.connected) setShowGuide(true);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  async function handleAddAccount(platformId: string, platformName: string) {
    try {
      await apiFetch('/extension/web/accounts', {
        method: 'POST',
        body: { platform: platformId, displayName: `${platformName}-默认` },
      });
    } catch (err: any) {
      if (err.status === 409) {
        // 已存在，不报错
      } else {
        setError(err.message);
        return;
      }
    }
    await loadData();
  }

  async function handleDeleteAccount(id: string) {
    if (!confirm('确定删除此账号关联？')) return;
    try {
      await apiFetch(`/extension/web/accounts/${id}`, { method: 'DELETE' });
      await loadData();
    } catch (err: any) {
      setError(err.message);
    }
  }

  function getAccountsForPlatform(platformId: string) {
    return accounts.filter((a) => a.platform === platformId);
  }

  if (loading) return <div className="flex items-center justify-center min-h-[400px] text-muted-foreground">加载中...</div>;

  return (
    <div className="max-w-[1000px] mx-auto space-y-6">
      <div>
        <h1 className="text-lg font-bold text-foreground">平台账号管理</h1>
        <p className="text-sm text-muted-foreground mt-1">
          通过浏览器插件在本地安全发布，安装后自动配对，无需手动配置。支持 Chrome、Edge、360、QQ 等主流浏览器。
        </p>
      </div>

      {autoPairDone && (
        <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-sm text-emerald-700 flex items-center gap-2">
          <CheckCircle size={15} />
          <span className="font-medium">插件已自动配对成功！无需手动配置。</span>
          <button onClick={() => setAutoPairDone(false)} className="ml-auto text-xs underline text-emerald-600">关闭</button>
        </div>
      )}

      {error && (
        <div className="p-3 rounded-md bg-destructive/10 border border-destructive/20 text-sm text-destructive">{error}
          <button onClick={() => setError('')} className="ml-2 underline">关闭</button>
        </div>
      )}

      {/* 插件安装引导 — 可折叠 */}
      <div className="bg-card rounded-lg border border-border overflow-hidden">
        <button
          onClick={() => setShowGuide(!showGuide)}
          className="w-full p-4 flex items-center justify-between gap-4 text-left hover:bg-muted/30 transition-colors"
        >
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-muted border border-border flex items-center justify-center flex-shrink-0">
              <Plug size={16} className="text-foreground" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-foreground">安装与使用指南</h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                {extensionStatus.connected ? '插件已配对，点击查看安装与使用流程' : '⚠️ 发布前需安装插件 — 安装后回到此页自动配对'}
              </p>
            </div>
          </div>
          <ChevronRight size={15} className={`text-muted-foreground transition-transform flex-shrink-0 ${showGuide ? 'rotate-90' : ''}`} />
        </button>

        {showGuide && (
          <div className="border-t border-border px-4 pb-5 pt-4 space-y-3">

            {/* 安装插件 */}
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">安装插件（仅需一次）</p>

            <div className="bg-muted/50 rounded-lg p-4 border border-border space-y-4">
              <div className="flex items-start gap-3">
                <span className="w-5 h-5 rounded-full bg-foreground text-background text-[11px] flex items-center justify-center font-bold flex-shrink-0 mt-0.5">1</span>
                <p className="text-xs text-muted-foreground">点击本页右上角 <strong className="text-foreground">「下载插件」</strong>，得到一个 zip 压缩包</p>
              </div>
              <div className="flex items-start gap-3">
                <span className="w-5 h-5 rounded-full bg-foreground text-background text-[11px] flex items-center justify-center font-bold flex-shrink-0 mt-0.5">2</span>
                <p className="text-xs text-muted-foreground"><strong className="text-foreground">解压</strong>这个压缩包（右键 → 全部提取），放在任意位置，记住文件夹在哪</p>
              </div>
              <div className="flex items-start gap-3">
                <span className="w-5 h-5 rounded-full bg-foreground text-background text-[11px] flex items-center justify-center font-bold flex-shrink-0 mt-0.5">3</span>
                <div className="text-xs text-muted-foreground">
                  <p>打开浏览器的<strong className="text-foreground">扩展管理页</strong>：</p>
                  <p className="mt-1">Chrome / Edge → 地址栏输入 <code className="bg-muted border border-border px-1.5 py-0.5 rounded text-[11px] font-mono">chrome://extensions</code> 回车</p>
                  <p>360 / QQ 浏览器 → 点右上角菜单 → 找到「扩展中心」</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <span className="w-5 h-5 rounded-full bg-foreground text-background text-[11px] flex items-center justify-center font-bold flex-shrink-0 mt-0.5">4</span>
                <p className="text-xs text-muted-foreground">打开页面右上角的 <strong className="text-foreground">「开发者模式」</strong> 开关</p>
              </div>
              <div className="flex items-start gap-3">
                <span className="w-5 h-5 rounded-full bg-foreground text-background text-[11px] flex items-center justify-center font-bold flex-shrink-0 mt-0.5">5</span>
                <p className="text-xs text-muted-foreground">点击 <strong className="text-foreground">「加载已解压的扩展程序」</strong>，选择第 2 步解压出来的文件夹</p>
              </div>
              <p className="text-[11px] text-emerald-600 bg-emerald-500/10 border border-emerald-500/20 rounded px-2.5 py-1.5">✓ 浏览器右上角出现智荐通图标 → 回到本页面 → 自动完成配对，无需任何配置</p>
            </div>

            {/* 发布流程 */}
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground pt-2">如何发布文章</p>

            <div className="bg-muted/50 rounded-lg p-4 border border-border space-y-4">
              <div className="flex items-start gap-3">
                <span className="w-5 h-5 rounded-full bg-indigo-500 text-white text-[11px] flex items-center justify-center font-bold flex-shrink-0 mt-0.5">1</span>
                <p className="text-xs text-muted-foreground">进入 <strong className="text-foreground">「发布管理」</strong> 页，选择文章和平台，点击发布</p>
              </div>
              <div className="flex items-start gap-3">
                <span className="w-5 h-5 rounded-full bg-indigo-500 text-white text-[11px] flex items-center justify-center font-bold flex-shrink-0 mt-0.5">2</span>
                <p className="text-xs text-muted-foreground">点浏览器右上角 <strong className="text-foreground">智荐通图标</strong>，在弹窗中点「执行发布」</p>
              </div>
              <div className="flex items-start gap-3">
                <span className="w-5 h-5 rounded-full bg-indigo-500 text-white text-[11px] flex items-center justify-center font-bold flex-shrink-0 mt-0.5">3</span>
                <p className="text-xs text-muted-foreground">插件自动打开平台编辑页并填入内容，按提示完成发布即可</p>
              </div>
              <div className="flex items-start gap-3">
                <span className="w-5 h-5 rounded-full bg-emerald-500 text-white text-[11px] flex items-center justify-center font-bold flex-shrink-0 mt-0.5">4</span>
                <p className="text-xs text-muted-foreground">回到「发布管理」点 <strong className="text-foreground">「确认已发布」</strong>，填写文章链接</p>
              </div>
            </div>

          </div>
        )}
      </div>

      {/* 插件连接状态 */}
      <div className="bg-card rounded-lg border border-border p-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className={`w-3 h-3 rounded-full ${extensionStatus.online ? 'bg-emerald-500/100 animate-pulse' : extensionStatus.connected ? 'bg-amber-400' : 'bg-gray-300'}`} />
            <div>
              <h2 className="text-sm font-bold text-foreground">
                <Plug size={14} className="inline mr-1" />
                浏览器插件状态
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                {extensionStatus.online
                  ? '插件在线，可以执行发布任务'
                  : extensionStatus.connected
                    ? `插件已配对但离线（最后活跃：${extensionStatus.lastSeen ? new Date(extensionStatus.lastSeen).toLocaleString() : '未知'}）`
                    : '插件未配对，请安装插件后回到本页自动配对'
                }
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <a
              href="/zhijiantong-extension.zip"
              download
              className="px-3 py-2 text-xs border border-border text-muted-foreground rounded-lg hover:bg-muted/50 transition-colors flex items-center gap-1"
            >
              <Download size={12} />
              下载插件
            </a>
          </div>
        </div>
      </div>

      {/* 平台账号列表 */}
      {PLATFORM_GROUPS.map((group) => (
        <div key={group.label}>
          <div className="flex items-center gap-2 mb-3">
            <h2 className="text-sm font-bold text-foreground">{group.label}</h2>
            <span className="text-xs text-muted-foreground">{group.hint}</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {group.platforms.map((p) => {
              const linked = getAccountsForPlatform(p.id);
              return (
                <div key={p.id} className="bg-card rounded-lg border border-border p-4 hover:shadow-md transition-shadow">
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-1">
                        <h3 className="text-sm font-bold text-foreground">{p.name}</h3>
                        {linked.length > 0 ? (
                          linked.map((acc) => {
                            const sc = statusConfig[acc.status] || statusConfig.PENDING;
                            const Icon = sc.icon;
                            return (
                              <span key={acc.id} className={`inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full ${sc.color}`}>
                                <Icon size={10} />
                                {sc.label}
                              </span>
                            );
                          })
                        ) : (
                          <span className="text-xs text-muted-foreground/60">未关联</span>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground mb-2">{p.description}</p>
                      <div className="flex flex-wrap gap-1">
                        {p.llmTags.map((tag) => (
                          <span key={tag} className="text-[10px] px-1.5 py-0.5 bg-muted text-foreground rounded">{tag}</span>
                        ))}
                      </div>

                      {linked.length > 0 && (
                        <div className="mt-3 space-y-2">
                          {linked.map((acc) => {
                            const sc = statusConfig[acc.status] || statusConfig.PENDING;
                            return (
                              <div key={acc.id} className="text-xs rounded-lg border border-border overflow-hidden">
                                <div className="flex items-center justify-between p-2.5 bg-muted">
                                  <div className="flex items-center gap-2">
                                    {acc.avatarUrl && <img src={acc.avatarUrl} alt="" className="w-5 h-5 rounded-full" />}
                                    <span className="text-foreground font-medium">{acc.displayName}</span>
                                    {acc.username && <span className="text-muted-foreground">@{acc.username}</span>}
                                  </div>
                                  <button onClick={() => handleDeleteAccount(acc.id)} className="text-muted-foreground/60 hover:text-destructive transition-colors">
                                    <Trash2 size={12} />
                                  </button>
                                </div>
                                <div className={`px-2.5 py-1.5 text-[11px] flex items-center gap-1.5 ${acc.status === 'CONNECTED' ? 'bg-emerald-500/10 text-emerald-600' : acc.status === 'BANNED' ? 'bg-destructive/10 text-destructive' : 'bg-muted text-amber-600'}`}>
                                  {acc.status === 'CONNECTED' ? <CheckCircle size={11} /> : <AlertCircle size={11} />}
                                  {sc.hint}
                                  {(acc.status === 'PENDING' || acc.status === 'EXPIRED') && p.loginUrl && (
                                    <a href={p.loginUrl} target="_blank" rel="noopener" className="ml-auto underline font-medium flex-shrink-0">去登录 →</a>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-col gap-1.5 ml-3 flex-shrink-0">
                      {linked.length === 0 ? (
                        <button
                          onClick={() => handleAddAccount(p.id, p.name)}
                          className="flex items-center gap-1 px-3 py-1.5 text-xs bg-foreground text-background rounded-lg hover:bg-foreground/90 transition-colors"
                        >
                          <Plus size={12} />
                          关联账号
                        </button>
                      ) : null}
                      {p.loginUrl && (
                        <a
                          href={p.loginUrl}
                          target="_blank"
                          rel="noopener"
                          className="flex items-center gap-1 px-3 py-1.5 text-xs border border-border text-muted-foreground rounded-lg hover:bg-muted/50 transition-colors"
                        >
                          <ExternalLink size={12} />
                          去登录
                        </a>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ))}

      
    </div>
  );
}
