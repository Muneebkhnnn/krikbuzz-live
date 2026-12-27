import bcrypt from 'bcryptjs';
import { db, ensureDemo } from './db.js';
const { ADMIN_EMAIL, ADMIN_PASSWORD, FAN_EMAIL, FAN_PASSWORD } = process.env;
await ensureDemo();
// Demo logins for reviewers, created only when both values are set
for (const [mail, password, name, role] of [[ADMIN_EMAIL, ADMIN_PASSWORD, 'Admin', 'admin'], [FAN_EMAIL, FAN_PASSWORD, 'Demo Fan', 'fan']]) {
  if (!mail || !password) continue;
  const email = mail.toLowerCase();
  const passwordHash = await bcrypt.hash(password, 10);
  await db.user.upsert({ where: { email }, update: { role, passwordHash }, create: { email, name, passwordHash, role } });
}
await db.$disconnect();
