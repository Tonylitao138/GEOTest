import { prisma } from '../prisma';
import type { LLMProvider, LLMRequestOptions, LLMResponse, ProviderName, LLMCallMeta } from './types';
import { applyPlatformLlmConfig } from '../llm-platform-config';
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

/** 常见 API 错误关键词 → 中文提示（所有模型调用统一使用） */
const ERROR_MAP: Array<{ pattern: RegExp | string; message: string }> = [
  { pattern: 'Arrearage', message: '通义千问账户欠费，请至阿里云控制台续费' },
  { pattern: 'account is in good standing', message: '账户状态异常（欠费或受限），请至对应控制台检查' },
  { pattern: /invalid.*api.*key|api.*key.*invalid/i, message: 'API Key 无效，请检查是否填写正确或已过期' },
  { pattern: /invalid.*token|token.*invalid|authentication.*failed/i, message: '认证失败，请检查 API Key 是否正确' },
  { pattern: /unauthorized|401/i, message: '未授权：API Key 错误或已失效' },
  { pattern: /forbidden|403/i, message: '无权限访问，请检查 API Key 与账号权限' },
  { pattern: /rate limit|too many requests|429/i, message: '请求过于频繁，请稍后再试' },
  { pattern: /quota|insufficient.*balance|余额不足/i, message: '额度或余额不足，请充值后重试' },
  { pattern: /timeout|timed out|ETIMEDOUT/i, message: '连接超时，请检查网络或稍后重试' },
  { pattern: /ECONNREFUSED|connection refused/i, message: '无法连接服务，请检查接口地址与网络' },
  { pattern: /ECONNRESET|socket hang up/i, message: '连接被重置，请检查网络或稍后重试' },
  { pattern: /fetch failed|network.*error|network error/i, message: '网络请求失败，请检查网络连接' },
  { pattern: /not found|404/i, message: '接口或资源不存在，请检查接口地址与模型名' },
  { pattern: /model.*not found|invalid.*model/i, message: '模型不存在或未开通，请检查模型名称与账号权限' },
  { pattern: /does not exist or you do not have access|model or endpoint.*does not exist/i, message: '该模型或接口不存在，或当前账号无访问权限，请在火山引擎控制台检查并开通对应模型' },
  { pattern: /payment required|402/i, message: '需要付费或充值后才能使用' },
  { pattern: /internal server error|500|502|503/i, message: '服务端暂时异常，请稍后重试' },
  { pattern: /access denied/i, message: '访问被拒绝，请检查 API Key 与账号状态' },
  { pattern: /key not configured|not configured/i, message: '未配置 API Key，请先填写并保存' },
  { pattern: /Cannot read properties of undefined \(reading '0'\)/i, message: '服务返回数据异常（解析失败），请稍后重试或更换模型' },
  { pattern: /MissingParameter|X-TC-Version/i, message: '腾讯混元请使用 OpenAI 兼容地址：https://api.hunyuan.cloud.tencent.com（管理后台留空接口地址即默认）' },
];

/** 将接口返回的原始错误解析为对用户友好的中文说明（所有模型统一） */
function friendlyProviderError(rawMessage: string): string {
  const s = rawMessage.trim();
  if (!s) return '未知错误';
  try {
    const jsonMatch = s.match(/\{[\s\S]*\}$/);
    if (jsonMatch) {
      const obj = JSON.parse(jsonMatch[0]) as { error?: { type?: string; message?: string; code?: string } };
      const e = obj?.error;
      if (e?.type === 'Arrearage' || e?.code === 'Arrearage') {
        return '通义千问账户欠费，请至阿里云控制台续费';
      }
      if (e?.message && e.message.length < 200) {
        for (const { pattern, message } of ERROR_MAP) {
          if (typeof pattern === 'string' ? e.message.toLowerCase().includes(pattern.toLowerCase()) : pattern.test(e.message)) {
            return message;
          }
        }
        return e.message;
      }
    }
  } catch {}
  const lower = s.toLowerCase();
  for (const { pattern, message } of ERROR_MAP) {
    if (typeof pattern === 'string' ? lower.includes(pattern.toLowerCase()) : pattern.test(s)) {
      return message;
    }
  }
  return s.length > 300 ? s.slice(0, 300) + '…' : s;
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

/** 仅读取企业侧的首选模型，API Key 等均由平台（超级管理员）配置 */
async function loadCompanyLLMConfig(userId?: string): Promise<{ preferred?: ProviderName }> {
  if (!userId) return {};
  try {
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { companyId: true } });
    if (!user?.companyId) return {};
    const company = await prisma.company.findUnique({ where: { id: user.companyId }, select: { llmConfig: true } });
    const raw = company?.llmConfig as any;
    if (!raw || typeof raw !== 'object') return {};
    return { preferred: raw.preferredProvider };
  } catch {
    return {};
  }
}

