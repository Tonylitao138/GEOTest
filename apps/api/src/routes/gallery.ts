import { Hono } from 'hono';
import { prisma } from '../lib/prisma';
import { requireAuth, requireRole } from '../middleware/auth';
import { checkStorageQuota } from '../lib/quota';
import * as fs from 'fs';
import * as path from 'path';
import * as crypto from 'crypto';

export const galleryRoutes = new Hono();

galleryRoutes.use('*', requireAuth);

const UPLOAD_DIR = path.resolve(__dirname, '../../uploads');

if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

// POST /gallery/upload  (multipart/form-data)
galleryRoutes.post('/upload', requireRole('OWNER', 'OPERATOR'), async (c) => {
  const user = c.get('user');
  if (!user.companyId) {
    return c.json({ success: false, error: { code: '3001', message: '未配置企业信息' } }, 400);
  }

  const formData = await c.req.formData();
  const albumName = (formData.get('albumName') as string) || '默认相册';
  const files = formData.getAll('files') as File[];

  if (!files.length) {
    return c.json({ success: false, error: { code: '4001', message: '请选择要上传的图片' } }, 400);
  }

  // 计算本次有效上传总大小（过滤非图片和超限单文件）
  const validFiles = files.filter((f) => f.type.startsWith('image/') && f.size <= 10 * 1024 * 1024);
  if (!validFiles.length) {
    return c.json({ success: false, error: { code: '4001', message: '没有有效的图片文件（仅支持图片，单文件 ≤10MB）' } }, 400);
  }
  const totalUploadBytes = validFiles.reduce((s, f) => s + f.size, 0);

  // 存储配额检查（超管不限）
  const storageCheck = await checkStorageQuota(user.userId, user.planType, user.companyId, totalUploadBytes);
  if (!storageCheck.allowed) {
    return c.json({
      success: false,
      error: {
        code: '4003',
        message: `存储空间不足（已用 ${storageCheck.usedMB} MB / ${storageCheck.limitMB} MB），请删除旧图片或升级套餐`,
      },
    }, 403);
  }

  const results = [];
  for (const file of validFiles) {

    const ext = file.name.split('.').pop() || 'jpg';
    const savedName = `${crypto.randomUUID()}.${ext}`;
    const savedPath = path.join(UPLOAD_DIR, savedName);
    const buffer = Buffer.from(await file.arrayBuffer());
    fs.writeFileSync(savedPath, buffer);

    const record = await prisma.galleryImage.create({
      data: {
        companyId: user.companyId,
        albumName,
        fileName: file.name,
        filePath: `/uploads/${savedName}`,
        fileSize: file.size,
        mimeType: file.type,
      },
    });
    results.push(record);
  }

  return c.json({ success: true, data: results }, 201);
});

// GET /gallery
galleryRoutes.get('/', async (c) => {
  const user = c.get('user');
  if (!user.companyId) {
    return c.json({ success: true, data: { albums: [], images: [] } });
  }

  const images = await prisma.galleryImage.findMany({
    where: { companyId: user.companyId },
    orderBy: { createdAt: 'desc' },
  });

  const albumMap = new Map<string, number>();
  for (const img of images) {
    albumMap.set(img.albumName, (albumMap.get(img.albumName) || 0) + 1);
  }
  const albums = Array.from(albumMap.entries()).map(([name, count]) => ({ name, count }));

  return c.json({ success: true, data: { albums, images } });
});

// GET /gallery/images?album=xxx
galleryRoutes.get('/images', async (c) => {
  const user = c.get('user');
  if (!user.companyId) {
    return c.json({ success: true, data: [] });
  }
  const album = c.req.query('album');
  const images = await prisma.galleryImage.findMany({
    where: { companyId: user.companyId, ...(album ? { albumName: album } : {}) },
    orderBy: { createdAt: 'desc' },
  });
  return c.json({ success: true, data: images });
});

// DELETE /gallery/:id
galleryRoutes.delete('/:id', requireRole('OWNER', 'OPERATOR'), async (c) => {
  const user = c.get('user');
  const { id } = c.req.param();

  const img = await prisma.galleryImage.findFirst({
    where: { id, companyId: user.companyId! },
  });
  if (!img) {
    return c.json({ success: false, error: { code: '1002', message: '图片不存在' } }, 404);
  }

  const fullPath = path.join(UPLOAD_DIR, path.basename(img.filePath));
  if (fs.existsSync(fullPath)) {
    fs.unlinkSync(fullPath);
  }

  await prisma.galleryImage.delete({ where: { id } });
  return c.json({ success: true, data: { message: '已删除' } });
});

// DELETE /gallery/album/:name
galleryRoutes.delete('/album/:name', requireRole('OWNER'), async (c) => {
  const user = c.get('user');
  const albumName = decodeURIComponent(c.req.param('name'));

  const images = await prisma.galleryImage.findMany({
    where: { companyId: user.companyId!, albumName },
  });

  for (const img of images) {
    const fullPath = path.join(UPLOAD_DIR, path.basename(img.filePath));
    if (fs.existsSync(fullPath)) fs.unlinkSync(fullPath);
  }

  await prisma.galleryImage.deleteMany({
    where: { companyId: user.companyId!, albumName },
  });

  return c.json({ success: true, data: { message: '相册已删除' } });
});
