import { prisma } from '../lib/prisma';
import { getEmbedding, chunkText } from '../lib/embedding';
import { ensureCollection, upsertVectors, deleteByDocId } from '../lib/qdrant';
import { callLLM } from '../lib/llm';

export async function vectorizeDocument(docId: string): Promise<void> {
  const doc = await prisma.knowledgeDoc.findUniqueOrThrow({ where: { id: docId } });

  if (!doc.content || doc.content.length === 0) {
    await prisma.knowledgeDoc.update({
      where: { id: docId },
      data: { status: 'FAILED' },
    });
    return;
  }

  try {
    await prisma.knowledgeDoc.update({
      where: { id: docId },
      data: { status: 'PROCESSING' },
    });

    const summary = await generateSummary(doc.content, doc.title);

    await ensureCollection();

    await deleteByDocId(docId);

    const chunks = chunkText(doc.content, 800, 150);
    const points: { id: string; vector: number[]; payload: Record<string, any> }[] = [];

    for (let i = 0; i < chunks.length; i++) {
      const chunkText = chunks[i];
      const vector = await getEmbedding(chunkText);
      points.push({
        id: crypto.randomUUID(),
        vector,
        payload: {
          docId,
          companyId: doc.companyId,
          title: doc.title,
          chunkIndex: i,
          text: chunkText,
        },
      });
    }

    if (points.length > 0) {
      const batchSize = 50;
      for (let i = 0; i < points.length; i += batchSize) {
        await upsertVectors(points.slice(i, i + batchSize));
      }
    }

    await prisma.knowledgeDoc.update({
      where: { id: docId },
      data: {
        status: 'READY',
        summary,
        embeddingId: `qdrant:${points.length}chunks`,
      },
    });

    console.log(`[Vectorize] Doc ${docId} done, ${points.length} chunks`);
  } catch (err: any) {
    console.error(`[Vectorize] Doc ${docId} failed:`, err.message);
    await prisma.knowledgeDoc.update({
      where: { id: docId },
      data: { status: 'FAILED' },
    }).catch(() => {});
  }
}

async function generateSummary(content: string, title: string): Promise<string> {
  try {
    const truncated = content.slice(0, 3000);
    const result = await callLLM({
      messages: [
        {
          role: 'system',
          content: '你是一个文档摘要助手。请用中文为以下文档生成一段 100-200 字的摘要，突出核心观点和关键信息。',
        },
        {
          role: 'user',
          content: `文档标题：${title}\n\n文档内容：\n${truncated}`,
        },
      ],
      temperature: 0.3,
      maxTokens: 512,
      purpose: 'doc_summary',
    });
    return result.content.trim();
  } catch {
    return '';
  }
}
