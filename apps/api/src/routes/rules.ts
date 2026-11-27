import { Router } from 'express';
import {
  createRuleSchema,
  idParamSchema,
  listQuerySchema,
  updateRuleSchema,
  type RuleInput,
} from '@fintrack/shared';
import { prisma } from '../db.js';
import { requireAuth, type AuthedRequest } from '../middleware/auth.js';
import { uniqueConflict } from '../middleware/error.js';
import { validateBody, validateParams, validateQuery } from '../middleware/validate.js';
import { ownedCategory, ownedRule, ruleDTO } from './shared.js';

export const rulesRouter = Router();
rulesRouter.use(requireAuth);

rulesRouter.get('/', validateQuery(listQuerySchema), async (req, res) => {
  const userId = (req as AuthedRequest).userId!;
  const query = res.locals.query as { limit: number; offset: number };
  const rows = await prisma.keywordRule.findMany({
    where: { userId },
    orderBy: { keyword: 'asc' },
    take: query.limit,
    skip: query.offset,
  });
  res.json({ items: rows.map(ruleDTO), limit: query.limit, offset: query.offset });
});

rulesRouter.get('/:id', validateParams(idParamSchema), async (req, res) => {
  const userId = (req as AuthedRequest).userId!;
  const { id } = req.params as { id: string };
  res.json(ruleDTO(await ownedRule(userId, id)));
});

rulesRouter.post('/', validateBody(createRuleSchema), async (req, res) => {
  const userId = (req as AuthedRequest).userId!;
  const { keyword, categoryId } = req.body as RuleInput;
  await ownedCategory(userId, categoryId);
  try {
    const row = await prisma.keywordRule.create({ data: { userId, keyword, categoryId } });
    res.status(201).json(ruleDTO(row));
  } catch (error) {
    uniqueConflict(error, 'KEYWORD_TAKEN', 'Kata kunci itu sudah digunakan.');
  }
});

rulesRouter.patch(
  '/:id',
  validateParams(idParamSchema),
  validateBody(updateRuleSchema),
  async (req, res) => {
    const userId = (req as AuthedRequest).userId!;
    const { id } = req.params as { id: string };
    await ownedRule(userId, id);
    const body = req.body as Partial<RuleInput>;
    if (body.categoryId) await ownedCategory(userId, body.categoryId);
    try {
      const row = await prisma.keywordRule.update({
        where: { id, userId },
        data: body,
      });
      res.json(ruleDTO(row));
    } catch (error) {
      uniqueConflict(error, 'KEYWORD_TAKEN', 'Kata kunci itu sudah digunakan.');
    }
  },
);

rulesRouter.delete('/:id', validateParams(idParamSchema), async (req, res) => {
  const userId = (req as AuthedRequest).userId!;
  const { id } = req.params as { id: string };
  await ownedRule(userId, id);
  await prisma.keywordRule.delete({ where: { id, userId } });
  res.status(204).end();
});
