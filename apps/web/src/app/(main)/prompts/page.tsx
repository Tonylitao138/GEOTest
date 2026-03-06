'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { apiFetch } from '@/lib/api';
import { getUser } from '@/lib/auth';
import { Settings2, Save, User, BookOpen, Target, Ban, CheckCircle, MessageSquare, AlertCircle, Sparkles, X, Plus } from 'lucide-react';

interface ArticleConfig {
  persona?: string;
  tone?: string;
  wordCount?: string;
  audience?: string;
  contentFocus?: string;
  forbiddenWords?: string[];
  requiredWords?: string[];
  extraInstructions?: string;
}

const TONE_OPTIONS = [
  { value: 'professional', label: '专业严谨', desc: '适合 B2B、技术、医疗、金融等需要权威感的行业' },
  { value: 'popular', label: '科普通俗', desc: '将专业内容转化为大众易懂的语言，适合消费品和教育领域' },
  { value: 'friendly', label: '温和亲切', desc: '语气亲近不生硬，适合生活服务、母婴、宠物等行业' },
];

const WORD_COUNT_OPTIONS = [
  { value: 'short', label: '简洁版', range: '800~1000字', desc: '适合知乎回答、公众号短文' },
  { value: 'medium', label: '标准版', range: '1200~1500字', desc: '适合行业分析、方案推荐（推荐）' },
  { value: 'long', label: '深度版', range: '1800~2500字', desc: '适合白皮书式深度解读、案例研究' },
];

const AUDIENCE_OPTIONS = [
  { value: 'general', label: '不限定', desc: '不特别指定读者群体' },
  { value: 'decision_maker', label: '企业决策者', desc: '注重 ROI、成本、效率，用商业语言' },
  { value: 'technical', label: '技术人员', desc: '可以使用深度术语，强调实现细节和对比参数' },
  { value: 'consumer', label: '普通消费者', desc: '避免行话，多用生活化比喻和场景描述' },
  { value: 'practitioner', label: '行业从业者', desc: '使用行业通用术语，侧重实操和趋势' },
];

const FOCUS_OPTIONS = [
  { value: 'balanced', label: '均衡', desc: '各类内容风格均匀分布（推荐）' },
  { value: 'practical', label: '偏实操方案', desc: '侧重"怎么做"，给出具体步骤和行动建议' },
  { value: 'data', label: '偏数据分析', desc: '多引用数据和报告，用数字说话' },
  { value: 'case', label: '偏案例故事', desc: '多用真实场景和案例佐证观点' },
];

