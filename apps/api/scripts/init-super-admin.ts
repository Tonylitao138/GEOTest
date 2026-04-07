import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const SUPER_ADMIN_EMAIL = process.env.SUPER_ADMIN_EMAIL || '';
const SUPER_ADMIN_PASSWORD = process.env.SUPER_ADMIN_PASSWORD || '';

if (!SUPER_ADMIN_EMAIL || !SUPER_ADMIN_PASSWORD) {
  console.error('请设置环境变量 SUPER_ADMIN_EMAIL 和 SUPER_ADMIN_PASSWORD');
  process.exit(1);
}

async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 12);
}

async function main() {
  console.log('正在初始化超级管理员账号...');

  const existing = await prisma.user.findUnique({ where: { email: SUPER_ADMIN_EMAIL } });

  if (existing) {
    await prisma.user.update({
      where: { email: SUPER_ADMIN_EMAIL },
      data: {
        role: 'SUPER_ADMIN',
        status: 'ACTIVE',
        passwordHash: await hashPassword(SUPER_ADMIN_PASSWORD),
      },
    });
    console.log(`✓ 已更新超级管理员: ${SUPER_ADMIN_EMAIL}`);
  } else {
    const user = await prisma.user.create({
      data: {
        email: SUPER_ADMIN_EMAIL,
        role: 'SUPER_ADMIN',
        status: 'ACTIVE',
        planType: 'FREE',
        passwordHash: await hashPassword(SUPER_ADMIN_PASSWORD),
      },
    });
    await prisma.wallet.create({ data: { userId: user.id, balance: 0 } });
    console.log(`✓ 已创建超级管理员: ${SUPER_ADMIN_EMAIL}`);
  }

  console.log('完成。');
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
