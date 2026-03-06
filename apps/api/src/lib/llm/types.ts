export interface LLMMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface LLMRequestOptions {
  messages: LLMMessage[];
  temperature?: number;
  maxTokens?: number;
}

export interface LLMResponse {
  content: string;
  tokensUsed: number;
  model: string;
  latencyMs: number;
}

export interface LLMProvider {
  name: string;
  chat(options: LLMRequestOptions): Promise<LLMResponse>;
}

export type ProviderName = 'deepseek' | 'qwen' | 'doubao' | 'wenxin' | 'kimi' | 'zhipu' | 'spark' | 'hunyuan';

export interface LLMCallMeta {
  provider: ProviderName;
  model: string;
  purpose: string;
  latencyMs: number;
  tokensUsed: number;
  success: boolean;
  errorMsg?: string;
  userId?: string;
}
