/* eslint-disable no-console */
import { PrismaClient } from '@prisma/client';

/**
 * Seeds demo data only when the database has no departments yet.
 * Safe to run on every production start.
 */
async function run() {
  const prisma = new PrismaClient();
  const departments = await prisma.department.count();
  await prisma.$disconnect();

  if (departments > 0) {
    console.log('Database already contains data; skipping seed.');
    return;
  }

  console.log('Empty database detected; seeding demo data...');
  await import('./seed');
}

run().catch((error) => {
  console.error(error);
  process.exit(1);
});
