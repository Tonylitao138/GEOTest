import { prisma } from '../prisma';
import { decrypt } from '../crypto';
import type { LLMProvider, LLMRequestOptions, LLMResponse, ProviderName, LLMCallMeta } from './types';
import { DeepSeekProvider } from './deepseek';
import { QwenProvider } from './qwen';
import { DouBaoProvider } from './doubao';
import { WenxinProvider } from './wenxin';
import { KimiProvider } from './kimi';
import { ZhipuProvider } from './zhipu';
import { SparkProvider } from './spark';
import { HunyuanProvider } from './hunyuan';

export type { LLMRequestOptions, LLMResponse, ProviderName };

const providers: Record<ProviderName, LLMProvider> = {
  deepseek: new DeepSeekProvider(),
  qwen: new QwenProvider(),
  doubao: new DouBaoProvider(),
  wenxin: new WenxinProvider(),
  kimi: new KimiProvider(),
  zhipu: new ZhipuProvider(),
  spark: new SparkProvider(),
  hunyuan: new HunyuanProvider(),
};

const fallbackOrder: ProviderName[] = ['deepseek', 'qwen', 'doubao', 'wenxin', 'kimi', 'zhipu', 'spark', 'hunyuan'];

const providerKeyEnvMap: Record<ProviderName, string> = {
  deepseek: 'DEEPSEEK_API_KEY',
  qwen: 'QWEN_API_KEY',
  doubao: 'DOUBAO_API_KEY',
  wenxin: 'WENXIN_API_KEY',
  kimi: 'KIMI_API_KEY',
  zhipu: 'ZHIPU_API_KEY',
  spark: 'SPARK_API_KEY',
  hunyuan: 'HUNYUAN_API_KEY',
};

function hasApiKey(name: ProviderName): boolean {
  return !!process.env[providerKeyEnvMap[name]];
}

async function logCall(meta: LLMCallMeta) {
  try {
    await prisma.lLMCallLog.create({
      data: {
        provider: meta.provider,
        model: meta.model,
        purpose: meta.purpose,
        latencyMs: meta.latencyMs,
        tokensUsed: meta.tokensUsed,
        success: meta.success,
        errorMsg: meta.errorMsg,
        userId: meta.userId,
      },
    });
  } catch {
    // 日志写入失败不影响主流程
  }
}

async function loadCompanyLLMConfig(userId?: string): Promise<{ preferred?: ProviderName; configs: Record<string, any> }> {
  if (!userId) return { configs: {} };
  try {
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { companyId: true } });
    if (!user?.companyId) return { configs: {} };
    const company = await prisma.company.findUnique({ where: { id: user.companyId }, select: { llmConfig: true } });
    const raw = company?.llmConfig as any;
    if (!raw || typeof raw !== 'object') return { configs: {} };
    return { preferred: raw.preferredProvider, configs: raw.providers || {} };
  } catch {
    return { configs: {} };
  }
}

export async function callLLM(
  options: LLMRequestOptions & { purpose: string; userId?: string; provider?: ProviderName },
): Promise<LLMResponse & { provider: ProviderName }> {
  const { purpose, userId, provider: preferred, ...reqOptions } = options;

  const dbCfg = await loadCompanyLLMConfig(userId);

  for (const [name, cfg] of Object.entries(dbCfg.configs)) {
    if (cfg.apiKey) {
      const envKey = `${name.toUpperCase()}_API_KEY`;
      let apiKey = cfg.apiKey;
      if (apiKey.startsWith('ENC:')) {
        try { apiKey = decrypt(apiKey.slice(4)); } catch { continue; }
      }
      process.env[envKey] = apiKey;
    }
    if (cfg.model) {
      process.env[`${name.toUpperCase()}_MODEL`] = cfg.model;
    }
    if (cfg.baseUrl) {
      process.env[`${name.toUpperCase()}_BASE_URL`] = cfg.baseUrl;
    }
  }

  const effectivePreferred = preferred || dbCfg.preferred;
  const rawOrder = effectivePreferred
    ? [effectivePreferred, ...fallbackOrder.filter((p) => p !== effectivePreferred)]
    : fallbackOrder;

  const disabledProviders = new Set<string>();
  for (const [name, cfg] of Object.entries(dbCfg.configs)) {
    if (cfg.enabled === false) disabledProviders.add(name);
  }

  const order = rawOrder.filter((n) => hasApiKey(n) && !disabledProviders.has(n));
  if (order.length === 0) {
    throw new Error('没有可用的 LLM 服务，请在「AI 模型管理」页面配置至少一个模型的 API Key');
  }
  console.log(`[LLM] Available providers: ${order.join(', ')}`);

  let lastError: Error | null = null;
  const TIMEOUT_MS = 120_000;
  const MAX_RETRIES = 2;
  const RETRYABLE = ['terminated', 'ECONNRESET', 'ETIMEDOUT', 'socket hang up', 'network', 'fetch failed'];

  function isRetryable(msg: string): boolean {
    return RETRYABLE.some((k) => msg.toLowerCase().includes(k.toLowerCase()));
  }

  for (const name of order) {
    const p = providers[name];

    for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
      const start = Date.now();
      try {
        if (attempt > 0) {
          console.log(`[LLM] ${name} retry #${attempt}...`);
          await new Promise((r) => setTimeout(r, 2000 * attempt));
        }

        const result = await Promise.race([
          p.chat(reqOptions),
          new Promise<never>((_, reject) =>
            setTimeout(() => reject(new Error(`${name} timeout (${TIMEOUT_MS / 1000}s)`)), TIMEOUT_MS),
          ),
        ]);

        await logCall({
          provider: name,
          model: result.model,
          purpose,
          latencyMs: result.latencyMs,
          tokensUsed: result.tokensUsed,
          success: true,
          userId,
        });

        return { ...result, provider: name };
      } catch (err: any) {
        lastError = err;
        const elapsed = Date.now() - start;
        console.warn(`[LLM] ${name} failed (${elapsed}ms, attempt ${attempt + 1}/${MAX_RETRIES + 1}): ${err.message}`);
        await logCall({
          provider: name,
          model: 'unknown',
          purpose,
          latencyMs: elapsed,
          tokensUsed: 0,
          success: false,
          errorMsg: err.message,
          userId,
        });

        if (attempt < MAX_RETRIES && isRetryable(err.message)) continue;
        break;
      }
    }
  }

  throw lastError || new Error('All LLM providers failed');
}
