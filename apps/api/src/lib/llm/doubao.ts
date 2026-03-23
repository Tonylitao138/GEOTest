import type { LLMProvider, LLMRequestOptions, LLMResponse } from './types';

/**
 * 豆包使用火山方舟 Responses API：https://www.volcengine.com/docs/82379/1399008
 * 请求体为 model + input（input 为 role + content 数组，content 项为 { type: 'input_text', text }）
 */
export class DouBaoProvider implements LLMProvider {
  name = 'doubao';

  async chat(options: LLMRequestOptions): Promise<LLMResponse> {
    const apiKey = process.env.DOUBAO_API_KEY || '';
    const baseUrl = process.env.DOUBAO_BASE_URL || 'https://ark.cn-beijing.volces.com/api/v3';
    const model = (process.env.DOUBAO_MODEL || '').trim();
    if (!apiKey) throw new Error('DouBao API key not configured');
    if (!model) throw new Error('请填写豆包推理接入点 ID（火山方舟控制台 → 创建模型单元后获得）');
    const start = Date.now();

    const input = options.messages.map((m) => ({
      role: m.role as 'user' | 'assistant' | 'system',
      content: [{ type: 'input_text' as const, text: m.content }],
    }));

    const res = await fetch(`${baseUrl}/responses`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        input,
      }),
    });

    if (!res.ok) {
      const text = await res.text();
      throw new Error(`DouBao API error ${res.status}: ${text}`);
    }

    const data = (await res.json()) as {
      output?: string | Array<{ type?: string; content?: Array<{ text?: string }> }> | { text?: string; choices?: Array<{ message?: { content?: string } }> };
      usage?: { total_tokens?: number };
      choices?: Array<{ message?: { content?: string } }>;
      error?: { message?: string };
    };
    const latencyMs = Date.now() - start;

    if (data.error?.message) throw new Error(data.error.message);

    let content: string | undefined;
    const out = data.output;
    if (typeof out === 'string') content = out;
    else if (Array.isArray(out)) {
      const last = out[out.length - 1];
      content = last?.content?.[0]?.text;
    } else if (out && typeof out === 'object') {
      content = (out as any).text ?? (out as any).choices?.[0]?.message?.content;
    }
    if (!content) content = data.choices?.[0]?.message?.content;
    if (content == null) {
      const err = (data as any)?.error?.message ?? JSON.stringify(data).slice(0, 200);
      throw new Error(err || '豆包返回数据格式异常');
    }

    return {
      content,
      tokensUsed: data.usage?.total_tokens ?? 0,
      model,
      latencyMs,
    };
  }
}
