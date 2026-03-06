'use client';

import { useState, useEffect } from 'react';
import { Database, Server, HardDrive } from 'lucide-react';
import { apiFetch } from '@/lib/api';

interface SystemInfo {
  database: {
    sizeMB: number;
    tables: { name: string; rows: number }[];
  };
  env: {
    nodeEnv: string;
    nodeVersion: string;
  };
}

const TABLE_DESC_MAP: Record<string, string> = {
  users: '用户账号',
  verification_codes: '验证码记录',
  wallets: '钱包账户',
  extension_tokens: '扩展访问令牌',
  special_account_configs: '特殊账户权益配置',
  keyword_trees: '关键词树',
  products: '产品信息',
  quality_reports: '内容质量报告',
  publications: '内容发布记录',
  booster_purchases: '加油包购买记录',
  companies: '企业信息',
  gallery_images: '图库图片',
  citations: '引用监测记录',
  pipelines: '自动化任务流水线',
  content_versions: '内容版本历史',
  topics: '话题选题',
  contents: '文章内容',
  payment_orders: '支付订单',
  subscriptions: '订阅记录',
  usage_records: '用量记录',
  jobs: '异步任务',
};

function getTableDisplayName(name: string): string {
  const desc = TABLE_DESC_MAP[name];
  return desc ? `${name}（${desc}）` : name;
}

export default function AdminSystemPage() {
  const [data, setData] = useState<SystemInfo | null>(null);

  useEffect(() => {
    apiFetch<SystemInfo>('/admin/system').then(setData);
  }, []);

  if (!data) {
    return <div className="flex items-center justify-center h-64 text-muted-foreground">加载中…</div>;
  }

  const maxRows = Math.max(...data.database.tables.map((t) => t.rows), 1);

  return (
    <div className="space-y-6 max-w-[1200px]">
      <h1 className="text-xl font-bold text-foreground">系统信息</h1>

      {/* 环境信息 */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-card border border-border rounded-lg p-5">
          <div className="flex items-center gap-2 mb-3">
            <Server size={16} className="text-foreground" />
            <span className="text-sm text-muted-foreground/60">运行环境</span>
          </div>
          <p className="text-lg font-bold text-foreground">
            {data.env.nodeEnv === 'production' ? '生产环境' : data.env.nodeEnv === 'development' ? '开发环境' : data.env.nodeEnv}
          </p>
          <p className="text-xs text-muted-foreground mt-1">Node {data.env.nodeVersion}</p>
        </div>
        <div className="bg-card border border-border rounded-lg p-5">
          <div className="flex items-center gap-2 mb-3">
            <HardDrive size={16} className="text-emerald-400" />
            <span className="text-sm text-muted-foreground/60">数据库大小</span>
          </div>
          <p className="text-lg font-bold text-foreground">
            {data.database.sizeMB >= 1024 ? `${(data.database.sizeMB / 1024).toFixed(1)} GB` : `${data.database.sizeMB} MB`}
          </p>
        </div>
        <div className="bg-card border border-border rounded-lg p-5">
          <div className="flex items-center gap-2 mb-3">
            <Database size={16} className="text-foreground" />
            <span className="text-sm text-muted-foreground/60">数据表</span>
          </div>
          <p className="text-lg font-bold text-foreground">{data.database.tables.length}</p>
        </div>
      </div>

      {/* 各表行数 */}
      <div className="bg-card border border-border rounded-lg p-5">
        <h3 className="text-sm font-medium text-muted-foreground/60 mb-4">数据表统计</h3>
        <div className="grid grid-cols-[320px_1fr_80px] gap-3 px-2 pb-2 text-[11px] text-muted-foreground">
          <span>数据表（中文说明）</span>
          <span>行数占比</span>
          <span className="text-right">总行数</span>
        </div>
        <div className="space-y-1.5">
          {data.database.tables.map((t) => {
            const pct = (t.rows / maxRows) * 100;
            return (
              <div key={t.name} className="grid grid-cols-[320px_1fr_80px] items-center gap-3 rounded-md px-2 py-1.5 hover:bg-muted/30">
                <span
                  className="truncate text-xs text-muted-foreground font-mono"
                  title={getTableDisplayName(t.name)}
                >
                  {getTableDisplayName(t.name)}
                </span>
                <div className="flex-1 h-5 bg-muted rounded-full overflow-hidden">
                  <div className="h-full bg-foreground text-background/50 rounded-full transition-all" style={{ width: `${pct}%` }} />
                </div>
                <span className="text-xs text-muted-foreground w-16 text-right">{t.rows.toLocaleString()}</span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
