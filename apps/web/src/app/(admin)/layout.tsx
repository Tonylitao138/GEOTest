'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  LayoutDashboard,
  Users,
  CreditCard,
  Cpu,
  BarChart3,
  Database,
  ArrowLeft,
  Shield,
  Star,
  ScrollText,
} from 'lucide-react';
import { getUser } from '@/lib/auth';

const ADMIN_MENU = [
  { title: '运营总览', href: '/admin', icon: LayoutDashboard },
  { title: '用户管理', href: '/admin/users', icon: Users },
  { title: '账户与权限管理', href: '/admin/special-accounts', icon: Star },
  { title: '订单管理', href: '/admin/orders', icon: CreditCard },
  { title: 'LLM 配置', href: '/admin/llm-config', icon: Cpu },
  { title: 'LLM 监控', href: '/admin/llm', icon: BarChart3 },
  { title: 'GEO 指令', href: '/admin/geo-instructions', icon: ScrollText },
  { title: '系统信息', href: '/admin/system', icon: Database },
];

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<{ email?: string | null; phone?: string | null; role: string } | null>(null);

  useEffect(() => {
    const u = getUser();
    if (!u || u.role !== 'SUPER_ADMIN') {
      router.replace('/dashboard');
      return;
    }
    setUser(u);
  }, [router]);

  if (!user) return null;

  return (
    <div className="flex h-screen bg-background text-foreground">
      <aside className="w-60 bg-card border-r border-border flex flex-col">
        <div className="h-14 flex items-center px-5 border-b border-border gap-2">
          <Shield size={18} style={{ color: 'var(--accent)' }} />
          <span className="font-bold text-sm text-foreground tracking-wide">GEO 管理后台</span>
        </div>

        <nav className="flex-1 py-3 px-2 space-y-0.5">
          {ADMIN_MENU.map((item) => {
            const Icon = item.icon;
            const isActive = item.href === '/admin'
              ? pathname === '/admin'
              : pathname === item.href || pathname.startsWith(item.href + '/');
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                  isActive
                    ? 'text-foreground'
                    : 'text-muted-foreground hover:text-foreground hover:bg-muted/50'
                }`}
                style={isActive ? { backgroundColor: 'var(--accent-soft)' } : undefined}
              >
                <Icon size={16} />
                {item.title}
              </Link>
            );
          })}
        </nav>

        <div className="p-2 border-t border-border">
          <Link
            href="/dashboard"
            className="flex items-center gap-2 px-3 py-2 rounded-lg text-sm text-muted-foreground hover:text-muted-foreground/60 hover:bg-muted/50 transition-colors"
          >
            <ArrowLeft size={14} />
            返回用户端
          </Link>
        </div>
      </aside>

      <main className="flex-1 overflow-auto p-6">
        {children}
      </main>
    </div>
  );
}
