import type { Metadata } from 'next';
import { Providers } from '@/components/providers';
import './globals.css';
import { Noto_Sans_SC } from 'next/font/google';

const notoSansSC = Noto_Sans_SC({
  subsets: ['latin'],
  weight: ['300', '400', '500', '700', '900'],
  display: 'swap',
  variable: '--font-noto',
});

export const metadata: Metadata = {
  title: '智荐通 - AI 内容营销系统',
  description: '面向中国市场的 AI 搜索引擎优化自动化系统',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="zh-CN" className="antialiased" suppressHydrationWarning>
      <head>
        {/* 防止主题闪烁：在页面渲染前读取 localStorage 并设置 class */}
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=localStorage.getItem('theme');if(t==='dark'){document.documentElement.classList.add('dark')}else if(t==='light'){document.documentElement.classList.add('light')}else{if(window.matchMedia('(prefers-color-scheme: dark)').matches){document.documentElement.classList.add('dark')}else{document.documentElement.classList.add('light')}}}catch(e){}})()`,
          }}
        />
      </head>
      <body className={`${notoSansSC.className} min-h-screen bg-background text-foreground`}>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
