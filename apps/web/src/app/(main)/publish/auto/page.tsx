'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { apiFetch } from '@/lib/api';
import { getUser } from '@/lib/auth';
import { Zap, Save, CheckCircle, AlertTriangle, Info } from 'lucide-react';

interface AutoPublishConfig {
  enabled: boolean;
  platforms: string[];
  qualityCheck: boolean;
  minQualityScore: number;
}

const PLATFORMS = [
  { value: 'zhihu', label: '知乎', desc: '知乎专栏文章' },
  { value: 'sohu', label: '搜狐号', desc: '搜狐号自媒体' },
  { value: 'toutiao', label: '头条号', desc: '今日头条' },
  { value: 'xiaohongshu', label: '小红书', desc: '小红书笔记' },
  { value: 'baijiahao', label: '百家号', desc: '百度百家号' },
  { value: 'csdn', label: 'CSDN', desc: 'CSDN技术博客' },
];

const DEFAULT_CONFIG: AutoPublishConfig = {
  enabled: false,
  platforms: [],
  qualityCheck: true,
  minQualityScore: 60,
};

export default function AutoPublishPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [config, setConfig] = useState<AutoPublishConfig>(DEFAULT_CONFIG);
  const [feedback, setFeedback] = useState<{ msg: string; type: 'success' | 'error' | 'info' } | null>(null);

  useEffect(() => {
    if (!getUser()) { router.replace('/login'); return; }
    loadConfig();
  }, [router]);

  async function loadConfig() {
    try {
      const data = await apiFetch<AutoPublishConfig>('/company/auto-publish-config');
      setConfig({ ...DEFAULT_CONFIG, ...data });
    } catch {} finally {
      setLoading(false);
    }
  }

  async function handleSave() {
    setSaving(true);
    setFeedback(null);
    try {
      await apiFetch('/company/auto-publish-config', { method: 'PUT', body: config });
      setFeedback({ msg: '自动发布配置已保存', type: 'success' });
    } catch (err: any) {
      setFeedback({ msg: err.message, type: 'error' });
    } finally {
      setSaving(false);
    }
  }

  function togglePlatform(platform: string) {
    setConfig((prev) => ({
      ...prev,
      platforms: prev.platforms.includes(platform)
        ? prev.platforms.filter((p) => p !== platform)
        : [...prev.platforms, platform],
    }));
  }

  if (loading) return <div className="flex items-center justify-center min-h-[400px] text-muted-foreground">加载中...</div>;

  return (
    <div className="space-y-6 max-w-3xl mx-auto">
      <div className="flex items-center gap-2">
        <Zap size={20} className="text-foreground" />
        <h1 className="text-lg font-bold text-foreground">自动发布设置</h1>
      </div>

      <div className="p-4 rounded-lg bg-muted/50 border border-border text-sm text-muted-foreground">
        <div className="flex items-start gap-2">
          <Info size={16} className="mt-0.5 flex-shrink-0" />
          <div>
            开启后，文章生成完成会自动执行质量检查，检查通过后自动创建发布任务到选定平台。
            发布任务由浏览器插件「AIGEO 发布助手」执行，请确保插件已安装并保持运行。
          </div>
        </div>
      </div>

      {feedback && (
        <div className={`flex items-center gap-2 p-3 rounded-lg text-sm ${
          feedback.type === 'success' ? 'bg-emerald-500/10 border border-emerald-500/20 text-emerald-600' :
          feedback.type === 'error' ? 'bg-destructive/10 border border-destructive/20 text-destructive' :
          'bg-muted border border-foreground/20 text-foreground'
        }`}>
          {feedback.type === 'success' ? <CheckCircle size={16} /> : <AlertTriangle size={16} />}
          {feedback.msg}
        </div>
      )}

      <section className="bg-card rounded-lg p-6 border border-border space-y-6">
        {/* 开关 */}
        <div className="flex items-center justify-between">
          <div>
            <div className="text-sm font-medium text-foreground">启用自动发布</div>
            <div className="text-xs text-muted-foreground mt-0.5">文章生成后自动质检并发布到平台</div>
          </div>
          <button
            onClick={() => setConfig((prev) => ({ ...prev, enabled: !prev.enabled }))}
            className={`relative w-11 h-6 rounded-full transition-colors cursor-pointer ${config.enabled ? 'bg-emerald-500' : 'bg-muted-foreground/30'}`}
          >
            <span className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white transition-transform shadow ${config.enabled ? 'translate-x-5' : ''}`} />
          </button>
        </div>

        {config.enabled && (
          <>
            {/* 平台选择 */}
            <div>
              <div className="text-sm font-medium text-foreground mb-3">发布平台</div>
              <div className="grid grid-cols-2 gap-2">
                {PLATFORMS.map((p) => {
                  const selected = config.platforms.includes(p.value);
                  return (
                    <button
                      key={p.value}
                      onClick={() => togglePlatform(p.value)}
                      className={`p-3 rounded-lg border text-left transition-all cursor-pointer ${
                        selected
                          ? 'border-foreground bg-foreground/5 ring-1 ring-foreground/20'
                          : 'border-border hover:border-foreground/30'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-medium text-foreground">{p.label}</span>
                        {selected && <CheckCircle size={14} className="text-emerald-500" />}
                      </div>
                      <span className="text-xs text-muted-foreground">{p.desc}</span>
                    </button>
                  );
                })}
              </div>
              {config.platforms.length === 0 && (
                <p className="text-xs text-destructive mt-2">请至少选择一个发布平台</p>
              )}
            </div>

            {/* 质量检查 */}
            <div className="flex items-center justify-between">
              <div>
                <div className="text-sm font-medium text-foreground">发布前质量检查</div>
                <div className="text-xs text-muted-foreground mt-0.5">关闭后跳过质检直接发布（不推荐）</div>
              </div>
              <button
                onClick={() => setConfig((prev) => ({ ...prev, qualityCheck: !prev.qualityCheck }))}
                className={`relative w-11 h-6 rounded-full transition-colors cursor-pointer ${config.qualityCheck ? 'bg-emerald-500' : 'bg-muted-foreground/30'}`}
              >
                <span className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white transition-transform shadow ${config.qualityCheck ? 'translate-x-5' : ''}`} />
              </button>
            </div>

            {/* 最低分数 */}
            {config.qualityCheck && (
              <div>
                <div className="flex items-center justify-between mb-2">
                  <div className="text-sm font-medium text-foreground">最低质量分数</div>
                  <span className="text-sm font-mono text-foreground">{config.minQualityScore} 分</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={config.minQualityScore}
                  onChange={(e) => setConfig((prev) => ({ ...prev, minQualityScore: Number(e.target.value) }))}
                  className="w-full accent-foreground"
                />
                <div className="flex justify-between text-[10px] text-muted-foreground mt-1">
                  <span>0（全部通过）</span>
                  <span>60（推荐）</span>
                  <span>100（最严格）</span>
                </div>
              </div>
            )}
          </>
        )}
      </section>

      <button
        onClick={handleSave}
        disabled={saving || (config.enabled && config.platforms.length === 0)}
        className="flex items-center gap-2 px-5 py-2.5 rounded-lg bg-foreground text-background text-sm font-medium hover:bg-foreground/90 disabled:opacity-50 transition-colors cursor-pointer"
      >
        <Save size={14} />
        {saving ? '保存中...' : '保存配置'}
      </button>
    </div>
  );
}
