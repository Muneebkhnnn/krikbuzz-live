import bcrypt from 'bcryptjs';
import { db, ensureDemo } from './db.js';
const { ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
await ensureDemo();
if (ADMIN_EMAIL && ADMIN_PASSWORD) {
  const email = ADMIN_EMAIL.toLowerCase();
  const passwordHash = await bcrypt.hash(ADMIN_PASSWORD, 10);
  await db.user.upsert({
    where: { email },
    update: { role: 'admin', passwordHash },
    create: { email, name: 'Admin', passwordHash, role: 'admin' },
  });
}
await db.$disconnect();
