import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();

async function main() {
  const companies = await prisma.company.findMany({
    select: { id: true, name: true, users: { select: { email: true, planType: true } } },
  });
  companies.forEach(c => {
    const users = c.users.map(u => `${u.email}(${u.planType})`).join(', ') || 'no users';
    console.log(`${c.name} | id=${c.id.slice(0,8)} | users: ${users}`);
  });
}

main().finally(() => prisma.$disconnect());
