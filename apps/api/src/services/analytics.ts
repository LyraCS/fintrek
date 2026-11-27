import { Prisma } from '@prisma/client';
import { monthBounds } from '@fintrack/shared';
import { prisma } from '../db.js';

export type BudgetProgressItem = {
  id: string;
  categoryId: string;
  categoryName: string;
  month: string;
  limit: string;
  spent: string;
  remaining: string;
  percent: number;
  overBudget: boolean;
};

export type MonthlyTrendItem = {
  month: string;
  income: string;
  expense: string;
  net: string;
};

/**
 * Shared budget-progress calculation used by both /api/budgets and
 * /api/dashboard/budgets. Counts only EXPENSE transactions in [start, endExclusive).
 */
export async function getBudgetProgress(
  userId: string,
  month: string,
): Promise<BudgetProgressItem[]> {
  const { start, endExclusive } = monthBounds(month);
  const [budgets, categories, spentGroups] = await Promise.all([
    prisma.budget.findMany({
      where: { userId, month: start },
      orderBy: { createdAt: 'asc' },
    }),
    prisma.category.findMany({
      where: { userId, kind: 'EXPENSE' },
    }),
    prisma.transaction.groupBy({
      by: ['categoryId'],
      where: {
        userId,
        type: 'EXPENSE',
        date: { gte: start, lt: endExclusive },
      },
      _sum: { amount: true },
    }),
  ]);

  const categoryNameById = new Map(categories.map((c) => [c.id, c.name]));
  const spentByCategory = new Map<string, bigint>();
  for (const group of spentGroups) {
    if (group.categoryId) {
      spentByCategory.set(group.categoryId, group._sum.amount ?? BigInt(0));
    }
  }

  return budgets.map((budget) => {
    const spent = spentByCategory.get(budget.categoryId) ?? BigInt(0);
    const remaining = budget.amount - spent;
    const percent =
      budget.amount > BigInt(0) ? Math.round(Number((spent * BigInt(100)) / budget.amount)) : 0;
    return {
      id: budget.id,
      categoryId: budget.categoryId,
      categoryName: categoryNameById.get(budget.categoryId) ?? 'Kategori',
      month,
      limit: budget.amount.toString(),
      spent: spent.toString(),
      remaining: remaining.toString(),
      percent,
      overBudget: spent > budget.amount,
    };
  });
}

/**
 * Monthly income vs expense trend for the last N months ending at `endMonth`.
 * Uses Prisma.sql + generate_series + date_trunc + FILTER so empty months
 * appear as 0 and TRANSFER rows are excluded.
 */
export async function getMonthlyTrend(
  userId: string,
  endMonth: string,
  monthsCount: number,
): Promise<MonthlyTrendItem[]> {
  const { start } = monthBounds(endMonth);
  const rows = await prisma.$queryRaw<
    Array<{ month: string; income: bigint; expense: bigint }>
  >(Prisma.sql`
    WITH months AS (
      SELECT generate_series(
        date_trunc('month', ${start}::date) - ((${monthsCount}::int - 1) * interval '1 month'),
        date_trunc('month', ${start}::date),
        interval '1 month'
      )::date AS month_start
    )
    SELECT
      to_char(m.month_start, 'YYYY-MM') AS month,
      COALESCE(SUM(t.amount) FILTER (WHERE t.type = 'INCOME'), 0)::bigint AS income,
      COALESCE(SUM(t.amount) FILTER (WHERE t.type = 'EXPENSE'), 0)::bigint AS expense
    FROM months m
    LEFT JOIN "Transaction" t
      ON t."userId" = ${userId}::uuid
      AND date_trunc('month', t.date)::date = m.month_start
      AND t.type <> 'TRANSFER'
    GROUP BY m.month_start
    ORDER BY m.month_start ASC
  `);

  return rows.map((row) => {
    const income = BigInt(row.income);
    const expense = BigInt(row.expense);
    return {
      month: row.month,
      income: income.toString(),
      expense: expense.toString(),
      net: (income - expense).toString(),
    };
  });
}
