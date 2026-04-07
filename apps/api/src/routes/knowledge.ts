import { Hono } from 'hono';
import { prisma } from '../lib/prisma';
import { requireAuth, requireRole } from '../middleware/auth';
import { checkStorageQuota } from '../lib/quota';
import { vectorizeDocument } from '../services/knowledge-vectorizer';
import { searchKnowledge } from '../services/knowledge-search';
import { deleteByDocId } from '../lib/qdrant';

export const knowledgeRoutes = new Hono();

knowledgeRoutes.use('*', requireAuth);

// GET /knowledge
knowledgeRoutes.get('/', async (c) => {
  const user = c.get('user');
  if (!user.companyId) {
    return c.json({ success: false, error: { code: '3001', message: '未配置企业信息' } }, 400);
  }
  const docs = await prisma.knowledgeDoc.findMany({
    where: { companyId: user.companyId },
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      title: true,
      sourceType: true,
      sourceUrl: true,
      status: true,
      createdAt: true,
    },
  });
  return c.json({ success: true, data: docs });
});

// POST /knowledge/upload (文件上传 — 文本提取)
knowledgeRoutes.post('/upload', requireRole('OWNER', 'OPERATOR'), async (c) => {
  const user = c.get('user');
  if (!user.companyId) {
    return c.json({ success: false, error: { code: '3001', message: '未配置企业信息' } }, 400);
  }

  const formData = await c.req.formData();
  const file = formData.get('file') as File | null;

  if (!file) {
    return c.json({ success: false, error: { code: '1001', message: '请上传文件' } }, 400);
  }

  const BINARY_MIMES = ['application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'];
  const isBinary = BINARY_MIMES.includes(file.type) || file.name.endsWith('.pdf') || file.name.endsWith('.docx');
  if (isBinary) {
    return c.json({
      success: false,
      error: { code: '1001', message: 'PDF/Word 文件暂不支持自动解析，请将内容转为 Markdown 或纯文本后上传' },
    }, 400);
  }

  const allowed = ['text/markdown', 'text/plain'];
  if (!allowed.includes(file.type) && !file.name.endsWith('.md') && !file.name.endsWith('.txt')) {
    return c.json({ success: false, error: { code: '1001', message: '仅支持 Markdown (.md) 或纯文本 (.txt) 文件' } }, 400);
  }

  const storageCheck = await checkStorageQuota(user.userId, user.planType, user.companyId, file.size);
  if (!storageCheck.allowed) {
    return c.json({
      success: false,
      error: {
        code: '4003',
        message: `存储空间不足（已用 ${storageCheck.usedMB} MB / ${storageCheck.limitMB} MB），请删除旧文档或升级套餐`,
      },
    }, 403);
  }

  const sourceType = 'markdown';
  const text = await file.text();

  const doc = await prisma.knowledgeDoc.create({
    data: {
      companyId: user.companyId,
      title: file.name,
      content: text,
      sourceType,
      status: 'PROCESSING',
    },
  });

  vectorizeDocument(doc.id).catch((err) => {
    console.error('[Knowledge] Vectorize failed:', err.message);
  });

  return c.json({
    success: true,
    data: {
      id: doc.id,
      filename: file.name,
      status: 'processing',
      message: '文档正在处理中，完成后可查看提取结果',
    },
  }, 202);
});

// POST /knowledge/url
knowledgeRoutes.post('/url', requireRole('OWNER', 'OPERATOR'), async (c) => {
  const user = c.get('user');
  if (!user.companyId) {
    return c.json({ success: false, error: { code: '3001', message: '未配置企业信息' } }, 400);
  }

  const { url, title } = await c.req.json<{ url: string; title?: string }>();
  if (!url) {
    return c.json({ success: false, error: { code: '1001', message: '请提供 URL' } }, 400);
  }

  const doc = await prisma.knowledgeDoc.create({
    data: {
      companyId: user.companyId,
      title: title || url,
      content: '',
      sourceType: 'url',
      sourceUrl: url,
      status: 'PROCESSING',
    },
  });

  // URL 来源暂时仅创建记录，后续可扩展实际抓取
  vectorizeDocument(doc.id).catch((err) => {
    console.error('[Knowledge] Vectorize URL doc failed:', err.message);
  });

  return c.json({
    success: true,
    data: {
      id: doc.id,
      filename: title || url,
      status: 'processing',
      message: '正在抓取网页内容',
    },
  }, 202);
});

// GET /knowledge/:id
knowledgeRoutes.get('/:id', async (c) => {
  const user = c.get('user');
  const { id } = c.req.param();
  const doc = await prisma.knowledgeDoc.findFirst({
    where: { id, companyId: user.companyId! },
  });
  if (!doc) {
    return c.json({ success: false, error: { code: '1002', message: '文档不存在' } }, 404);
  }
  return c.json({ success: true, data: doc });
});

// DELETE /knowledge/:id
knowledgeRoutes.delete('/:id', requireRole('OWNER'), async (c) => {
  const user = c.get('user');
  const { id } = c.req.param();
  const doc = await prisma.knowledgeDoc.findFirst({
    where: { id, companyId: user.companyId! },
  });
  if (!doc) {
    return c.json({ success: false, error: { code: '1002', message: '文档不存在' } }, 404);
  }
  await prisma.knowledgeDoc.delete({ where: { id } });
  deleteByDocId(id).catch(() => {});
  return c.json({ success: true, data: { message: '已删除' } });
});

// POST /knowledge/search - 语义搜索
knowledgeRoutes.post('/search', async (c) => {
  const user = c.get('user');
  if (!user.companyId) {
    return c.json({ success: false, error: { code: '3001', message: '未配置企业信息' } }, 400);
  }

  const { query, limit } = await c.req.json<{ query: string; limit?: number }>();
  if (!query) {
    return c.json({ success: false, error: { code: '1001', message: '请提供搜索内容' } }, 400);
  }

  const results = await searchKnowledge(query, user.companyId, limit || 5);
  return c.json({ success: true, data: results });
});
