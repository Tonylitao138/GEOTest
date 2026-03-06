import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { requireAuth, requireRole } from '../middleware/auth';
import { encrypt } from '../lib/crypto';

export const llmConfigRoutes = new Hono();

llmConfigRoutes.use('*', requireAuth);

const PROVIDER_NAMES = ['deepseek', 'qwen', 'doubao', 'wenxin', 'kimi', 'zhipu', 'spark', 'hunyuan'] as const;

interface ModelOption {
  id: string;
  name: string;
  desc: string;
}

interface ProviderMeta {
  label: string;
  defaultBaseUrl: string;
  defaultModel: string;
  website: string;
  modelsDoc: string;
  models: ModelOption[];
}

const PROVIDER_META: Record<string, ProviderMeta> = {
  deepseek: {
    label: 'DeepSeek',
    defaultBaseUrl: 'https://api.deepseek.com',
    defaultModel: 'deepseek-chat',
    website: 'https://platform.deepseek.com',
    modelsDoc: 'https://api-docs.deepseek.com/api/list-models',
    models: [
      { id: 'deepseek-chat', name: 'DeepSeek-V3', desc: '通用对话，性价比高' },
      { id: 'deepseek-reasoner', name: 'DeepSeek-R1', desc: '深度推理，复杂任务' },
    ],
  },
  qwen: {
    label: '通义千问',
    defaultBaseUrl: 'https://dashscope.aliyuncs.com/compatible-mode',
    defaultModel: 'qwen-plus',
    website: 'https://dashscope.console.aliyun.com',
    modelsDoc: 'https://help.aliyun.com/zh/model-studio/getting-started/models',
    models: [
      { id: 'qwen-turbo', name: 'Qwen Turbo', desc: '快速响应，成本低' },
      { id: 'qwen-plus', name: 'Qwen Plus', desc: '均衡性能（推荐）' },
      { id: 'qwen-max', name: 'Qwen Max', desc: '最强能力，复杂写作' },
      { id: 'qwen-long', name: 'Qwen Long', desc: '长文本，超长上下文' },
    ],
  },
  doubao: {
    label: '豆包',
    defaultBaseUrl: 'https://ark.cn-beijing.volces.com/api/v3',
    defaultModel: 'doubao-1.5-pro-32k',
    website: 'https://console.volcengine.com/ark',
    modelsDoc: 'https://www.volcengine.com/docs/82379/1099504',
    models: [
      { id: 'doubao-1.5-pro-32k', name: '豆包 1.5 Pro 32K', desc: '专业写作（推荐）' },
      { id: 'doubao-1.5-pro-256k', name: '豆包 1.5 Pro 256K', desc: '超长上下文' },
      { id: 'doubao-1.5-lite', name: '豆包 1.5 Lite', desc: '轻量快速' },
      { id: 'doubao-pro-32k', name: '豆包 Pro 32K', desc: '上代专业版' },
      { id: 'doubao-lite-32k', name: '豆包 Lite 32K', desc: '上代轻量版' },
    ],
  },
  wenxin: {
    label: '文心一言',
    defaultBaseUrl: 'https://qianfan.baidubce.com',
    defaultModel: 'ernie-4.0-8k',
    website: 'https://console.bce.baidu.com/qianfan',
    modelsDoc: 'https://cloud.baidu.com/doc/qianfan-api/s/3m7of64lb',
    models: [
      { id: 'ernie-3.5-8k', name: 'ERNIE 3.5 8K', desc: '基础版，成本低' },
      { id: 'ernie-4.0-8k', name: 'ERNIE 4.0 8K', desc: '旗舰版（推荐）' },
      { id: 'ernie-4.0-turbo-8k', name: 'ERNIE 4.0 Turbo', desc: '快速版旗舰' },
      { id: 'ernie-speed-128k', name: 'ERNIE Speed 128K', desc: '长文本处理' },
      { id: 'ernie-x1', name: 'ERNIE X1', desc: '深度推理' },
    ],
  },
  kimi: {
    label: 'Kimi (月之暗面)',
    defaultBaseUrl: 'https://api.moonshot.cn',
    defaultModel: 'moonshot-v1-8k',
    website: 'https://platform.moonshot.cn',
    modelsDoc: 'https://platform.moonshot.cn/docs/intro',
    models: [
      { id: 'moonshot-v1-8k', name: 'Moonshot V1 8K', desc: '标准版' },
      { id: 'moonshot-v1-32k', name: 'Moonshot V1 32K', desc: '长上下文' },
      { id: 'moonshot-v1-128k', name: 'Moonshot V1 128K', desc: '超长文档' },
      { id: 'kimi-latest', name: 'Kimi Latest', desc: '最新版（推荐）' },
    ],
  },
  zhipu: {
    label: '智谱清言',
    defaultBaseUrl: 'https://open.bigmodel.cn/api/paas',
    defaultModel: 'glm-4-flash',
    website: 'https://open.bigmodel.cn',
    modelsDoc: 'https://docs.bigmodel.cn/cn/guide/start/model-overview',
    models: [
      { id: 'glm-4-flash', name: 'GLM-4 Flash', desc: '快速免费（推荐）' },
      { id: 'glm-4-air', name: 'GLM-4 Air', desc: '均衡性能' },
      { id: 'glm-4', name: 'GLM-4', desc: '旗舰能力' },
      { id: 'glm-4-plus', name: 'GLM-4 Plus', desc: '最强效果' },
      { id: 'glm-4-long', name: 'GLM-4 Long', desc: '长文本处理' },
    ],
  },
  spark: {
    label: '讯飞星火',
    defaultBaseUrl: 'https://spark-api-open.xf-yun.com',
    defaultModel: '4.0Ultra',
    website: 'https://console.xfyun.cn',
    modelsDoc: 'https://www.xfyun.cn/doc/spark/HTTP%E8%B0%83%E7%94%A8%E6%96%87%E6%A1%A3.html',
    models: [
      { id: '4.0Ultra', name: 'Spark 4.0 Ultra', desc: '最强非思考模型（推荐）' },
      { id: 'generalv3.5', name: 'Spark Max', desc: '旗舰版' },
      { id: 'generalv3', name: 'Spark Pro', desc: '专业版' },
      { id: 'lite', name: 'Spark Lite', desc: '轻量免费' },
    ],
  },
  hunyuan: {
    label: '腾讯混元',
    defaultBaseUrl: 'https://hunyuan.tencentcloudapi.com',
    defaultModel: 'hunyuan-turbos-latest',
    website: 'https://cloud.tencent.com/product/hunyuan',
    modelsDoc: 'https://cloud.tencent.com/document/product/1729/104753',
    models: [
      { id: 'hunyuan-turbos-latest', name: '混元 TurboS', desc: '旗舰最优（推荐）' },
      { id: 'hunyuan-t1-latest', name: '混元 T1', desc: '深度推理' },
      { id: 'hunyuan-pro', name: '混元 Pro', desc: '专业版' },
      { id: 'hunyuan-turbo', name: '混元 Turbo', desc: '高性能' },
      { id: 'hunyuan-standard', name: '混元 Standard', desc: '标准版' },
      { id: 'hunyuan-lite', name: '混元 Lite', desc: '轻量快速' },
    ],
  },
};

const modelOptionSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  desc: z.string().default(''),
});

const providerConfigSchema = z.object({
  apiKey: z.string().optional(),
  baseUrl: z.string().optional(),
  model: z.string().optional(),
  enabled: z.boolean().optional(),
});

const llmConfigSchema = z.object({
  preferredProvider: z.enum(PROVIDER_NAMES).optional(),
  providers: z.record(z.enum(PROVIDER_NAMES), providerConfigSchema).optional(),
});

const modelsUpdateSchema = z.object({
  provider: z.enum(PROVIDER_NAMES),
  models: z.array(modelOptionSchema),
});

// GET /llm-config — 返回当前配置 + 各 provider 元信息
llmConfigRoutes.get('/', requireRole('OWNER'), async (c) => {
  const user = c.get('user');
  if (!user.companyId) {
    return c.json({ success: false, error: { code: '3001', message: '未配置企业信息' } }, 400);
  }

  const company = await prisma.company.findUnique({ where: { id: user.companyId }, select: { llmConfig: true } });
  const saved = (company?.llmConfig as any) || {};

  const customModels = saved.customModels || {};

  const providerList = PROVIDER_NAMES.map((name) => {
    const meta = PROVIDER_META[name];
    const savedProvider = saved.providers?.[name] || {};
    const envKey = process.env[`${name.toUpperCase()}_API_KEY`] || '';
    const hasKey = !!(savedProvider.apiKey || envKey);
    const models = customModels[name] || meta.models;

    return {
      name,
      label: meta.label,
      website: meta.website,
      modelsDoc: meta.modelsDoc,
      defaultModel: meta.defaultModel,
      defaultBaseUrl: meta.defaultBaseUrl,
      models,
      builtinModelCount: meta.models.length,
      configured: hasKey,
      enabled: savedProvider.enabled !== false,
      customModel: savedProvider.model || '',
      customBaseUrl: savedProvider.baseUrl || '',
      hasApiKey: hasKey,
      apiKeySource: savedProvider.apiKey ? 'ui' : envKey ? 'env' : 'none',
    };
  });

  return c.json({
    success: true,
    data: {
      preferredProvider: saved.preferredProvider || null,
      providers: providerList,
    },
  });
});

