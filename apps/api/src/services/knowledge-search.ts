import { getEmbedding } from '../lib/embedding';
import { searchSimilar } from '../lib/qdrant';

export interface KnowledgeChunk {
  docId: string;
  title: string;
  text: string;
  score: number;
}

export async function searchKnowledge(
  query: string,
  companyId: string,
  limit: number = 5,
): Promise<KnowledgeChunk[]> {
  try {
    const vector = await getEmbedding(query);
    const results = await searchSimilar(vector, companyId, limit);
    return results.map((r) => ({
      docId: r.payload.docId as string,
      title: r.payload.title as string,
      text: r.payload.text as string,
      score: r.score,
    }));
  } catch (err: any) {
    console.error('[KnowledgeSearch] Failed:', err.message);
    return [];
  }
}
