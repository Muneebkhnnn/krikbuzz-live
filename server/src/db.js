import { PrismaClient } from '@prisma/client';
export const db = new PrismaClient();
export const ensureDemo = () => db.match.upsert({
  where: { id: 'demo' }, update: {},
  create: { id: 'demo', title: 'Mavericks vs Titans' },
});
