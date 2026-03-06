import 'dotenv/config';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const email = process.argv[2];
  if (!email) {
    const users = await prisma.user.findMany({ select: { id: true, email: true, role: true }, take: 10 });
    console.log('现有用户:');
    users.forEach((u) => console.log(`  ${u.email} (${u.role})`));
    console.log('\n用法: npx tsx scripts/set-admin.ts <email>');
    return;
  }

  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    console.error(`用户 ${email} 不存在`);
    return;
  }

  await prisma.user.update({ where: { email }, data: { role: 'SUPER_ADMIN' } });
  console.log(`✓ 已将 ${email} 设置为 SUPER_ADMIN`);
}

main().finally(() => prisma.$disconnect());
