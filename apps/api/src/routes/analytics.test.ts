import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import type { Prisma } from '@prisma/client';
import request from 'supertest';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../app.js';
import { signToken } from '../middleware/auth.js';

const migrationPath = fileURLToPath(
  new URL('../../prisma/migrations/20261126000000_init/migration.sql', import.meta.url),
);

const { memory, reset, seedUser, insertTx, setDb, store } = vi.hoisted(() => {
  let db: PGlite | null = null;
  const setDb = (instance: PGlite) => {
    db = instance;
  };

  type Row = Record<string, any>;
  const store: Record<string, Row[]> = {
    users: [],
    accounts: [],
    categories: [],
    transactions: [],
    rules: [],
    budgets: [],
    statementSummaries: [],
  };

  const matches = (row: Row, where: Row): boolean =>
    Object.entries(where ?? {}).every(([key, expected]) => {
      if (expected && typeof expected === 'object' && 'in' in expected) {
        return (expected.in as unknown[]).includes(row[key]);
      }
      if (expected && typeof expected === 'object' && ('gte' in expected || 'lt' in expected)) {
        const value = new Date(row[key]).getTime();
        return (
          (!('gte' in expected) || value >= new Date(expected.gte).getTime()) &&
          (!('lt' in expected) || value < new Date(expected.lt).getTime())
        );
      }
      if (expected instanceof Date && row[key] instanceof Date) {
        return expected.getTime() === row[key].getTime();
      }
      return row[key] === expected;
    });

  const table = (name: keyof typeof store) => ({
    findMany: async ({ where }: Row = {}) =>
      store[name].filter((row) => matches(row, where ?? {})),
    findFirst: async ({ where }: Row = {}) =>
      store[name].find((row) => matches(row, where ?? {})) ?? null,
    delete: async ({ where }: Row) => {
      const idx = store[name].findIndex((row) => matches(row, where ?? {}));
      if (idx < 0) throw new Error('DELETE_MISSING');
      return store[name].splice(idx, 1)[0];
    },
    upsert: async ({ where, create, update }: Row) => {
      const key = where.userId_categoryId_month;
      const existing = store[name].find(
        (row) =>
          row.userId === key.userId &&
          row.categoryId === key.categoryId &&
          new Date(row.month).getTime() === new Date(key.month).getTime(),
      );
      if (existing) {
        Object.assign(existing, update);
        return existing;
      }
      const created = { id: crypto.randomUUID(), createdAt: new Date(), ...create };
      store[name].push(created);
      return created;
    },
    groupBy: async ({ by, where, _sum }: { by: string[]; where: Row; _sum?: { amount?: boolean } }) => {
      const groups = new Map<string, { group: Row; sum: bigint }>();
      for (const row of store[name].filter((item) => matches(item, where ?? {}))) {
        const group: Row = {};
        for (const field of by) group[field] = row[field];
        const key = by.map((field) => String(group[field])).join('|');
        const found = groups.get(key);
        const amt = BigInt(row.amount ?? 0);
        if (found) found.sum += amt;
        else groups.set(key, { group, sum: amt });
      }
      return [...groups.values()].map(({ group, sum }) => ({
        ...group,
        ...(_sum?.amount ? { _sum: { amount: sum } } : {}),
      }));
    },
  });

  const memory = {
    user: table('users'),
    account: table('accounts'),
    category: table('categories'),
    transaction: table('transactions'),
    keywordRule: table('rules'),
    budget: table('budgets'),
    statementSummary: table('statementSummaries'),
    $queryRaw: async (sqlObj: Prisma.Sql) => {
      if (!db) throw new Error('PGlite not initialized');
      const sql = sqlObj.strings.reduce(
        (acc, part, idx) => (idx === 0 ? part : `${acc}$${idx}${part}`),
        '',
      );
      const params = sqlObj.values.map((val) =>
        val instanceof Date ? val.toISOString().slice(0, 10) : val,
      );
      const res = await db.query(sql, params);
      return res.rows;
    },
  };

  const reset = async () => {
    for (const rows of Object.values(store)) rows.length = 0;
    await db?.exec('TRUNCATE "Budget", "Transaction", "KeywordRule", "Category", "Account", "User" CASCADE');
  };

  const seedUser = async (userId: string, email: string, acc1: string, acc2: string, catExp: string, catInc: string) => {
    store.users.push({ id: userId, email, passwordHash: 'x', createdAt: new Date() });
    store.accounts.push(
      { id: acc1, userId, name: 'Dompet', type: 'EWALLET', createdAt: new Date() },
      { id: acc2, userId, name: 'Bank', type: 'BANK', createdAt: new Date() },
    );
    store.categories.push(
      { id: catExp, userId, name: 'Makan', kind: 'EXPENSE', isDefault: true, color: null, createdAt: new Date() },
      { id: catInc, userId, name: 'Gaji', kind: 'INCOME', isDefault: true, color: null, createdAt: new Date() },
    );
    await db!.query('INSERT INTO "User" ("id", "email", "passwordHash") VALUES ($1, $2, $3)', [userId, email, 'x']);
    await db!.query(
      'INSERT INTO "Account" ("id", "userId", "name", "type") VALUES ($1, $2, $3, $4), ($5, $2, $6, $7)',
      [acc1, userId, 'Dompet', 'EWALLET', acc2, 'Bank', 'BANK'],
    );
    await db!.query(
      'INSERT INTO "Category" ("id", "userId", "name", "kind") VALUES ($1, $2, $3, $4), ($5, $2, $6, $7)',
      [catExp, userId, 'Makan', 'EXPENSE', catInc, 'Gaji', 'INCOME'],
    );
  };

  const insertTx = async (tx: {
    userId: string;
    type: 'INCOME' | 'EXPENSE' | 'TRANSFER';
    amount: bigint;
    date: string;
    accountId: string;
    destinationAccountId?: string | null;
    categoryId?: string | null;
  }) => {
    const id = crypto.randomUUID();
    store.transactions.push({
      id,
      userId: tx.userId,
      type: tx.type,
      amount: tx.amount,
      date: new Date(`${tx.date}T00:00:00Z`),
      description: 'TEST',
      normalizedDescription: 'TEST',
      accountId: tx.accountId,
      destinationAccountId: tx.destinationAccountId ?? null,
      categoryId: tx.categoryId ?? null,
      possibleDuplicate: false,
      createdAt: new Date(),
    });
    await db!.query(
      `INSERT INTO "Transaction" ("id", "userId", "type", "amount", "date", "description", "normalizedDescription", "accountId", "destinationAccountId", "categoryId")
       VALUES ($1, $2, $3, $4, $5, 'TEST', 'TEST', $6, $7, $8)`,
      [
        id,
        tx.userId,
        tx.type,
        tx.amount.toString(),
        tx.date,
        tx.accountId,
        tx.destinationAccountId ?? null,
        tx.categoryId ?? null,
      ],
    );
  };

  return { memory, reset, seedUser, insertTx, setDb, store };
});

