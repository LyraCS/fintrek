import { Router } from 'express';
import {
  createTransactionSchema,
  idParamSchema,
  normalizeDescription,
  transactionQuerySchema,
  updateTransactionSchema,
  type TransactionInput,
  type TransactionUpdateInput,
} from '@fintrack/shared';
import { prisma } from '../db.js';
import { requireAuth, type AuthedRequest } from '../middleware/auth.js';
import { HttpError } from '../middleware/error.js';
import { validateBody, validateParams, validateQuery } from '../middleware/validate.js';
import { ownedAccount, ownedCategory, ownedTransaction, transactionDTO } from './shared.js';

export const transactionsRouter = Router();
transactionsRouter.use(requireAuth);

type Query = ReturnType<typeof transactionQuerySchema.parse>;

// Cross-field rules are checked here as well as in the update schema, because a
// PATCH can assemble an invalid combination from a valid existing row.
async function checkRelations(
  userId: string,
  values: {
    type: 'INCOME' | 'EXPENSE' | 'TRANSFER';
    accountId: string;
    destinationAccountId: string | null;
    categoryId: string | null;
  },
) {
  await ownedAccount(userId, values.accountId);
  if (values.destinationAccountId) {
    await ownedAccount(userId, values.destinationAccountId);
  }
  if (values.type === 'TRANSFER') {
    if (!values.destinationAccountId || values.destinationAccountId === values.accountId) {
      throw new HttpError(400, 'VALIDATION_ERROR', 'Transfer memerlukan akun tujuan yang berbeda.');
    }
    if (values.categoryId) {
      throw new HttpError(400, 'VALIDATION_ERROR', 'Transfer tidak boleh memiliki kategori.');
    }
    return;
  }
  if (values.destinationAccountId) {
    throw new HttpError(400, 'VALIDATION_ERROR', 'Hanya transfer yang memiliki akun tujuan.');
  }
  if (values.categoryId) {
    const category = await ownedCategory(userId, values.categoryId);
    if (category.kind !== values.type) {
      throw new HttpError(400, 'VALIDATION_ERROR', 'Jenis kategori tidak cocok dengan transaksi.');
    }
  }
}

transactionsRouter.get('/', validateQuery(transactionQuerySchema), async (req, res) => {
  const userId = (req as AuthedRequest).userId!;
  const q = res.locals.query as Query;
  const where = {
    userId,
    ...(q.accountId ? { accountId: q.accountId } : {}),
    ...(q.categoryId ? { categoryId: q.categoryId } : {}),
    ...(q.type ? { type: q.type } : {}),
    ...(q.possibleDuplicate === undefined ? {} : { possibleDuplicate: q.possibleDuplicate }),
    ...(q.from || q.to
      ? { date: { ...(q.from ? { gte: new Date(`${q.from}T00:00:00Z`) } : {}), ...(q.to ? { lte: new Date(`${q.to}T00:00:00Z`) } : {}) } }
      : {}),
  };
  const orderBy =
    q.sort === 'date' ? { date: q.order } : q.sort === 'amount' ? { amount: q.order } : { createdAt: q.order };
  const rows = await prisma.transaction.findMany({
    where,
    orderBy,
    take: q.limit,
    skip: q.offset,
  });
  res.json({ items: rows.map(transactionDTO), limit: q.limit, offset: q.offset });
});

transactionsRouter.get('/:id', validateParams(idParamSchema), async (req, res) => {
  const userId = (req as AuthedRequest).userId!;
  const { id } = req.params as { id: string };
  res.json(transactionDTO(await ownedTransaction(userId, id)));
});

transactionsRouter.post('/', validateBody(createTransactionSchema), async (req, res) => {
  const userId = (req as AuthedRequest).userId!;
  const body = req.body as TransactionInput;
  await checkRelations(userId, {
    ...body,
    destinationAccountId: body.destinationAccountId ?? null,
    categoryId: body.categoryId ?? null,
  });
  const row = await prisma.transaction.create({
    data: {
      userId,
      type: body.type,
      amount: body.amount,
      date: new Date(`${body.date}T00:00:00Z`),
      description: body.description,
      normalizedDescription: normalizeDescription(body.description),
      accountId: body.accountId,
      destinationAccountId: body.destinationAccountId ?? null,
      categoryId: body.categoryId ?? null,
    },
  });
  res.status(201).json(transactionDTO(row));
});

transactionsRouter.patch(
  '/:id',
  validateParams(idParamSchema),
  validateBody(updateTransactionSchema),
  async (req, res) => {
    const userId = (req as AuthedRequest).userId!;
    const { id } = req.params as { id: string };
    const existing = await ownedTransaction(userId, id);
    const body = req.body as TransactionUpdateInput;
    const next = {
      type: body.type ?? existing.type,
      accountId: body.accountId ?? existing.accountId,
      destinationAccountId:
        body.destinationAccountId === undefined
          ? existing.destinationAccountId
          : body.destinationAccountId,
      categoryId: body.categoryId === undefined ? existing.categoryId : body.categoryId,
    };
    await checkRelations(userId, next);
    const description = body.description ?? existing.description;
    const row = await prisma.transaction.update({
      where: { id, userId },
      data: {
        ...body,
        date: body.date ? new Date(`${body.date}T00:00:00Z`) : undefined,
        description,
        normalizedDescription: normalizeDescription(description),
      },
    });
    res.json(transactionDTO(row));
  },
);

transactionsRouter.delete('/:id', validateParams(idParamSchema), async (req, res) => {
  const userId = (req as AuthedRequest).userId!;
  const { id } = req.params as { id: string };
  await ownedTransaction(userId, id);
  await prisma.transaction.delete({ where: { id, userId } });
  res.status(204).end();
});