export async function callLLM(
  options: LLMRequestOptions & { purpose: string; userId?: string; provider?: ProviderName },
): Promise<LLMResponse & { provider: ProviderName }> {
  const { purpose, userId, provider: preferred, ...reqOptions } = options;

  // 平台配置：API Key、开关由超级管理员在后台配置并写入 env
  const platform = await applyPlatformLlmConfig();
  const companyCfg = await loadCompanyLLMConfig(userId);

  const effectivePreferred = preferred || companyCfg.preferred;
  const rawOrder = effectivePreferred && platform.enabledProviders.includes(effectivePreferred)
    ? [effectivePreferred, ...platform.enabledProviders.filter((p) => p !== effectivePreferred)]
    : platform.enabledProviders;

  if (rawOrder.length === 0) {
    throw new Error('请由超级管理员在「管理后台 - LLM 配置」中配置至少一个模型的 API Key 后，方可使用 AI 功能');
  }
  console.log(`[LLM] Available providers: ${rawOrder.join(', ')}`);
  const order = rawOrder;

  let lastError: Error | null = null;
  // 文章生成内容多，给更长超时；其他任务 120s 足够
  const TIMEOUT_MS = purpose === 'content_generate' ? 300_000 : 120_000;
  const MAX_RETRIES = 2;
  const RETRYABLE = ['terminated', 'ECONNRESET', 'ETIMEDOUT', 'socket hang up', 'network', 'fetch failed', 'timeout'];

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

  const msg = lastError ? friendlyProviderError(lastError.message) : '所有模型均调用失败，请检查配置与网络';
  throw new Error(msg);
}

const ENV_KEY_SUFFIXES = ['_API_KEY', '_BASE_URL', '_MODEL'] as const;
function getEnvKeys(name: ProviderName): Record<string, string> {
  const prefix = name.toUpperCase();
  return {
    apiKey: `${prefix}_API_KEY`,
    baseUrl: `${prefix}_BASE_URL`,
    model: `${prefix}_MODEL`,
  };
}

/**
 * 校验单个 Provider 的 API Key 是否可用（不写 DB、不记日志，仅发起一次最小请求）
 */
export async function verifyProviderConfig(
  provider: ProviderName,
  overrides: { apiKey: string; baseUrl?: string; model?: string },
): Promise<{ ok: true } | { ok: false; message: string }> {
  const keys = getEnvKeys(provider);
  const saved: Record<string, string | undefined> = {};
  try {
    if (overrides.apiKey) {
      saved[keys.apiKey] = process.env[keys.apiKey];
      process.env[keys.apiKey] = overrides.apiKey;
    }
    if (overrides.baseUrl !== undefined) {
      saved[keys.baseUrl] = process.env[keys.baseUrl];
      process.env[keys.baseUrl] = overrides.baseUrl;
    }
    if (overrides.model !== undefined) {
      saved[keys.model] = process.env[keys.model];
      process.env[keys.model] = overrides.model;
    }

    const p = providers[provider];
    const result = await Promise.race([
      p.chat({
        messages: [{ role: 'user', content: '回复1' }],
        maxTokens: 10,
      }),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('连接超时（15s）')), 15_000),
      ),
    ]);
    if (result?.content != null) return { ok: true };
    return { ok: false, message: '未返回有效内容' };
  } catch (err: any) {
    const msg = err?.message || String(err);
    return { ok: false, message: friendlyProviderError(msg) };
  } finally {
    if (saved[keys.apiKey] !== undefined) process.env[keys.apiKey] = saved[keys.apiKey];
    if (saved[keys.baseUrl] !== undefined) process.env[keys.baseUrl] = saved[keys.baseUrl];
    if (saved[keys.model] !== undefined) process.env[keys.model] = saved[keys.model];
  }
}