// PUT /llm-config — 保存配置
llmConfigRoutes.put('/', requireRole('OWNER'), zValidator('json', llmConfigSchema), async (c) => {
  const user = c.get('user');
  if (!user.companyId) {
    return c.json({ success: false, error: { code: '3001', message: '未配置企业信息' } }, 400);
  }

  const config = c.req.valid('json') as any;

  if (config.providers) {
    for (const [name, providerCfg] of Object.entries(config.providers) as [string, any][]) {
      if (providerCfg.apiKey && !providerCfg.apiKey.startsWith('ENC:')) {
        try {
          providerCfg.apiKey = 'ENC:' + encrypt(providerCfg.apiKey);
        } catch (err: any) {
          return c.json({ success: false, error: { code: '5002', message: 'API Key 加密失败: ' + err.message } }, 500);
        }
      }
    }
  }

  await prisma.company.update({ where: { id: user.companyId }, data: { llmConfig: config } });
  return c.json({ success: true, data: { preferredProvider: config.preferredProvider } });
});

// PUT /llm-config/models — 更新某个 provider 的可用模型列表
llmConfigRoutes.put('/models', requireRole('OWNER'), zValidator('json', modelsUpdateSchema), async (c) => {
  const user = c.get('user');
  if (!user.companyId) {
    return c.json({ success: false, error: { code: '3001', message: '未配置企业信息' } }, 400);
  }

  const { provider, models } = c.req.valid('json');
  const company = await prisma.company.findUnique({ where: { id: user.companyId }, select: { llmConfig: true } });
  const saved = (company?.llmConfig as any) || {};
  const customModels = saved.customModels || {};
  customModels[provider] = models;

  await prisma.company.update({
    where: { id: user.companyId },
    data: { llmConfig: { ...saved, customModels } },
  });

  return c.json({ success: true, data: { provider, count: models.length } });
});

// DELETE /llm-config/models — 恢复某个 provider 的默认模型列表
llmConfigRoutes.delete('/models', requireRole('OWNER'), async (c) => {
  const user = c.get('user');
  if (!user.companyId) {
    return c.json({ success: false, error: { code: '3001', message: '未配置企业信息' } }, 400);
  }

  const provider = c.req.query('provider');
  if (!provider || !PROVIDER_NAMES.includes(provider as any)) {
    return c.json({ success: false, error: { code: '3002', message: '无效的 provider' } }, 400);
  }

  const company = await prisma.company.findUnique({ where: { id: user.companyId }, select: { llmConfig: true } });
  const saved = (company?.llmConfig as any) || {};
  const customModels = saved.customModels || {};
  delete customModels[provider];

  await prisma.company.update({
    where: { id: user.companyId },
    data: { llmConfig: { ...saved, customModels } },
  });

  return c.json({ success: true, data: { provider, models: PROVIDER_META[provider].models } });
});

// GET /llm-config/usage — 用量统计（按 provider + 用途）
llmConfigRoutes.get('/usage', requireRole('OWNER'), async (c) => {
  const days = parseInt(c.req.query('days') || '30', 10);
  const since = new Date();
  since.setDate(since.getDate() - days);

  const logs = await prisma.lLMCallLog.findMany({
    where: { createdAt: { gte: since } },
    orderBy: { createdAt: 'desc' },
  });

  const byProvider: Record<string, { calls: number; success: number; tokens: number; latencySum: number }> = {};
  const byPurpose: Record<string, { calls: number; tokens: number }> = {};
  const dailyTokens: Record<string, number> = {};

  for (const log of logs) {
    if (!byProvider[log.provider]) byProvider[log.provider] = { calls: 0, success: 0, tokens: 0, latencySum: 0 };
    const p = byProvider[log.provider];
    p.calls++;
    if (log.success) p.success++;
    p.tokens += log.tokensUsed;
    p.latencySum += log.latencyMs;

    const purpose = log.purpose || 'other';
    if (!byPurpose[purpose]) byPurpose[purpose] = { calls: 0, tokens: 0 };
    byPurpose[purpose].calls++;
    byPurpose[purpose].tokens += log.tokensUsed;

    const day = log.createdAt.toISOString().split('T')[0];
    dailyTokens[day] = (dailyTokens[day] || 0) + log.tokensUsed;
  }

  const purposeLabels: Record<string, string> = {
    content_generate: '文章生成',
    content_regenerate: '文章重新生成',
    topic_generate: '话题生成',
    keyword_distill: '关键词蒸馏',
    keyword_verify: '关键词验证',
    quality_check: '质量检查',
    other: '其他',
  };

  return c.json({
    success: true,
    data: {
      period: { days, since: since.toISOString() },
      totalCalls: logs.length,
      totalTokens: logs.reduce((s, l) => s + l.tokensUsed, 0),
      byProvider: Object.entries(byProvider).map(([name, v]) => ({
        provider: name,
        label: PROVIDER_META[name]?.label || name,
        calls: v.calls,
        successRate: v.calls > 0 ? Math.round((v.success / v.calls) * 100) : 0,
        avgLatencyMs: v.calls > 0 ? Math.round(v.latencySum / v.calls) : 0,
        tokens: v.tokens,
      })),
      byPurpose: Object.entries(byPurpose).map(([purpose, v]) => ({
        purpose,
        label: purposeLabels[purpose] || purpose,
        calls: v.calls,
        tokens: v.tokens,
      })),
      dailyTokens: Object.entries(dailyTokens)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([date, tokens]) => ({ date, tokens })),
    },
  });
});
