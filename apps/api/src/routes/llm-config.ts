/**
 * 用户侧 LLM 配置：仅可查看平台已配置的模型列表、选择首选模型。API Key 与用量由超级管理员在管理后台配置。
 */
import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { requireAuth, requireRole } from '../middleware/auth';
import { getPlatformLlmConfigForDisplay, PROVIDER_NAMES } from '../lib/llm-platform-config';

export const llmConfigRoutes = new Hono();

llmConfigRoutes.use('*', requireAuth);

const preferredProviderSchema = z.object({
  preferredProvider: z.enum(PROVIDER_NAMES).optional().nullable(),
});

// GET /llm-config — 返回平台已配置的 provider 列表（供前端选模型）+ 当前企业首选
llmConfigRoutes.get('/', async (c) => {
  try {
    const user = c.get('user');
    const platform = await getPlatformLlmConfigForDisplay();

    let preferredProvider: string | null = platform?.preferredProvider ?? null;
    if (user.companyId) {
      const company = await prisma.company.findUnique({ where: { id: user.companyId }, select: { llmConfig: true } });
      const raw = (company?.llmConfig as any) || {};
      if (raw.preferredProvider) preferredProvider = raw.preferredProvider;
    }

    const providers = (platform?.providers ?? [])
      .filter((p) => p.hasApiKey && p.enabled)
      .map((p) => ({
        name: p.name,
        label: p.label,
        hasApiKey: true,
        models: p.models ?? [],
        defaultModel: p.defaultModel ?? '',
      }));

    return c.json({
      success: true,
      data: { preferredProvider, providers },
    });
  } catch (err) {
    console.error('[llm-config] GET error:', err);
    return c.json({
      success: true,
      data: { preferredProvider: null, providers: [] },
    });
  }
});

// PUT /llm-config — 仅保存企业首选模型（API Key 等由超级管理员在后台配置）
llmConfigRoutes.put('/', requireRole('OWNER'), zValidator('json', preferredProviderSchema), async (c) => {
  const user = c.get('user');
  if (!user.companyId) {
    return c.json({ success: false, error: { code: '3001', message: '未配置企业信息' } }, 400);
  }

  const { preferredProvider } = c.req.valid('json');
  const existing = await prisma.company.findUnique({ where: { id: user.companyId }, select: { llmConfig: true } });
  const existingSaved = (existing?.llmConfig as any) || {};
  const merged = { ...existingSaved, preferredProvider: preferredProvider ?? undefined };
  await prisma.company.update({ where: { id: user.companyId }, data: { llmConfig: merged } });
  return c.json({ success: true, data: { preferredProvider: merged.preferredProvider } });
});