vi.mock('../db.js', () => ({ prisma: memory }));

const USER_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const USER_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const ACC_A1 = '11111111-1111-4111-8111-111111111111';
const ACC_A2 = '11111111-1111-4111-8111-111111111112';
const ACC_B1 = '22222222-2222-4222-8222-222222222221';
const ACC_B2 = '22222222-2222-4222-8222-222222222222';
const CAT_A_EXP = '33333333-3333-4333-8333-333333333331';
const CAT_A_INC = '33333333-3333-4333-8333-333333333332';
const CAT_B_EXP = '44444444-4444-4444-8444-444444444441';
const CAT_B_INC = '44444444-4444-4444-8444-444444444442';

const cookie = (userId: string) => `fintrack_token=${signToken(userId)}`;
const app = createApp();

beforeAll(async () => {
  const db = new PGlite();
  await db.exec(readFileSync(migrationPath, 'utf8'));
  setDb(db);
});

beforeEach(async () => {
  await reset();
  await seedUser(USER_A, 'a@example.com', ACC_A1, ACC_A2, CAT_A_EXP, CAT_A_INC);
  await seedUser(USER_B, 'b@example.com', ACC_B1, ACC_B2, CAT_B_EXP, CAT_B_INC);
});

describe('budgets and dashboard analytics', () => {
  it('excludes TRANSFER from summary, categories, and SQL monthly trend, and includes empty months', async () => {
    await insertTx({ userId: USER_A, type: 'INCOME', amount: 5_000_000n, date: '2026-11-01', accountId: ACC_A1, categoryId: CAT_A_INC });
    await insertTx({ userId: USER_A, type: 'EXPENSE', amount: 300_000n, date: '2026-11-15', accountId: ACC_A1, categoryId: CAT_A_EXP });
    await insertTx({ userId: USER_A, type: 'TRANSFER', amount: 1_000_000n, date: '2026-11-20', accountId: ACC_A1, destinationAccountId: ACC_A2 });
    await insertTx({ userId: USER_A, type: 'EXPENSE', amount: 150_000n, date: '2026-09-10', accountId: ACC_A1, categoryId: CAT_A_EXP });

    const summary = await request(app)
      .get('/api/dashboard/summary?month=2026-11')
      .set('Cookie', cookie(USER_A))
      .expect(200);
    expect(summary.body).toEqual({
      month: '2026-11',
      income: '5000000',
      expense: '300000',
      net: '4700000',
    });

    const categories = await request(app)
      .get('/api/dashboard/categories?month=2026-11')
      .set('Cookie', cookie(USER_A))
      .expect(200);
    expect(categories.body.totalExpense).toBe('300000');
    expect(categories.body.items).toHaveLength(1);
    expect(categories.body.items[0]).toMatchObject({
      categoryId: CAT_A_EXP,
      categoryName: 'Makan',
      total: '300000',
      percent: 100,
    });

    const trend = await request(app)
      .get('/api/dashboard/trend?months=4&month=2026-11')
      .set('Cookie', cookie(USER_A))
      .expect(200);
    expect(trend.body.items).toEqual([
      { month: '2026-08', income: '0', expense: '0', net: '0' },
      { month: '2026-09', income: '0', expense: '150000', net: '-150000' },
      { month: '2026-10', income: '0', expense: '0', net: '0' },
      { month: '2026-11', income: '5000000', expense: '300000', net: '4700000' },
    ]);
  });

  it('respects first and last day of month without timezone shifts', async () => {
    await insertTx({ userId: USER_A, type: 'EXPENSE', amount: 10_000n, date: '2026-10-31', accountId: ACC_A1, categoryId: CAT_A_EXP });
    await insertTx({ userId: USER_A, type: 'EXPENSE', amount: 20_000n, date: '2026-11-01', accountId: ACC_A1, categoryId: CAT_A_EXP });
    await insertTx({ userId: USER_A, type: 'EXPENSE', amount: 30_000n, date: '2026-11-30', accountId: ACC_A1, categoryId: CAT_A_EXP });
    await insertTx({ userId: USER_A, type: 'EXPENSE', amount: 40_000n, date: '2026-12-01', accountId: ACC_A1, categoryId: CAT_A_EXP });

    const nov = await request(app)
      .get('/api/dashboard/summary?month=2026-11')
      .set('Cookie', cookie(USER_A))
      .expect(200);
    expect(nov.body.expense).toBe('50000');

    const trend = await request(app)
      .get('/api/dashboard/trend?months=3&month=2026-12')
      .set('Cookie', cookie(USER_A))
      .expect(200);
    expect(trend.body.items).toEqual([
      { month: '2026-10', income: '0', expense: '10000', net: '-10000' },
      { month: '2026-11', income: '0', expense: '50000', net: '-50000' },
      { month: '2026-12', income: '0', expense: '40000', net: '-40000' },
    ]);
  });

  it('upserts and deletes budgets and reports progress over 100%', async () => {
    await request(app)
      .put('/api/budgets')
      .set('Cookie', cookie(USER_A))
      .send({ categoryId: CAT_A_INC, month: '2026-11', amount: '100000' })
      .expect(400);

    const created = await request(app)
      .put('/api/budgets')
      .set('Cookie', cookie(USER_A))
      .send({ categoryId: CAT_A_EXP, month: '2026-11', amount: '200000' })
      .expect(200);
    expect(created.body.amount).toBe('200000');

    const updated = await request(app)
      .put('/api/budgets')
      .set('Cookie', cookie(USER_A))
      .send({ categoryId: CAT_A_EXP, month: '2026-11', amount: '250000' })
      .expect(200);
    expect(updated.body.id).toBe(created.body.id);
    expect(updated.body.amount).toBe('250000');

    await insertTx({ userId: USER_A, type: 'EXPENSE', amount: 350_000n, date: '2026-11-12', accountId: ACC_A1, categoryId: CAT_A_EXP });

    const progress = await request(app)
      .get('/api/dashboard/budgets?month=2026-11')
      .set('Cookie', cookie(USER_A))
      .expect(200);
    expect(progress.body.items).toEqual([
      {
        id: created.body.id,
        categoryId: CAT_A_EXP,
        categoryName: 'Makan',
        month: '2026-11',
        limit: '250000',
        spent: '350000',
        remaining: '-100000',
        percent: 140,
        overBudget: true,
      },
    ]);

    await request(app)
      .delete(`/api/budgets/${created.body.id}`)
      .set('Cookie', cookie(USER_A))
      .expect(204);

    const afterDelete = await request(app)
      .get('/api/budgets?month=2026-11')
      .set('Cookie', cookie(USER_A))
      .expect(200);
    expect(afterDelete.body.items).toEqual([]);
  });

  it('enforces two-user isolation on every budget and dashboard endpoint', async () => {
    await insertTx({ userId: USER_B, type: 'INCOME', amount: 9_000_000n, date: '2026-11-01', accountId: ACC_B1, categoryId: CAT_B_INC });
    await insertTx({ userId: USER_B, type: 'EXPENSE', amount: 900_000n, date: '2026-11-05', accountId: ACC_B1, categoryId: CAT_B_EXP });
    const budgetB = await request(app)
      .put('/api/budgets')
      .set('Cookie', cookie(USER_B))
      .send({ categoryId: CAT_B_EXP, month: '2026-11', amount: '500000' })
      .expect(200);

    const sumA = await request(app).get('/api/dashboard/summary?month=2026-11').set('Cookie', cookie(USER_A)).expect(200);
    expect(sumA.body).toEqual({ month: '2026-11', income: '0', expense: '0', net: '0' });

    const trendA = await request(app).get('/api/dashboard/trend?months=3&month=2026-11').set('Cookie', cookie(USER_A)).expect(200);
    expect(trendA.body.items.every((i: any) => i.income === '0' && i.expense === '0')).toBe(true);

    const catA = await request(app).get('/api/dashboard/categories?month=2026-11').set('Cookie', cookie(USER_A)).expect(200);
    expect(catA.body.items).toEqual([]);

    const budA = await request(app).get('/api/dashboard/budgets?month=2026-11').set('Cookie', cookie(USER_A)).expect(200);
    expect(budA.body.items).toEqual([]);

    await request(app)
      .put('/api/budgets')
      .set('Cookie', cookie(USER_A))
      .send({ categoryId: CAT_B_EXP, month: '2026-11', amount: '100000' })
      .expect(404);

    await request(app)
      .delete(`/api/budgets/${budgetB.body.id}`)
      .set('Cookie', cookie(USER_A))
      .expect(404);

    store.statementSummaries.push(
      {
        id: 's1',
        userId: USER_A,
        accountId: ACC_A1,
        month: new Date('2026-11-01T00:00:00Z'),
        openingBalance: 819325n,
        closingBalance: 918488n,
        creditTotal: 4062000n,
        creditCount: 10,
        debitTotal: 3962837n,
        debitCount: 63,
        createdAt: new Date(),
      },
      {
        id: 's2',
        userId: USER_B,
        accountId: ACC_B1,
        month: new Date('2026-11-01T00:00:00Z'),
        openingBalance: 5000000n,
        closingBalance: 6000000n,
        creditTotal: 1000000n,
        creditCount: 1,
        debitTotal: 0n,
        debitCount: 0,
        createdAt: new Date(),
      },
    );
    const statementsA = await request(app)
      .get('/api/dashboard/statements?month=2026-11')
      .set('Cookie', cookie(USER_A))
      .expect(200);
    expect(statementsA.body.items).toEqual([
      {
        id: 's1',
        accountId: ACC_A1,
        accountName: 'Dompet',
        month: '2026-11',
        openingBalance: '819325',
        closingBalance: '918488',
        creditTotal: '4062000',
        creditCount: 10,
        debitTotal: '3962837',
        debitCount: 63,
      },
    ]);
  });
});
