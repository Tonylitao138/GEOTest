'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { Globe, CheckCircle, AlertCircle, ExternalLink, Plus, Trash2, Copy, RefreshCw, Plug, Download, ChevronRight } from 'lucide-react';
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
  const [extensionToken, setExtensionToken] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showTokenSection, setShowTokenSection] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!getUser()) { router.replace('/login'); return; }
    loadData();
  }, [router]);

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

  async function handleGenerateToken() {
    try {
      const data = await apiFetch<{ token: string }>('/extension/web/token', { method: 'POST' });
      setExtensionToken(data.token);
      setShowTokenSection(true);
    } catch (err: any) {
      setError(err.message);
    }
  }

  async function handleResetToken() {
    try {
      const data = await apiFetch<{ token: string }>('/extension/web/token/reset', { method: 'POST' });
      setExtensionToken(data.token);
    } catch (err: any) {
      setError(err.message);
    }
  }

  async function handleCopyToken() {
    await navigator.clipboard.writeText(extensionToken);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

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
          通过浏览器插件在你的本地浏览器中安全发布，无需将密码交给服务器。
        </p>
      </div>

      {error && (
        <div className="p-3 rounded-md bg-destructive/10 border border-destructive/20 text-sm text-destructive">{error}
          <button onClick={() => setError('')} className="ml-2 underline">关闭</button>
        </div>
      )}

      {/* 插件安装引导 — 可折叠 */}
      <div className="bg-gradient-to-r from-sky-50 to-indigo-50 rounded-lg border border-border overflow-hidden">
        <button
          onClick={() => setShowGuide(!showGuide)}
          className="w-full p-4 flex items-center justify-between gap-4 text-left hover:bg-muted/50 transition-colors"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-card shadow-sm flex items-center justify-center flex-shrink-0">
              <Plug size={20} className="text-foreground" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-foreground">插件安装教程</h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                {extensionStatus.connected ? '插件已安装，点击查看教程' : '3 步完成：下载 → 安装到 Chrome → 粘贴配对码'}
              </p>
            </div>
          </div>
          <ChevronRight size={16} className={`text-muted-foreground transition-transform ${showGuide ? 'rotate-90' : ''}`} />
        </button>

        {showGuide && (
          <div className="px-5 pb-5 space-y-3">
            {/* 步骤 1 */}
            <div className="bg-card/80 rounded-lg p-4">
              <div className="flex items-center gap-2 mb-2">
                <span className="w-6 h-6 rounded-full bg-foreground text-background text-xs flex items-center justify-center font-bold flex-shrink-0">1</span>
                <span className="text-sm font-bold text-foreground">下载并解压插件</span>
              </div>
              <div className="ml-8 space-y-1.5">
                <p className="text-xs text-muted-foreground">点击右上角<strong>「下载插件」</strong>按钮，浏览器会下载一个 <code className="bg-muted/80 px-1.5 py-0.5 rounded text-[11px]">zhijiantong-extension.zip</code> 文件</p>
                <p className="text-xs text-muted-foreground">找到下载的文件，<strong>右键 → 全部提取</strong>（或双击打开后拖出来），会得到一个名为 <code className="bg-muted/80 px-1.5 py-0.5 rounded text-[11px]">extension</code> 的文件夹</p>
                <p className="text-[11px] text-muted-foreground">* 记住这个 extension 文件夹的位置，下一步要用到。放桌面也可以。</p>
              </div>
            </div>

            {/* 步骤 2 */}
            <div className="bg-card/80 rounded-lg p-4">
              <div className="flex items-center gap-2 mb-2">
                <span className="w-6 h-6 rounded-full bg-foreground text-background text-xs flex items-center justify-center font-bold flex-shrink-0">2</span>
                <span className="text-sm font-bold text-foreground">安装到 Chrome 浏览器</span>
              </div>
              <div className="ml-8 space-y-2">
                <div className="flex items-start gap-2">
                  <span className="text-xs text-foreground font-bold mt-0.5 flex-shrink-0">2.1</span>
                  <p className="text-xs text-muted-foreground">
                    在 Chrome 地址栏输入 <code className="bg-muted/80 px-1.5 py-0.5 rounded text-[11px] select-all cursor-pointer">chrome://extensions</code> 然后按回车
                  </p>
                </div>
                <div className="flex items-start gap-2">
                  <span className="text-xs text-foreground font-bold mt-0.5 flex-shrink-0">2.2</span>
                  <p className="text-xs text-muted-foreground">
                    找到页面<strong>右上角</strong>的<strong>「开发者模式」</strong>开关，<strong>打开它</strong>（变蓝色）
                  </p>
                </div>
                <div className="flex items-start gap-2">
                  <span className="text-xs text-foreground font-bold mt-0.5 flex-shrink-0">2.3</span>
                  <p className="text-xs text-muted-foreground">
                    页面会出现三个按钮，点击<strong>「加载已解压的扩展程序」</strong>
                  </p>
                </div>
                <div className="flex items-start gap-2">
                  <span className="text-xs text-foreground font-bold mt-0.5 flex-shrink-0">2.4</span>
                  <p className="text-xs text-muted-foreground">
                    在弹出的文件夹选择框中，选中第 1 步解压出来的 <strong>extension</strong> 文件夹，点<strong>「选择文件夹」</strong>
                  </p>
                </div>
                <p className="text-[11px] text-emerald-600 bg-emerald-500/10 rounded px-2 py-1.5">安装成功后，Chrome 右上角工具栏会出现智荐通插件图标</p>
              </div>
            </div>

            {/* 步骤 3 */}
            <div className="bg-card/80 rounded-lg p-4">
              <div className="flex items-center gap-2 mb-2">
                <span className="w-6 h-6 rounded-full bg-foreground text-background text-xs flex items-center justify-center font-bold flex-shrink-0">3</span>
                <span className="text-sm font-bold text-foreground">配对连接</span>
              </div>
              <div className="ml-8 space-y-2">
                <div className="flex items-start gap-2">
                  <span className="text-xs text-foreground font-bold mt-0.5 flex-shrink-0">3.1</span>
                  <p className="text-xs text-muted-foreground">在本页面下方点击<strong>「生成配对 Token」</strong>按钮，复制生成的 Token</p>
                </div>
                <div className="flex items-start gap-2">
                  <span className="text-xs text-foreground font-bold mt-0.5 flex-shrink-0">3.2</span>
                  <p className="text-xs text-muted-foreground">点击 Chrome 右上角的 <strong>智荐通插件图标</strong>，打开插件弹窗</p>
                </div>
                <div className="flex items-start gap-2">
                  <span className="text-xs text-foreground font-bold mt-0.5 flex-shrink-0">3.3</span>
                  <p className="text-xs text-muted-foreground">将 Token 粘贴到弹窗中的<strong>「配对 Token」</strong>输入框，点<strong>「保存配置」</strong></p>
                </div>
                <p className="text-[11px] text-emerald-600 bg-emerald-500/10 rounded px-2 py-1.5">弹窗显示「已连接」即配对成功，本页面也会同步更新状态</p>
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
                    : '插件未配对，请安装插件并输入配对 Token'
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
            <button
              onClick={handleGenerateToken}
              className="px-4 py-2 text-xs bg-foreground text-background rounded-lg hover:bg-foreground/90 transition-colors flex items-center gap-1"
            >
              {extensionStatus.connected ? '查看 Token' : '生成配对 Token'}
            </button>
          </div>
        </div>

        {showTokenSection && extensionToken && (
          <div className="mt-4 p-4 bg-muted rounded-lg border border-border space-y-3">
            <p className="text-xs text-muted-foreground">将此 Token 粘贴到浏览器插件弹窗的「配对 Token」输入框中：</p>
            <div className="flex items-center gap-2">
              <code className="flex-1 text-xs bg-card border border-border rounded px-3 py-2 font-mono break-all select-all">{extensionToken}</code>
              <button onClick={handleCopyToken} className="flex-shrink-0 px-3 py-2 text-xs bg-muted/50 rounded hover:bg-gray-300 transition-colors flex items-center gap-1">
                <Copy size={12} />
                {copied ? '已复制' : '复制'}
              </button>
            </div>
            <div className="flex gap-2">
              <button onClick={handleResetToken} className="text-xs text-amber-600 hover:underline">重置 Token</button>
              <button onClick={() => setShowTokenSection(false)} className="text-xs text-muted-foreground hover:underline">关闭</button>
            </div>
          </div>
        )}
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
