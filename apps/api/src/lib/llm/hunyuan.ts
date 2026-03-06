import type { LLMProvider, LLMRequestOptions, LLMResponse } from './types';

export class HunyuanProvider implements LLMProvider {
  name = 'hunyuan';

  async chat(options: LLMRequestOptions): Promise<LLMResponse> {
    const apiKey = process.env.HUNYUAN_API_KEY || '';
    const baseUrl = process.env.HUNYUAN_BASE_URL || 'https://hunyuan.tencentcloudapi.com';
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

    const data = await res.json();
    return {
      content: data.choices[0].message.content,
      tokensUsed: data.usage?.total_tokens || 0,
      model: model,
      latencyMs: Date.now() - start,
    };
  }
}
