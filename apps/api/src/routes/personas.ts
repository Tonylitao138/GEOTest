import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { requireAuth, requireRole } from '../middleware/auth';

export const personaRoutes = new Hono();

personaRoutes.use('*', requireAuth);

const createSchema = z.object({
  name: z.string().min(1).max(50),
  description: z.string().max(200).optional(),
  systemPrompt: z.string().min(10).max(2000),
});

// GET /personas
personaRoutes.get('/', async (c) => {
  const user = c.get('user');
  if (!user.companyId) {
    return c.json({ success: false, error: { code: '3001', message: '未配置企业信息' } }, 400);
  }

  const personas = await prisma.persona.findMany({
    where: { companyId: user.companyId },
    orderBy: [{ type: 'asc' }, { createdAt: 'asc' }],
  });

  return c.json({ success: true, data: personas });
});

// POST /personas
personaRoutes.post('/', requireRole('OWNER', 'OPERATOR'), zValidator('json', createSchema), async (c) => {
  const user = c.get('user');
  if (!user.companyId) {
    return c.json({ success: false, error: { code: '3001', message: '未配置企业信息' } }, 400);
  }

  const body = c.req.valid('json');
  const persona = await prisma.persona.create({
    data: {
      companyId: user.companyId,
      name: body.name,
      description: body.description,
      systemPrompt: body.systemPrompt,
      type: 'CUSTOM',
    },
  });

  return c.json({ success: true, data: persona }, 201);
});

// DELETE /personas/:id
personaRoutes.delete('/:id', requireRole('OWNER'), async (c) => {
  const user = c.get('user');
  const { id } = c.req.param();

  const persona = await prisma.persona.findFirst({
    where: { id, companyId: user.companyId! },
  });
  if (!persona) {
    return c.json({ success: false, error: { code: '1002', message: 'Persona 不存在' } }, 404);
  }
  if (persona.type === 'SYSTEM') {
    return c.json({ success: false, error: { code: '2005', message: '不能删除系统预置 Persona' } }, 403);
  }

  await prisma.persona.delete({ where: { id } });
  return c.json({ success: true, data: { message: '已删除' } });
});
