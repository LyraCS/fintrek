import { Router } from 'express';
import {
  budgetQuerySchema,
  currentJakartaMonth,
  idParamSchema,
  monthBounds,
  upsertBudgetSchema,
  type UpsertBudgetInput,
} from '@fintrack/shared';
import { prisma } from '../db.js';
import { requireAuth, type AuthedRequest } from '../middleware/auth.js';
import { HttpError } from '../middleware/error.js';
import { validateBody, validateParams, validateQuery } from '../middleware/validate.js';
import { getBudgetProgress } from '../services/analytics.js';
import { ownedBudget, ownedCategory } from './shared.js';

export const budgetsRouter = Router();
budgetsRouter.use(requireAuth);

budgetsRouter.get('/', validateQuery(budgetQuerySchema), async (req, res) => {
  const userId = (req as AuthedRequest).userId!;
  const query = res.locals.query as { month?: string };
  const month = query.month ?? currentJakartaMonth();
  const items = await getBudgetProgress(userId, month);
  res.json({ month, items });
});

budgetsRouter.put('/', validateBody(upsertBudgetSchema), async (req, res) => {
  const userId = (req as AuthedRequest).userId!;
  const { categoryId, month, amount } = req.body as UpsertBudgetInput;

  const category = await ownedCategory(userId, categoryId);
  if (category.kind !== 'EXPENSE') {
    throw new HttpError(400, 'VALIDATION_ERROR', 'Anggaran hanya untuk kategori pengeluaran.');
  }

  const { start } = monthBounds(month);
  const row = await prisma.budget.upsert({
    where: { userId_categoryId_month: { userId, categoryId, month: start } },
    create: { userId, categoryId, month: start, amount },
    update: { amount },
  });

  res.json({
    id: row.id,
    categoryId: row.categoryId,
    month: row.month.toISOString().slice(0, 7),
    amount: row.amount.toString(),
    createdAt: row.createdAt.toISOString(),
  });
});

budgetsRouter.delete('/:id', validateParams(idParamSchema), async (req, res) => {
  const userId = (req as AuthedRequest).userId!;
  const { id } = req.params as { id: string };
  await ownedBudget(userId, id);
  await prisma.budget.delete({ where: { id, userId } });
  res.status(204).end();
});
