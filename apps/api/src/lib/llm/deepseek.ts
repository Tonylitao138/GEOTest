import type { LLMProvider, LLMRequestOptions, LLMResponse } from './types';

export class DeepSeekProvider implements LLMProvider {
  name = 'deepseek';

  async chat(options: LLMRequestOptions): Promise<LLMResponse> {
    const apiKey = process.env.DEEPSEEK_API_KEY || '';
    const baseUrl = process.env.DEEPSEEK_BASE_URL || 'https://api.deepseek.com';
    const model = process.env.DEEPSEEK_MODEL || 'deepseek-chat';
    if (!apiKey) throw new Error('DeepSeek API key not configured');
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
      throw new Error(`DeepSeek API error ${res.status}: ${text}`);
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