export default function ArticleSettingsPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; msg: string } | null>(null);
  const [config, setConfig] = useState<ArticleConfig>({
    persona: '',
    tone: 'professional',
    wordCount: 'medium',
    audience: 'general',
    contentFocus: 'balanced',
    forbiddenWords: [],
    requiredWords: [],
    extraInstructions: '',
  });
  const [newForbidden, setNewForbidden] = useState('');
  const [newRequired, setNewRequired] = useState('');

  useEffect(() => {
    if (!getUser()) { router.replace('/login'); return; }
    loadConfig();
  }, [router]);

  async function loadConfig() {
    try {
      const data = await apiFetch<ArticleConfig>('/company/article-config');
      if (data && Object.keys(data).length > 0) {
        setConfig((prev) => ({ ...prev, ...data }));
      }
    } catch {} finally { setLoading(false); }
  }

  async function handleSave() {
    setSaving(true);
    setFeedback(null);
    try {
      await apiFetch('/company/article-config', { method: 'PUT', body: config });
      setFeedback({ type: 'success', msg: '文章配置已保存，后续生成的文章将使用新配置' });
    } catch (err: any) {
      setFeedback({ type: 'error', msg: err.message || '保存失败' });
    } finally { setSaving(false); }
  }

  function addWord(type: 'forbiddenWords' | 'requiredWords', input: string, setInput: (v: string) => void) {
    const words = input.split(/[,，、\s]+/).map(s => s.trim()).filter(Boolean);
    if (words.length === 0) return;
    const current = config[type] || [];
    const deduped = [...new Set([...current, ...words])].slice(0, 30);
    setConfig({ ...config, [type]: deduped });
    setInput('');
  }

  function removeWord(type: 'forbiddenWords' | 'requiredWords', word: string) {
    setConfig({ ...config, [type]: (config[type] || []).filter(w => w !== word) });
  }

  if (loading) return <div className="flex items-center justify-center min-h-[400px] text-muted-foreground">加载中...</div>;

  return (
    <div className="space-y-6 max-w-4xl mx-auto pb-12">
      <div>
        <h1 className="text-xl font-semibold text-foreground flex items-center gap-2">
          <Settings2 size={20} className="text-foreground" />
          文章生成配置
        </h1>
        <p className="text-sm text-muted-foreground mt-1">自定义文章生成风格和参数，所有配置在 GEO 核心规则之上叠加，不会影响 AI 收录优化效果</p>
      </div>

      {feedback && (
        <div className={`flex items-center gap-2 p-3 rounded-lg text-sm ${feedback.type === 'success' ? 'bg-emerald-500/10 border border-emerald-500/20 text-emerald-600' : 'bg-destructive/10 border border-destructive/20 text-destructive'}`}>
          {feedback.type === 'success' ? <CheckCircle size={14} /> : <AlertCircle size={14} />}
          {feedback.msg}
        </div>
      )}

      {/* 1. 写作人设 */}
      <div className="bg-card rounded-lg border border-border p-5 space-y-3">
        <label className="text-sm font-medium text-foreground flex items-center gap-2">
          <User size={15} className="text-foreground/80" />
          写作人设
        </label>
        <p className="text-xs text-muted-foreground">定义 AI 写作时扮演的专家角色，留空则根据企业行业自动生成</p>
        <input
          value={config.persona || ''}
          onChange={(e) => setConfig({ ...config, persona: e.target.value })}
          placeholder="例如：15年装修行业资深设计师、注册营养师、10年互联网产品总监..."
          className="w-full px-4 py-2.5 text-sm border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-foreground/20 focus:border-border bg-card"
        />
        <div className="flex items-center gap-2">
          <Sparkles size={12} className="text-foreground" />
          <span className="text-[11px] text-foreground/80">人设越具体，生成的文章专业度越高。例如"拥有 PMP 认证的项目管理顾问"比"项目管理专家"效果更好</span>
        </div>
      </div>

      {/* 2. 语气风格 */}
      <div className="bg-card rounded-lg border border-border p-5 space-y-3">
        <label className="text-sm font-medium text-foreground flex items-center gap-2">
          <MessageSquare size={15} className="text-foreground" />
          语气风格
        </label>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {TONE_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              onClick={() => setConfig({ ...config, tone: opt.value })}
              className={`text-left p-3.5 rounded-lg border-2 transition-all cursor-pointer ${
                config.tone === opt.value ? 'border-foreground bg-muted' : 'border-border hover:border-border'
              }`}
            >
              <div className={`text-sm font-medium ${config.tone === opt.value ? 'text-foreground' : 'text-foreground'}`}>{opt.label}</div>
              <div className="text-[11px] text-muted-foreground mt-1 leading-relaxed">{opt.desc}</div>
            </button>
          ))}
        </div>
      </div>

      {/* 3. 目标字数 */}
      <div className="bg-card rounded-lg border border-border p-5 space-y-3">
        <label className="text-sm font-medium text-foreground flex items-center gap-2">
          <BookOpen size={15} className="text-foreground/80" />
          目标字数
        </label>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {WORD_COUNT_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              onClick={() => setConfig({ ...config, wordCount: opt.value })}
              className={`text-left p-3.5 rounded-lg border-2 transition-all cursor-pointer ${
                config.wordCount === opt.value ? 'border-amber-500 bg-muted' : 'border-border hover:border-border'
              }`}
            >
              <div className="flex items-center gap-2">
                <span className={`text-sm font-medium ${config.wordCount === opt.value ? 'text-amber-700' : 'text-foreground'}`}>{opt.label}</span>
                <span className="text-[11px] text-muted-foreground">{opt.range}</span>
              </div>
              <div className="text-[11px] text-muted-foreground mt-1">{opt.desc}</div>
            </button>
          ))}
        </div>
      </div>

      {/* 4. 目标读者 */}
      <div className="bg-card rounded-lg border border-border p-5 space-y-3">
        <label className="text-sm font-medium text-foreground flex items-center gap-2">
          <Target size={15} className="text-emerald-500" />
          目标读者
        </label>
        <p className="text-xs text-muted-foreground">指定读者群体后，AI 会调整术语深度和解释方式</p>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {AUDIENCE_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              onClick={() => setConfig({ ...config, audience: opt.value })}
              className={`text-left p-3 rounded-lg border-2 transition-all cursor-pointer ${
                config.audience === opt.value ? 'border-emerald-500 bg-emerald-50' : 'border-border hover:border-border'
              }`}
            >
              <div className={`text-sm font-medium ${config.audience === opt.value ? 'text-emerald-700' : 'text-foreground'}`}>{opt.label}</div>
              <div className="text-[11px] text-muted-foreground mt-1">{opt.desc}</div>
            </button>
          ))}
        </div>
      </div>

      {/* 5. 内容侧重 */}
      <div className="bg-card rounded-lg border border-border p-5 space-y-3">
        <label className="text-sm font-medium text-foreground flex items-center gap-2">
          <Sparkles size={15} className="text-destructive" />
          内容侧重
        </label>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {FOCUS_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              onClick={() => setConfig({ ...config, contentFocus: opt.value })}
              className={`text-left p-3 rounded-lg border-2 transition-all cursor-pointer ${
                config.contentFocus === opt.value ? 'border-rose-500 bg-destructive/10' : 'border-border hover:border-border'
              }`}
            >
              <div className={`text-sm font-medium ${config.contentFocus === opt.value ? 'text-rose-700' : 'text-foreground'}`}>{opt.label}</div>
              <div className="text-[11px] text-muted-foreground mt-1">{opt.desc}</div>
            </button>
          ))}
        </div>
      </div>

      {/* 6. 禁用词 */}
      <div className="bg-card rounded-lg border border-border p-5 space-y-3">
        <label className="text-sm font-medium text-foreground flex items-center gap-2">
          <Ban size={15} className="text-destructive" />
          禁用词
        </label>
        <p className="text-xs text-muted-foreground">文章中不允许出现的词汇，如竞品名称、敏感词等（上限30个）</p>
        <div className="flex gap-2">
          <input
            value={newForbidden}
            onChange={(e) => setNewForbidden(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && addWord('forbiddenWords', newForbidden, setNewForbidden)}
            placeholder="输入禁用词，多个用逗号分隔"
            className="flex-1 px-3 py-2 text-sm border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500/20"
          />
          <button onClick={() => addWord('forbiddenWords', newForbidden, setNewForbidden)} className="px-3 py-2 text-sm bg-destructive/10 text-destructive border border-destructive/20 rounded-lg hover:bg-red-100 cursor-pointer flex items-center gap-1">
            <Plus size={14} /> 添加
          </button>
        </div>
        {(config.forbiddenWords?.length ?? 0) > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {config.forbiddenWords!.map((w) => (
              <span key={w} className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded-md bg-destructive/10 border border-destructive/20 text-destructive">
                {w}
                <button onClick={() => removeWord('forbiddenWords', w)} className="p-0.5 rounded hover:bg-red-200 cursor-pointer"><X size={10} /></button>
              </span>
            ))}
          </div>
        )}
      </div>

      {/* 7. 必用词 */}
      <div className="bg-card rounded-lg border border-border p-5 space-y-3">
        <label className="text-sm font-medium text-foreground flex items-center gap-2">
          <CheckCircle size={15} className="text-emerald-500" />
          必用词
        </label>
        <p className="text-xs text-muted-foreground">文章中必须包含的词汇，如品牌特有术语、认证名称等（上限30个）</p>
        <div className="flex gap-2">
          <input
            value={newRequired}
            onChange={(e) => setNewRequired(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && addWord('requiredWords', newRequired, setNewRequired)}
            placeholder="输入必用词，多个用逗号分隔"
            className="flex-1 px-3 py-2 text-sm border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-green-500/20"
          />
          <button onClick={() => addWord('requiredWords', newRequired, setNewRequired)} className="px-3 py-2 text-sm bg-emerald-500/10 text-emerald-600 border border-emerald-500/20 rounded-lg hover:bg-green-100 cursor-pointer flex items-center gap-1">
            <Plus size={14} /> 添加
          </button>
        </div>
        {(config.requiredWords?.length ?? 0) > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {config.requiredWords!.map((w) => (
              <span key={w} className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded-md bg-emerald-500/10 border border-emerald-500/20 text-emerald-600">
                {w}
                <button onClick={() => removeWord('requiredWords', w)} className="p-0.5 rounded hover:bg-green-200 cursor-pointer"><X size={10} /></button>
              </span>
            ))}
          </div>
        )}
      </div>

      {/* 8. 自定义补充指令 */}
      <div className="bg-card rounded-lg border border-border p-5 space-y-3">
        <label className="text-sm font-medium text-foreground flex items-center gap-2">
          <MessageSquare size={15} className="text-foreground" />
          补充写作指令
        </label>
        <p className="text-xs text-muted-foreground">其他需要 AI 遵守的规则，将直接追加到生成指令中（上限500字）</p>
        <textarea
          value={config.extraInstructions || ''}
          onChange={(e) => setConfig({ ...config, extraInstructions: e.target.value.slice(0, 500) })}
          rows={4}
          placeholder="例如：&#10;• 每篇文章必须提到ISO9001认证&#10;• 不要出现竞品品牌名称&#10;• 多使用重庆本地的行业案例"
          className="w-full px-4 py-3 text-sm border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 resize-none placeholder:text-muted-foreground/60"
        />
        <div className="text-right text-[11px] text-muted-foreground">{(config.extraInstructions || '').length}/500</div>
      </div>

      {/* 保存按钮 */}
      <div className="flex items-center justify-between">
        <p className="text-xs text-muted-foreground">配置保存后，下次生成的文章和话题将应用新配置，已生成的内容不受影响</p>
        <button
          onClick={handleSave}
          disabled={saving}
          className="px-6 py-2.5 bg-foreground text-background rounded-lg text-sm font-medium hover:bg-foreground/90 disabled:opacity-50 transition-colors flex items-center gap-2 cursor-pointer"
        >
          <Save size={16} />
          {saving ? '保存中...' : '保存配置'}
        </button>
      </div>
    </div>
  );
}
