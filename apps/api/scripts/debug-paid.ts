import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();

async function main() {
  const users = await prisma.user.findMany({
    select: { id: true, email: true, role: true, planType: true, companyId: true },
  });
  console.log('All users:');
  users.forEach(u => console.log(`  ${u.email} | role=${u.role} | plan=${u.planType} | company=${u.companyId}`));

  const paid = users.filter(u => ['YEARLY_STARTER','YEARLY_PRO','YEARLY_ULTIMATE'].includes(u.planType));
  console.log(`\nPaid users: ${paid.length}`);
  paid.forEach(u => console.log(`  ${u.email} | company=${u.companyId}`));

  const companies = await prisma.company.count();
  console.log(`\nTotal companies: ${companies}`);
}

main().finally(() => prisma.$disconnect());
