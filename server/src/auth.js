import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { db } from './db.js';

export const auth = Router();
const session = ({ id, email, name, role }) => ({
  token: jwt.sign({ id, role }, process.env.JWT_SECRET, { expiresIn: '7d' }),
  user: { id, email, name, role },
});

auth.post('/signup', async (req, res) => {
  const { email, password, name } = req.body ?? {};
  if (![email, password, name].every(v => typeof v === 'string' && v.trim()) ||
      !email.includes('@') || password.length < 6)
    return res.status(400).json({ error: 'Valid email, name and a 6+ character password required' });
  try {
    const user = await db.user.create({ data: {
      email: email.trim().toLowerCase(), name: name.trim(),
      passwordHash: await bcrypt.hash(password, 10),
    } });
    res.status(201).json(session(user));
  } catch (e) {
    if (e.code === 'P2002') return res.status(409).json({ error: 'Email already registered' });
    throw e;
  }
});

// Slows password guessing: 10 wrong tries per email per minute
const fails = new Map();
auth.post('/login', async (req, res) => {
  const { email, password } = req.body ?? {};
  const key = String(email).trim().toLowerCase();
  const recent = (fails.get(key) ?? []).filter(t => Date.now() - t < 60_000);
  if (recent.length >= 10) return res.status(429).json({ error: 'Too many attempts. Wait a minute.' });
  const user = typeof email === 'string'
    ? await db.user.findUnique({ where: { email: email.trim().toLowerCase() } }) : null;
  if (!user || !(await bcrypt.compare(String(password ?? ''), user.passwordHash)))
    return fails.set(key, [...recent, Date.now()]) && res.status(401).json({ error: 'Wrong email or password' });
  res.json(session(user));
});

export const requireRole = (...roles) => (req, res, next) => {
  try {
    req.user = jwt.verify(req.headers.authorization?.replace(/^Bearer /, ''), process.env.JWT_SECRET);
  } catch {
    return res.status(401).json({ error: 'Login required' });
  }
  if (roles.length && !roles.includes(req.user.role)) return res.status(403).json({ error: 'Forbidden' });
  next();
};
