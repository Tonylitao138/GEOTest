/**
 * 平台级 LLM 配置：API Key、开关、模型列表由超级管理员在后台配置，费用由开发者承担。
 * 从 SystemConfig 表读取，无则回退到环境变量。
 */
import { Prisma } from '@prisma/client';
import { prisma } from './prisma';
import { decrypt } from './crypto';
import { PROVIDER_NAMES, PROVIDER_META } from './llm-provider-meta';
import type { ProviderName } from './llm-provider-meta';

const CONFIG_KEY = 'llm_providers';
const providerKeyEnvMap: Record<string, string> = {
  deepseek: 'DEEPSEEK_API_KEY',
  qwen: 'QWEN_API_KEY',
  doubao: 'DOUBAO_API_KEY',
  wenxin: 'WENXIN_API_KEY',
  kimi: 'KIMI_API_KEY',
  zhipu: 'ZHIPU_API_KEY',
  spark: 'SPARK_API_KEY',
  hunyuan: 'HUNYUAN_API_KEY',
};

export interface PlatformLlmConfigResult {
  /** 已配置且启用的 provider 名称列表（可用于调用顺序） */
  enabledProviders: ProviderName[];
  /** 各 provider 是否有 Key（含 env 回退） */
  hasKey: Set<string>;
}

type ProviderConfig = {
  apiKey?: string;
  baseUrl?: string;
  model?: string;
  enabled?: boolean;
  customModels?: unknown;
};

type ProviderModels = { id: string; name: string; desc: string }[];
type ApiKeySource = 'db' | 'env' | 'none';
type PlatformLlmProviderDisplay = {
  name: string;
  label: string;
  website: string;
  modelsDoc: string;
  defaultModel: string;
  defaultBaseUrl: string;
  models: ProviderModels;
  configured: boolean;
  enabled: boolean;
  customModel: string;
  customBaseUrl: string;
  hasApiKey: boolean;
  apiKeySource: ApiKeySource;
};

/**
 * 从 SystemConfig 或环境变量加载平台 LLM 配置，并写入 process.env，供 callLLM 使用。
 * 返回已配置且启用的 provider 列表。
 */
export async function applyPlatformLlmConfig(): Promise<PlatformLlmConfigResult> {
  const hasKey = new Set<string>();
  const disabled = new Set<string>();

  let raw: { preferredProvider?: string; providers?: Record<string, ProviderConfig> } = {};

  try {
    const row = await prisma.systemConfig.findUnique({ where: { key: CONFIG_KEY }, select: { value: true } });
    if (row?.value && typeof row.value === 'object') raw = row.value as any;
  } catch {
    // 表可能尚未迁移
  }

  const configs = raw.providers || {};

  for (const name of PROVIDER_NAMES) {
    const cfg = configs[name];
    if (cfg?.enabled === false) disabled.add(name);

    let apiKey = cfg?.apiKey;
    const envKey = providerKeyEnvMap[name];
    const envVal = process.env[envKey];

    if (apiKey) {
      if (apiKey.startsWith('ENC:')) {
        try {
          apiKey = decrypt(apiKey.slice(4));
        } catch (e: any) {
          console.error(`[LLM] Failed to decrypt API key for ${name}: ${e.message}`);
          continue;
        }
      }
      if (!apiKey.startsWith('ENC:')) {
        process.env[envKey] = apiKey;
        hasKey.add(name);
      }
    } else if (envVal) {
      hasKey.add(name);
    }

    if (cfg?.model) process.env[`${name.toUpperCase()}_MODEL`] = cfg.model;
    if (cfg?.baseUrl) process.env[`${name.toUpperCase()}_BASE_URL`] = cfg.baseUrl;
  }

  const enabledProviders = PROVIDER_NAMES.filter((n) => hasKey.has(n) && !disabled.has(n)) as ProviderName[];
  return { enabledProviders, hasKey };
}

/**
 * 获取平台配置（仅元信息与是否已配置，不包含 API Key 明文），供管理端或用户端“可选模型列表”使用。
 */
export async function getPlatformLlmConfigForDisplay(): Promise<{
  preferredProvider: string | null;
  providers: PlatformLlmProviderDisplay[];
}> {
  let raw: { preferredProvider?: string; providers?: Record<string, ProviderConfig>; customModels?: Record<string, ProviderModels> } = {};

  try {
    const row = await prisma.systemConfig.findUnique({ where: { key: CONFIG_KEY }, select: { value: true } });
    if (row?.value && typeof row.value === 'object') raw = row.value as any;
  } catch {}

  const configs = raw.providers || {};
  const customModels = raw.customModels || {};

  const providerList: PlatformLlmProviderDisplay[] = PROVIDER_NAMES.map((name) => {
    const meta = PROVIDER_META[name];
    const saved = configs[name] || {};
    const envKey = providerKeyEnvMap[name];
    const envKeyVal = process.env[envKey];
    const hasKey = !!(saved.apiKey || envKeyVal);
    const models: ProviderModels = customModels[name] || meta.models;
    const apiKeySource: ApiKeySource = saved.apiKey ? 'db' : envKeyVal ? 'env' : 'none';

    return {
      name,
      label: meta.label,
      website: meta.website,
      modelsDoc: meta.modelsDoc,
      defaultModel: meta.defaultModel,
      defaultBaseUrl: meta.defaultBaseUrl,
      models,
      configured: hasKey,
      enabled: saved.enabled !== false,
      customModel: saved.model || '',
      customBaseUrl: saved.baseUrl || '',
      hasApiKey: hasKey,
      apiKeySource,
    };
  });

  return {
    preferredProvider: raw.preferredProvider || null,
    providers: providerList,
  };
}

/** 平台配置存储的 value 结构 */
export interface PlatformLlmConfigValue {
  preferredProvider?: string;
  providers?: Record<string, { apiKey?: string; baseUrl?: string; model?: string; enabled?: boolean }>;
  customModels?: Record<string, { id: string; name: string; desc: string }[]>;
}

export async function savePlatformLlmConfig(
  updater: (current: PlatformLlmConfigValue) => PlatformLlmConfigValue | Promise<PlatformLlmConfigValue>,
): Promise<void> {
  let current: PlatformLlmConfigValue = {};
  try {
    const row = await prisma.systemConfig.findUnique({ where: { key: CONFIG_KEY }, select: { value: true } });
    if (row?.value && typeof row.value === 'object') current = row.value as PlatformLlmConfigValue;
  } catch {}
  const next = await updater(current);
  await prisma.systemConfig.upsert({
    where: { key: CONFIG_KEY },
    create: { key: CONFIG_KEY, value: next as Prisma.InputJsonValue },
    update: { value: next as Prisma.InputJsonValue },
  });
}

export { PROVIDER_NAMES, PROVIDER_META };
