import { QdrantClient } from '@qdrant/js-client-rest';

const QDRANT_URL = process.env.QDRANT_URL || 'http://localhost:6333';
const COLLECTION_NAME = 'knowledge_docs';
export const EMBEDDING_DIM = 2048;

let client: QdrantClient | null = null;

export function getQdrantClient(): QdrantClient {
  if (!client) {
    client = new QdrantClient({ url: QDRANT_URL });
  }
  return client;
}

export async function ensureCollection(): Promise<void> {
  const qdrant = getQdrantClient();
  const collections = await qdrant.getCollections();
  const exists = collections.collections.some((c) => c.name === COLLECTION_NAME);
  if (!exists) {
    await qdrant.createCollection(COLLECTION_NAME, {
      vectors: { size: EMBEDDING_DIM, distance: 'Cosine' },
    });
    await qdrant.createPayloadIndex(COLLECTION_NAME, {
      field_name: 'companyId',
      field_schema: 'keyword',
    });
    console.log(`[Qdrant] Collection "${COLLECTION_NAME}" created`);
  }
}

export async function upsertVectors(
  points: { id: string; vector: number[]; payload: Record<string, any> }[],
): Promise<void> {
  const qdrant = getQdrantClient();
  await qdrant.upsert(COLLECTION_NAME, { points });
}

export async function searchSimilar(
  vector: number[],
  companyId: string,
  limit: number = 5,
): Promise<{ id: string; score: number; payload: Record<string, any> }[]> {
  const qdrant = getQdrantClient();
  const results = await qdrant.search(COLLECTION_NAME, {
    vector,
    limit,
    filter: {
      must: [{ key: 'companyId', match: { value: companyId } }],
    },
    with_payload: true,
  });
  return results.map((r) => ({
    id: String(r.id),
    score: r.score,
    payload: (r.payload || {}) as Record<string, any>,
  }));
}

export async function deleteByDocId(docId: string): Promise<void> {
  const qdrant = getQdrantClient();
  await qdrant.delete(COLLECTION_NAME, {
    filter: { must: [{ key: 'docId', match: { value: docId } }] },
  });
}

export { COLLECTION_NAME };
