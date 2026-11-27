import { Router } from 'express';
import {
  categoryQuerySchema,
  createCategorySchema,
  idParamSchema,
  updateCategorySchema,
  type CategoryInput,
} from '@fintrack/shared';
import { prisma } from '../db.js';
import { requireAuth, type AuthedRequest } from '../middleware/auth.js';
import { conflict, uniqueConflict } from '../middleware/error.js';
import { validateBody, validateParams, validateQuery } from '../middleware/validate.js';
import { categoryDTO, ownedCategory } from './shared.js';

export const categoriesRouter = Router();
categoriesRouter.use(requireAuth);

categoriesRouter.get('/', validateQuery(categoryQuerySchema), async (req, res) => {
  const userId = (req as AuthedRequest).userId!;
  const query = res.locals.query as { kind?: 'INCOME' | 'EXPENSE'; limit: number; offset: number };
  const rows = await prisma.category.findMany({
    where: { userId, ...(query.kind ? { kind: query.kind } : {}) },
    orderBy: { name: 'asc' },
    take: query.limit,
    skip: query.offset,
  });
  res.json({ items: rows.map(categoryDTO), limit: query.limit, offset: query.offset });
});

categoriesRouter.get('/:id', validateParams(idParamSchema), async (req, res) => {
  const userId = (req as AuthedRequest).userId!;
  const { id } = req.params as { id: string };
  res.json(categoryDTO(await ownedCategory(userId, id)));
});

categoriesRouter.post('/', validateBody(createCategorySchema), async (req, res) => {
  const userId = (req as AuthedRequest).userId!;
  const { name, kind, color } = req.body as CategoryInput;
  try {
    const row = await prisma.category.create({
      data: { userId, name, kind, color: color ?? null },
    });
    res.status(201).json(categoryDTO(row));
  } catch (error) {
    uniqueConflict(error, 'CATEGORY_NAME_TAKEN', 'Kategori dengan nama itu sudah ada.');
  }
});

categoriesRouter.patch(
  '/:id',
  validateParams(idParamSchema),
  validateBody(updateCategorySchema),
  async (req, res) => {
    const userId = (req as AuthedRequest).userId!;
    const { id } = req.params as { id: string };
    await ownedCategory(userId, id);
    try {
      const row = await prisma.category.update({
        where: { id, userId },
        data: req.body as Partial<CategoryInput>,
      });
      res.json(categoryDTO(row));
    } catch (error) {
      uniqueConflict(error, 'CATEGORY_NAME_TAKEN', 'Kategori dengan nama itu sudah ada.');
    }
  },
);

categoriesRouter.delete('/:id', validateParams(idParamSchema), async (req, res) => {
  const userId = (req as AuthedRequest).userId!;
  const { id } = req.params as { id: string };
  const category = await ownedCategory(userId, id);
  const [transactions, rules, budgets] = await Promise.all([
    prisma.transaction.count({ where: { userId, categoryId: id } }),
    prisma.keywordRule.count({ where: { userId, categoryId: id } }),
    prisma.budget.count({ where: { userId, categoryId: id } }),
  ]);
  if (transactions + rules + budgets > 0) {
    const reason = category.isDefault
      ? 'Kategori bawaan tidak dapat dihapus saat masih digunakan.'
      : 'Kategori tidak dapat dihapus karena masih memiliki transaksi, aturan, atau anggaran.';
    throw conflict('CATEGORY_IN_USE', reason);
  }
  await prisma.category.delete({ where: { id, userId } });
  res.status(204).end();
});
