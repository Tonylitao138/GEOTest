'use client';

import { createContext, useContext, useEffect, useState, useCallback } from 'react';

type Theme = 'light' | 'dark';

interface ThemeContextValue {
  theme: Theme;
  toggle: () => void;
}

const ThemeContext = createContext<ThemeContextValue>({ theme: 'dark', toggle: () => {} });

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  // 初始值设为 undefined，等客户端挂载后再读真实 class，避免 SSR/CSR 不一致
  const [theme, setTheme] = useState<Theme | undefined>(undefined);

  useEffect(() => {
    // 防闪烁脚本已在 HTML 渲染前设置好 class，此处直接读取
    const html = document.documentElement;
    const current: Theme = html.classList.contains('light') ? 'light' : 'dark';
    setTheme(current);
  }, []);

  const toggle = useCallback(() => {
    setTheme((prev) => {
      const current = prev ?? (document.documentElement.classList.contains('light') ? 'light' : 'dark');
      const next: Theme = current === 'dark' ? 'light' : 'dark';
      const html = document.documentElement;
      html.classList.remove('dark', 'light');
      html.classList.add(next);
      try { localStorage.setItem('theme', next); } catch {}
      return next;
    });
  }, []);

  // 挂载完成前用实际已渲染的 class 作为 context 值，避免闪烁
  const resolvedTheme: Theme = theme ?? 'dark';

  return <ThemeContext.Provider value={{ theme: resolvedTheme, toggle }}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  return useContext(ThemeContext);
}
