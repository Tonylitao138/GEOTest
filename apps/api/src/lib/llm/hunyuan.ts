import type { LLMProvider, LLMRequestOptions, LLMResponse } from './types';

export class HunyuanProvider implements LLMProvider {
  name = 'hunyuan';

  async chat(options: LLMRequestOptions): Promise<LLMResponse> {
    const apiKey = process.env.HUNYUAN_API_KEY || '';
    const baseUrl = process.env.HUNYUAN_BASE_URL || 'https://api.hunyuan.cloud.tencent.com';
    const model = process.env.HUNYUAN_MODEL || 'hunyuan-pro';
    if (!apiKey) throw new Error('Hunyuan API key not configured');
    const start = Date.now();

    const res = await fetch(`${baseUrl}/v1/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: model,
        messages: options.messages,
        temperature: options.temperature ?? 0.7,
        max_tokens: options.maxTokens ?? 4096,
      }),
    });

    if (!res.ok) {
      const text = await res.text();
      throw new Error(`Hunyuan API error ${res.status}: ${text}`);
    }

    const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }>; usage?: { total_tokens?: number } };
    const choice = data?.choices?.[0];
    const content = choice?.message?.content;
    if (content == null) {
      const err = (data as any)?.error?.message || JSON.stringify(data).slice(0, 200);
      throw new Error(err || '腾讯混元返回数据格式异常');
    }
    return {
      content,
      tokensUsed: data?.usage?.total_tokens ?? 0,
      model,
      latencyMs: Date.now() - start,
    };
  }
}
