import type { LLMProvider, LLMRequestOptions, LLMResponse } from './types';

export class SparkProvider implements LLMProvider {
  name = 'spark';

  async chat(options: LLMRequestOptions): Promise<LLMResponse> {
    const apiKey = process.env.SPARK_API_KEY || '';
    const baseUrl = process.env.SPARK_BASE_URL || 'https://spark-api-open.xf-yun.com';
    const model = process.env.SPARK_MODEL || 'generalv3.5';
    if (!apiKey) throw new Error('Spark API key not configured');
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
      throw new Error(`Spark API error ${res.status}: ${text}`);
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
