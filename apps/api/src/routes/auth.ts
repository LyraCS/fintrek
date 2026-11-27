import bcrypt from 'bcryptjs';
import { Router } from 'express';
import {
  DEFAULT_EXPENSE_CATEGORIES,
  DEFAULT_INCOME_CATEGORIES,
  loginSchema,
  registerSchema,
} from '@fintrack/shared';
import { prisma } from '../db.js';
import { env } from '../env.js';
import { COOKIE_NAME, requireAuth, setAuthCookie, signToken, type AuthedRequest } from '../middleware/auth.js';
import { authLimiter } from '../middleware/rateLimit.js';
import { validateBody } from '../middleware/validate.js';

export const authRouter = Router();

authRouter.post('/register', authLimiter, validateBody(registerSchema), async (req, res) => {
  const { email, password } = req.body;

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    res.status(409).json({ error: 'EMAIL_TAKEN' });
    return;
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const user = await prisma.$transaction(async (tx) => {
    const created = await tx.user.create({ data: { email, passwordHash } });
    await tx.category.createMany({
      data: [
        ...DEFAULT_EXPENSE_CATEGORIES.map((name) => ({
          userId: created.id,
          name,
          kind: 'EXPENSE' as const,
          isDefault: true,
        })),
        ...DEFAULT_INCOME_CATEGORIES.map((name) => ({
          userId: created.id,
          name,
          kind: 'INCOME' as const,
          isDefault: true,
        })),
      ],
    });
    return created;
  });

  setAuthCookie(res, signToken(user.id));
  res.status(201).json({ id: user.id, email: user.email });
});

authRouter.post('/login', authLimiter, validateBody(loginSchema), async (req, res) => {
  const { email, password } = req.body;
  const user = await prisma.user.findUnique({ where: { email } });
  const valid = user ? await bcrypt.compare(password, user.passwordHash) : false;

  // Same response for unknown email and wrong password: no user enumeration.
  if (!user || !valid) {
    res.status(401).json({ error: 'INVALID_CREDENTIALS' });
    return;
  }

  setAuthCookie(res, signToken(user.id));
  res.json({ id: user.id, email: user.email });
});

authRouter.post('/logout', (_req, res) => {
  res.clearCookie(COOKIE_NAME, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.NODE_ENV === 'production',
    path: '/',
  });
  res.json({ ok: true });
});

authRouter.get('/me', requireAuth, async (req: AuthedRequest, res) => {
  const user = await prisma.user.findUnique({ where: { id: req.userId! } });
  if (!user) {
    res.status(404).json({ error: 'NOT_FOUND' });
    return;
  }
  res.json({ id: user.id, email: user.email, createdAt: user.createdAt });
});
