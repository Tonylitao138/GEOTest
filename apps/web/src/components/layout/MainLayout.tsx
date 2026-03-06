'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  LayoutDashboard, 
  BarChart2, 
  Building2,
  LogOut,
  Beaker,
  FileEdit,
  BookOpen,
  ImageIcon,
  FileText,
  Globe,
  Send,
  Cpu,
  UserCog,
  UserCircle,
  Settings,
  Quote,
  Shield,
  GraduationCap,
  Zap,
} from 'lucide-react';
import { getUser, logout } from '@/lib/auth';

interface MenuItem {
  title: string;
  href: string;
  icon: React.ElementType;
}

interface MenuGroup {
  label: string;
  items: MenuItem[];
}

const MENU_GROUPS: MenuGroup[] = [
  {
    label: '',
    items: [
      { title: '工作台', href: '/dashboard', icon: LayoutDashboard },
      { title: '使用指南', href: '/guide', icon: GraduationCap },
    ],
  },
  {
    label: '基础设置',
    items: [
      { title: '转化目标', href: '/company', icon: Building2 },
      { title: '企业知识库', href: '/knowledge', icon: BookOpen },
      { title: '企业图库', href: '/gallery', icon: ImageIcon },
    ],
  },
  {
    label: '内容生产',
    items: [
      { title: '关键词蒸馏', href: '/keywords/distill', icon: Beaker },
      { title: '生成文章', href: '/topics', icon: FileEdit },
      { title: '文章管理', href: '/content', icon: FileText },
      { title: '写作配置', href: '/prompts', icon: Settings },
    ],
  },
  {
    label: '发布分发',
    items: [
      { title: '平台账号', href: '/publish/accounts', icon: Globe },
      { title: '发布任务', href: '/publish', icon: Send },
      { title: '自动发布', href: '/publish/auto', icon: Zap },
    ],
  },
  {
    label: '数据分析',
    items: [
      { title: '数据看板', href: '/analytics', icon: BarChart2 },
      { title: '引用监测', href: '/analytics/citations', icon: Quote },
    ],
  },
  {
    label: '系统管理',
    items: [
      { title: '个人中心', href: '/account', icon: UserCircle },
      { title: '账户管理', href: '/account/team', icon: UserCog },
      { title: 'AI 模型管理', href: '/llm', icon: Cpu },
    ],
  },
];

export default function MainLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<{ email?: string | null; phone?: string | null; role: string } | null>(null);

  useEffect(() => {
    const u = getUser();
    if (!u) {
      router.replace('/login');
      return;
    }
    setUser(u);
  }, [router]);

  if (!user) return null;
  const canAccessAdmin = user.role === 'SUPER_ADMIN';

  return (
    <div className="flex h-screen bg-background text-foreground selection:bg-primary selection:text-primary-foreground">
      {/* 侧边栏 */}
      <aside className="w-64 bg-card border-r border-border flex flex-col">
        <div className="h-16 flex items-center px-6 border-b border-border">
          <div className="flex items-center gap-2 text-foreground font-semibold text-lg tracking-tight">
            <img src="/logo.png" alt="智荐通" className="w-8 h-8 rounded object-contain" />
            智荐通
          </div>
        </div>
        
        <nav className="flex-1 py-4 px-3 overflow-y-auto">
          {MENU_GROUPS.map((group, gi) => (
            <div key={gi} className={gi > 0 ? 'mt-6' : ''}>
              {group.label && (
                <div className="px-3 mb-2 text-xs font-medium text-muted-foreground uppercase tracking-widest">
                  {group.label}
                </div>
              )}
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const exactMatch = ['/account', '/publish', '/analytics'];
                  const isActive = item.href === '/keywords/distill'
                    ? pathname === '/keywords/distill' || /^\/keywords\/[^/]+$/.test(pathname)
                    : exactMatch.includes(item.href)
                      ? pathname === item.href
                      : pathname === item.href || pathname.startsWith(`${item.href}/`);
                  const resolvedHref = item.href === '/keywords/distill'
                    ? (() => { try { const pid = sessionStorage.getItem('last_keyword_product'); return pid ? `/keywords/${pid}` : '/keywords/distill'; } catch { return '/keywords/distill'; } })()
                    : item.href;
                  return (
                    <Link
                      key={item.title}
                      href={resolvedHref}
                      className={`
                        flex items-center gap-3 px-3 py-2 rounded-md text-sm font-medium transition-all duration-150 cursor-pointer
                        ${isActive
                          ? 'text-foreground shadow-sm ring-1'
                          : 'text-muted-foreground hover:bg-muted/50 hover:text-foreground'
                        }
                      `}
                      style={isActive ? { backgroundColor: 'var(--accent-soft)', borderColor: 'var(--accent-border)' } : undefined}
                    >
                      <Icon size={16} className={isActive ? 'text-foreground' : 'text-muted-foreground'} />
                      {item.title}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* 底部 */}
        <div className="p-3 border-t border-border space-y-0.5">
          {canAccessAdmin && (
            <Link
              href="/admin"
              className="flex items-center gap-3 px-3 py-2 rounded-md text-sm font-medium text-muted-foreground hover:bg-muted/50 hover:text-foreground transition-colors"
            >
              <Shield size={16} />
              管理后台
            </Link>
          )}
          <button
            onClick={logout}
            className="w-full flex items-center gap-3 px-3 py-2 rounded-md text-sm font-medium text-muted-foreground hover:bg-destructive/10 hover:text-destructive transition-colors cursor-pointer"
          >
            <LogOut size={16} />
            退出登录
          </button>
        </div>
      </aside>

      {/* 主内容区 */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* 顶部导航 */}
        <header className="h-16 glass-effect border-b border-border flex items-center justify-end px-6 sticky top-0 z-10">
          <Link
            href="/account"
            className="flex items-center gap-2.5 hover:bg-muted/50 px-3 py-1.5 rounded-full transition-colors border border-transparent hover:border-border"
          >
            <div className="w-7 h-7 rounded-full bg-foreground flex items-center justify-center text-background text-xs font-semibold">
              {(user.phone || user.email || '?').charAt(0).toUpperCase()}
            </div>
            <span className="hidden md:block text-sm font-medium text-foreground max-w-[120px] truncate">
              {user.phone || user.email?.split('@')[0] || '用户'}
            </span>
          </Link>
        </header>

        {/* 页面内容 */}
        <main className="flex-1 overflow-auto p-6 md:p-8">
          <div className="max-w-6xl mx-auto space-y-6">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
