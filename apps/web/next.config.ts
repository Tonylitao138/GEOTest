import type { NextConfig } from 'next';

// Windows 下用 127.0.0.1 可避免 Next 转发 API 时出现 EACCES；需与 apps/api 的 PORT 一致
const apiUrl = process.env.API_URL || 'http://127.0.0.1:4620';

const nextConfig: NextConfig = {
  output: 'standalone',
  async rewrites() {
    return [
      {
        source: '/api/:path*',
        destination: `${apiUrl}/api/:path*`,
      },
    ];
  },
};

export default nextConfig;
