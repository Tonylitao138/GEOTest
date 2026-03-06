import type { LLMProvider, LLMRequestOptions, LLMResponse } from './types';

export class WenxinProvider implements LLMProvider {
  name = 'wenxin';

  async chat(options: LLMRequestOptions): Promise<LLMResponse> {
    const apiKey = process.env.WENXIN_API_KEY || '';
    const baseUrl = process.env.WENXIN_BASE_URL || 'https://aip.baidubce.com';
    const model = process.env.WENXIN_MODEL || 'ernie-4.0-8k';
    if (!apiKey) throw new Error('Wenxin API key not configured');
    const start = Date.now();

    const res = await fetch(`${baseUrl}/chat/completions`, {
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
      throw new Error(`Wenxin API error ${res.status}: ${text}`);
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
