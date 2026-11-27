import { Router } from 'express';
import {
  createAccountSchema,
  idParamSchema,
  listQuerySchema,
  updateAccountSchema,
  type AccountInput,
} from '@fintrack/shared';
import { prisma } from '../db.js';
import { conflict, uniqueConflict } from '../middleware/error.js';
import { requireAuth, type AuthedRequest } from '../middleware/auth.js';
import { validateBody, validateParams, validateQuery } from '../middleware/validate.js';
import { accountDTO, ownedAccount } from './shared.js';

export const accountsRouter = Router();
accountsRouter.use(requireAuth);

accountsRouter.get('/', validateQuery(listQuerySchema), async (req, res) => {
  const userId = (req as AuthedRequest).userId!;
  const query = res.locals.query as { limit: number; offset: number };
  const rows = await prisma.account.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' },
    take: query.limit,
    skip: query.offset,
  });
  res.json({ items: rows.map(accountDTO), limit: query.limit, offset: query.offset });
});

accountsRouter.get('/:id', validateParams(idParamSchema), async (req, res) => {
  const userId = (req as AuthedRequest).userId!;
  const { id } = req.params as { id: string };
  res.json(accountDTO(await ownedAccount(userId, id)));
});

accountsRouter.post('/', validateBody(createAccountSchema), async (req, res) => {
  const userId = (req as AuthedRequest).userId!;
  const { name, type } = req.body as AccountInput;
  try {
    const row = await prisma.account.create({ data: { userId, name, type } });
    res.status(201).json(accountDTO(row));
  } catch (error) {
    uniqueConflict(error, 'ACCOUNT_NAME_TAKEN', 'Akun dengan nama itu sudah ada.');
  }
});

accountsRouter.patch(
  '/:id',
  validateParams(idParamSchema),
  validateBody(updateAccountSchema),
  async (req, res) => {
    const userId = (req as AuthedRequest).userId!;
    const { id } = req.params as { id: string };
    await ownedAccount(userId, id);
    try {
      const row = await prisma.account.update({
        where: { id, userId },
        data: req.body as Partial<AccountInput>,
      });
      res.json(accountDTO(row));
    } catch (error) {
      uniqueConflict(error, 'ACCOUNT_NAME_TAKEN', 'Akun dengan nama itu sudah ada.');
    }
  },
);

accountsRouter.delete('/:id', validateParams(idParamSchema), async (req, res) => {
  const userId = (req as AuthedRequest).userId!;
  const { id } = req.params as { id: string };
  await ownedAccount(userId, id);
  const used = await prisma.transaction.count({
    where: { userId, OR: [{ accountId: id }, { destinationAccountId: id }] },
  });
  if (used > 0) {
    throw conflict('ACCOUNT_IN_USE', 'Akun tidak dapat dihapus karena masih memiliki transaksi.');
  }
  await prisma.account.delete({ where: { id, userId } });
  res.status(204).end();
});
