const ZHIPU_API_KEY = () => process.env.ZHIPU_API_KEY || '';
const ZHIPU_EMBEDDING_URL = 'https://open.bigmodel.cn/api/paas/v4/embeddings';
const MODEL = 'embedding-3';

export async function getEmbedding(text: string): Promise<number[]> {
  const trimmed = text.slice(0, 8000);
  const res = await fetch(ZHIPU_EMBEDDING_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${ZHIPU_API_KEY()}`,
    },
    body: JSON.stringify({ model: MODEL, input: trimmed }),
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Embedding API error ${res.status}: ${body}`);
  }

  const json = await res.json() as { data: { embedding: number[] }[] };
  return json.data[0].embedding;
}

export async function getEmbeddingBatch(texts: string[]): Promise<number[][]> {
  const results: number[][] = [];
  for (const text of texts) {
    results.push(await getEmbedding(text));
  }
  return results;
}

export function chunkText(text: string, maxLen: number = 1000, overlap: number = 200): string[] {
  if (text.length <= maxLen) return [text];
  const chunks: string[] = [];
  let start = 0;
  while (start < text.length) {
    const end = Math.min(start + maxLen, text.length);
    chunks.push(text.slice(start, end));
    start = end - overlap;
    if (start + overlap >= text.length) break;
  }
  return chunks;
}
