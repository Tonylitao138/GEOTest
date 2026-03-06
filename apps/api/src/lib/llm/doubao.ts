import type { LLMProvider, LLMRequestOptions, LLMResponse } from './types';

export class DouBaoProvider implements LLMProvider {
  name = 'doubao';

  async chat(options: LLMRequestOptions): Promise<LLMResponse> {
    const apiKey = process.env.DOUBAO_API_KEY || '';
    const baseUrl = process.env.DOUBAO_BASE_URL || 'https://ark.cn-beijing.volces.com/api/v3';
    const model = process.env.DOUBAO_MODEL || 'doubao-pro-32k';
    if (!apiKey) throw new Error('DouBao API key not configured');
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
      throw new Error(`DouBao API error ${res.status}: ${text}`);
    }

    const data = await res.json();
    const latencyMs = Date.now() - start;

    return {
      content: data.choices[0].message.content,
      tokensUsed: data.usage?.total_tokens || 0,
      model,
      latencyMs,
    };
  }
}
