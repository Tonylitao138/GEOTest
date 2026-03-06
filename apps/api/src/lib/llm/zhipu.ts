import type { LLMProvider, LLMRequestOptions, LLMResponse } from './types';

export class ZhipuProvider implements LLMProvider {
  name = 'zhipu';

  async chat(options: LLMRequestOptions): Promise<LLMResponse> {
    const apiKey = process.env.ZHIPU_API_KEY || '';
    const baseUrl = process.env.ZHIPU_BASE_URL || 'https://open.bigmodel.cn/api/paas';
    const model = process.env.ZHIPU_MODEL || 'glm-4-flash';
    if (!apiKey) throw new Error('Zhipu API key not configured');
    const start = Date.now();

    const res = await fetch(`${baseUrl}/v4/chat/completions`, {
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
      throw new Error(`Zhipu API error ${res.status}: ${text}`);
    }

    const data = await res.json();
    return {
      content: data.choices[0].message.content,
      tokensUsed: data.usage?.total_tokens || 0,
      model: model,
      latencyMs: Date.now() - start,
    };
  }
}
