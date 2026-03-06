import 'dotenv/config';
import crypto from 'crypto';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const SUPER_ADMIN_EMAIL = 'dahuilanglitao@163.com';
const SUPER_ADMIN_PASSWORD = 'P@ssword7581935';
const PASSWORD_SALT = process.env.PASSWORD_SALT || 'geo-salt-2026';

function hashPassword(password: string): string {
  return crypto.createHash('sha256').update(password + PASSWORD_SALT).digest('hex');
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
        passwordHash: hashPassword(SUPER_ADMIN_PASSWORD),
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
        passwordHash: hashPassword(SUPER_ADMIN_PASSWORD),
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
