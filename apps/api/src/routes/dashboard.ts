import { Router } from 'express';
import {
  currentJakartaMonth,
  dashboardMonthQuerySchema,
  dashboardTrendQuerySchema,
  monthBounds,
} from '@fintrack/shared';
import { prisma } from '../db.js';
import { requireAuth, type AuthedRequest } from '../middleware/auth.js';
import { validateQuery } from '../middleware/validate.js';
import { getBudgetProgress, getMonthlyTrend } from '../services/analytics.js';

export const dashboardRouter = Router();
dashboardRouter.use(requireAuth);

dashboardRouter.get('/summary', validateQuery(dashboardMonthQuerySchema), async (req, res) => {
  const userId = (req as AuthedRequest).userId!;
  const query = res.locals.query as { month?: string };
  const month = query.month ?? currentJakartaMonth();
  const { start, endExclusive } = monthBounds(month);

  const groups = await prisma.transaction.groupBy({
    by: ['type'],
    where: {
      userId,
      type: { in: ['INCOME', 'EXPENSE'] },
      date: { gte: start, lt: endExclusive },
    },
    _sum: { amount: true },
  });

  let income = BigInt(0);
  let expense = BigInt(0);
  for (const group of groups) {
    const sum = group._sum.amount ?? BigInt(0);
    if (group.type === 'INCOME') income = sum;
    else if (group.type === 'EXPENSE') expense = sum;
  }

  res.json({
    month,
    income: income.toString(),
    expense: expense.toString(),
    net: (income - expense).toString(),
  });
});

dashboardRouter.get('/trend', validateQuery(dashboardTrendQuerySchema), async (req, res) => {
  const userId = (req as AuthedRequest).userId!;
  const query = res.locals.query as { months: number; month?: string };
  const endMonth = query.month ?? currentJakartaMonth();
  const items = await getMonthlyTrend(userId, endMonth, query.months);
  res.json({ months: query.months, endMonth, items });
});

dashboardRouter.get('/categories', validateQuery(dashboardMonthQuerySchema), async (req, res) => {
  const userId = (req as AuthedRequest).userId!;
  const query = res.locals.query as { month?: string };
  const month = query.month ?? currentJakartaMonth();
  const { start, endExclusive } = monthBounds(month);

  const [groups, categories] = await Promise.all([
    prisma.transaction.groupBy({
      by: ['categoryId'],
      where: {
        userId,
        type: 'EXPENSE',
        date: { gte: start, lt: endExclusive },
      },
      _sum: { amount: true },
    }),
    prisma.category.findMany({ where: { userId, kind: 'EXPENSE' } }),
  ]);

  const categoryById = new Map(categories.map((c) => [c.id, c]));
  const totalExpense = groups.reduce((acc, g) => acc + (g._sum.amount ?? BigInt(0)), BigInt(0));

  const items = groups
    .map((group) => {
      const total = group._sum.amount ?? BigInt(0);
      const category = group.categoryId ? categoryById.get(group.categoryId) : undefined;
      const percent =
        totalExpense > BigInt(0) ? Math.round(Number((total * BigInt(100)) / totalExpense)) : 0;
      return {
        categoryId: group.categoryId,
        categoryName: category?.name ?? 'Tanpa kategori',
        color: category?.color ?? null,
        total,
        percent,
      };
    })
    .sort((a, b) => (a.total > b.total ? -1 : a.total < b.total ? 1 : 0))
    .map((item) => ({
      ...item,
      total: item.total.toString(),
    }));

  res.json({
    month,
    totalExpense: totalExpense.toString(),
    items,
  });
});

dashboardRouter.get('/budgets', validateQuery(dashboardMonthQuerySchema), async (req, res) => {
  const userId = (req as AuthedRequest).userId!;
  const query = res.locals.query as { month?: string };
  const month = query.month ?? currentJakartaMonth();
  const items = await getBudgetProgress(userId, month);
  res.json({ month, items });
});

dashboardRouter.get('/statements', validateQuery(dashboardMonthQuerySchema), async (req, res) => {
  const userId = (req as AuthedRequest).userId!;
  const query = res.locals.query as { month?: string };
  const month = query.month ?? currentJakartaMonth();
  const { start } = monthBounds(month);

  const [summaries, accounts] = await Promise.all([
    prisma.statementSummary.findMany({
      where: { userId, month: start },
      orderBy: { createdAt: 'asc' },
    }),
    prisma.account.findMany({ where: { userId } }),
  ]);

  const accountNameById = new Map(accounts.map((a) => [a.id, a.name]));
  res.json({
    month,
    items: summaries.map((s) => ({
      id: s.id,
      accountId: s.accountId,
      accountName: accountNameById.get(s.accountId) ?? 'Akun',
      month,
      openingBalance: s.openingBalance.toString(),
      closingBalance: s.closingBalance.toString(),
      creditTotal: s.creditTotal.toString(),
      creditCount: s.creditCount,
      debitTotal: s.debitTotal.toString(),
      debitCount: s.debitCount,
    })),
  });
});
