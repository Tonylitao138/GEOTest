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
    const user = getUser();
    if (!user) { router.replace('/login'); return; }
    if (user.planType === 'FREE') { router.replace('/pricing'); return; }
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
                {extensionStatus.connected ? '插件已配对，点击查看完整使用流程' : '⚠️ 发布前必须完成插件安装 — 点击展开查看'}
              </p>
            </div>
          </div>
          <ChevronRight size={15} className={`text-muted-foreground transition-transform flex-shrink-0 ${showGuide ? 'rotate-90' : ''}`} />
        </button>

        {showGuide && (
          <div className="border-t border-border px-4 pb-5 pt-4 space-y-3">

            {/* 第一部分：安装 */}
            <p className="text-xs font-semibold text-foreground uppercase tracking-wide text-muted-foreground">第一部分：安装插件（一次性操作）</p>

            <div className="bg-muted/50 rounded-lg p-4 border border-border">
              <div className="flex items-center gap-2 mb-3">
                <span className="w-5 h-5 rounded-full bg-foreground text-background text-[11px] flex items-center justify-center font-bold flex-shrink-0">1</span>
                <span className="text-sm font-semibold text-foreground">下载并解压插件</span>
              </div>
              <div className="ml-7 space-y-2">
                <p className="text-xs text-muted-foreground">点击右上角 <strong className="text-foreground">「下载插件」</strong> 按钮，下载 <code className="bg-muted border border-border px-1.5 py-0.5 rounded text-[11px] font-mono">zhijiantong-extension.zip</code></p>
                <p className="text-xs text-muted-foreground">找到下载的文件，<strong className="text-foreground">右键 → 全部提取</strong>，解压后得到 <code className="bg-muted border border-border px-1.5 py-0.5 rounded text-[11px] font-mono">zhijiantong-extension</code> 文件夹</p>
                <p className="text-[11px] text-muted-foreground/60">记住这个文件夹的位置（放桌面即可），下一步需要选它。</p>
              </div>
            </div>

            <div className="bg-muted/50 rounded-lg p-4 border border-border">
              <div className="flex items-center gap-2 mb-3">
                <span className="w-5 h-5 rounded-full bg-foreground text-background text-[11px] flex items-center justify-center font-bold flex-shrink-0">2</span>
                <span className="text-sm font-semibold text-foreground">加载到 Chrome</span>
              </div>
              <div className="ml-7 space-y-2">
                <div className="flex items-start gap-2">
                  <span className="text-[11px] text-muted-foreground font-bold mt-0.5 w-5 flex-shrink-0">①</span>
                  <p className="text-xs text-muted-foreground">Chrome 地址栏输入 <code className="bg-muted border border-border px-1.5 py-0.5 rounded text-[11px] font-mono">chrome://extensions</code> 回车</p>
                </div>
                <div className="flex items-start gap-2">
                  <span className="text-[11px] text-muted-foreground font-bold mt-0.5 w-5 flex-shrink-0">②</span>
                  <p className="text-xs text-muted-foreground">右上角打开 <strong className="text-foreground">「开发者模式」</strong> 开关（变蓝）</p>
                </div>
                <div className="flex items-start gap-2">
                  <span className="text-[11px] text-muted-foreground font-bold mt-0.5 w-5 flex-shrink-0">③</span>
                  <p className="text-xs text-muted-foreground">点击 <strong className="text-foreground">「加载已解压的扩展程序」</strong>，选择第 1 步解压出来的 <strong className="text-foreground">zhijiantong-extension</strong> 文件夹</p>
                </div>
                <p className="text-[11px] text-emerald-600 bg-emerald-500/10 border border-emerald-500/20 rounded px-2.5 py-1.5 mt-1">✓ Chrome 右上角出现智荐通图标即安装成功</p>
              </div>
            </div>

            <div className="bg-muted/50 rounded-lg p-4 border border-border">
              <div className="flex items-center gap-2 mb-3">
                <span className="w-5 h-5 rounded-full bg-foreground text-background text-[11px] flex items-center justify-center font-bold flex-shrink-0">3</span>
                <span className="text-sm font-semibold text-foreground">配对连接（绑定你的账号）</span>
              </div>
              <div className="ml-7 space-y-2">
                <div className="flex items-start gap-2">
                  <span className="text-[11px] text-muted-foreground font-bold mt-0.5 w-5 flex-shrink-0">①</span>
                  <p className="text-xs text-muted-foreground">点击本页面右上角的 <strong className="text-foreground">「生成配对码」</strong> 按钮，复制生成的配对码</p>
                </div>
                <div className="flex items-start gap-2">
                  <span className="text-[11px] text-muted-foreground font-bold mt-0.5 w-5 flex-shrink-0">②</span>
                  <p className="text-xs text-muted-foreground">点击 Chrome 右上角 <strong className="text-foreground">智荐通图标</strong> 打开插件弹窗</p>
                </div>
                <div className="flex items-start gap-2">
                  <span className="text-[11px] text-muted-foreground font-bold mt-0.5 w-5 flex-shrink-0">③</span>
                  <p className="text-xs text-muted-foreground">填入 <strong className="text-foreground">API 地址</strong>（服务器地址）和刚才复制的 <strong className="text-foreground">配对码</strong>，点「保存配置」</p>
                </div>
                <p className="text-[11px] text-emerald-600 bg-emerald-500/10 border border-emerald-500/20 rounded px-2.5 py-1.5 mt-1">✓ 插件弹窗显示「已连接」即配对成功</p>
              </div>
            </div>

            {/* 第二部分：发布流程 */}
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground pt-2">第二部分：发布文章流程</p>

            <div className="bg-muted/50 rounded-lg p-4 border border-border space-y-3">
              <div className="flex items-start gap-3">
                <span className="w-5 h-5 rounded-full bg-indigo-500 text-white text-[11px] flex items-center justify-center font-bold flex-shrink-0 mt-0.5">1</span>
                <div>
                  <p className="text-xs font-medium text-foreground">在「发布管理」页创建任务</p>
                  <p className="text-xs text-muted-foreground mt-0.5">选择要发布的文章，勾选目标平台（可多选），点击「一键自动发布」或「半自动发布」</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <span className="w-5 h-5 rounded-full bg-indigo-500 text-white text-[11px] flex items-center justify-center font-bold flex-shrink-0 mt-0.5">2</span>
                <div>
                  <p className="text-xs font-medium text-foreground">在插件弹窗中执行任务</p>
                  <p className="text-xs text-muted-foreground mt-0.5">点击 Chrome 右上角智荐通图标，在弹窗中点「刷新任务」，看到任务后点「执行发布」</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <span className="w-5 h-5 rounded-full bg-indigo-500 text-white text-[11px] flex items-center justify-center font-bold flex-shrink-0 mt-0.5">3</span>
                <div>
                  <p className="text-xs font-medium text-foreground">按提示完成发布（以知乎为例）</p>
                  <p className="text-xs text-muted-foreground mt-0.5">插件自动打开平台编辑页，右下角出现提示：</p>
                  <div className="mt-1.5 space-y-1">
                    <p className="text-[11px] text-muted-foreground bg-muted rounded px-2.5 py-1.5">📋 <strong>标题已复制</strong> → 点击知乎标题输入框 → Ctrl+V 粘贴</p>
                    <p className="text-[11px] text-muted-foreground bg-muted rounded px-2.5 py-1.5">📋 <strong>点击正文区域</strong> → 正文自动切入剪贴板 → Ctrl+V 粘贴</p>
                    <p className="text-[11px] text-muted-foreground bg-muted rounded px-2.5 py-1.5">✅ 内容粘贴完毕后，点平台的<strong>「发布」</strong>按钮完成发布</p>
                  </div>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <span className="w-5 h-5 rounded-full bg-emerald-500 text-white text-[11px] flex items-center justify-center font-bold flex-shrink-0 mt-0.5">4</span>
                <div>
                  <p className="text-xs font-medium text-foreground">回到「发布管理」确认结果</p>
                  <p className="text-xs text-muted-foreground mt-0.5">在发布记录中找到对应任务，点「确认已发布」并填写文章链接，任务状态变为「已发布」</p>
                </div>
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
              {extensionStatus.connected ? '查看配对码' : '生成配对码'}
            </button>
          </div>
        </div>

        {showTokenSection && extensionToken && (
          <div className="mt-4 p-4 bg-muted rounded-lg border border-border space-y-3">
            <p className="text-xs text-muted-foreground">将此配对码粘贴到浏览器插件弹窗的「配对码」输入框中：</p>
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
