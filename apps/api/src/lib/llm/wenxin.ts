import type { LLMProvider, LLMRequestOptions, LLMResponse } from './types';

export class WenxinProvider implements LLMProvider {
  name = 'wenxin';

  async chat(options: LLMRequestOptions): Promise<LLMResponse> {
    const apiKey = process.env.WENXIN_API_KEY || '';
    const baseUrl = process.env.WENXIN_BASE_URL || 'https://qianfan.baidubce.com';
    const model = process.env.WENXIN_MODEL || 'ernie-4.0-8k';
    if (!apiKey) throw new Error('文心一言 API Key 未配置');
    const start = Date.now();

    // 千帆固定为 /v2/chat/completions，只取 baseUrl 的 origin 避免重复路径导致 404
    const defaultOrigin = 'https://qianfan.baidubce.com';
    let origin = defaultOrigin;
    try {
      const parsed = new URL(baseUrl.trim());
      origin = parsed.origin || defaultOrigin;
    } catch {
      // 解析失败用默认
    }
    const url = `${origin}/v2/chat/completions`;
    const res = await fetch(url, {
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

    const text = await res.text();
    if (!res.ok) throw new Error(`文心一言 API ${res.status}: ${text}`);

    const data = JSON.parse(text) as { choices?: Array<{ message?: { content?: string } }>; usage?: { total_tokens?: number } };
    const choice = data?.choices?.[0];
    const content = choice?.message?.content;
    if (content == null) {
      const err = (data as { error?: { message?: string } })?.error?.message || text.slice(0, 200);
      throw new Error(err || '文心一言返回数据格式异常');
    }
    return {
      content,
      tokensUsed: data.usage?.total_tokens ?? 0,
      model,
      latencyMs: Date.now() - start,
    };
  }
}
