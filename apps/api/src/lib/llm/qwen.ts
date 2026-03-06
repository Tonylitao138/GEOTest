import type { LLMProvider, LLMRequestOptions, LLMResponse } from './types';

export class QwenProvider implements LLMProvider {
  name = 'qwen';

  async chat(options: LLMRequestOptions): Promise<LLMResponse> {
    const apiKey = process.env.QWEN_API_KEY || '';
    const baseUrl = process.env.QWEN_BASE_URL || 'https://dashscope.aliyuncs.com/compatible-mode';
    const model = process.env.QWEN_MODEL || 'qwen-plus';
    if (!apiKey) throw new Error('Qwen API key not configured');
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
      throw new Error(`Qwen API error ${res.status}: ${text}`);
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
