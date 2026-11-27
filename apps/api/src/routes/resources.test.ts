import { Prisma } from '@prisma/client';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { signToken } from '../middleware/auth.js';
import { createApp } from '../app.js';

/**
 * In-memory Prisma double for route-level integration tests. It enforces the
 * same userId scoping, unique constraints and delete guards as the real schema;
 * the real migration constraints are proven separately by migration.test.ts.
 */
const { store, memory, reset } = vi.hoisted(() => {
  type Row = Record<string, any>;
  const store: Record<string, Row[]> = {
    users: [],
    accounts: [],
    categories: [],
    transactions: [],
    rules: [],
    budgets: [],
  };

  const matches = (row: Row, where: Row): boolean =>
    Object.entries(where ?? {}).every(([key, expected]) => {
      if (key === 'OR') return (expected as Row[]).some((part) => matches(row, part));
      if (expected && typeof expected === 'object' && ('gte' in expected || 'lte' in expected)) {
        const value = new Date(row[key]).getTime();
        return (
          (!('gte' in expected) || value >= new Date(expected.gte).getTime()) &&
          (!('lte' in expected) || value <= new Date(expected.lte).getTime())
        );
      }
      return row[key] === expected;
    });

  const uniqueError = () =>
    new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
      code: 'P2002',
      clientVersion: 'test',
    });

  const table = (name: keyof typeof store, unique: (row: Row, candidate: Row) => boolean) => ({
    findMany: async ({ where, orderBy, take, skip }: Row = {}) => {
      const rows = store[name].filter((row) => matches(row, where ?? {}));
      const [field] = Object.keys(orderBy ?? {});
      if (field) {
        const direction = (orderBy as Row)[field] === 'asc' ? 1 : -1;
        rows.sort((a, b) => (a[field] > b[field] ? direction : a[field] < b[field] ? -direction : 0));
      }
      return rows.slice(skip ?? 0, (skip ?? 0) + (take ?? rows.length));
    },
    findFirst: async ({ where }: Row = {}) =>
      store[name].find((row) => matches(row, where ?? {})) ?? null,
    create: async ({ data }: Row) => {
      const row = { id: crypto.randomUUID(), createdAt: new Date(), ...data };
      if (store[name].some((existing) => unique(existing, row))) throw uniqueError();
      store[name].push(row);
      return row;
    },
    update: async ({ where, data }: Row) => {
      const row = store[name].find((candidate) => matches(candidate, where ?? {}));
      if (!row) throw new Error('UPDATE_MISSING');
      if (store[name].some((other) => other !== row && unique(other, { ...row, ...data }))) {
        throw uniqueError();
      }
      Object.assign(row, data);
      return row;
    },
    delete: async ({ where }: Row) => {
      const index = store[name].findIndex((row) => matches(row, where ?? {}));
      if (index < 0) throw new Error('DELETE_MISSING');
      return store[name].splice(index, 1)[0];
    },
    count: async ({ where }: Row = {}) => store[name].filter((row) => matches(row, where ?? {})).length,
  });

  const noUnique = () => false;
  const memory = {
    user: table('users', noUnique),
    account: table(
      'accounts',
      (a, b) => a.userId === b.userId && a.name === b.name,
    ),
    category: table(
      'categories',
      (a, b) => a.userId === b.userId && a.kind === b.kind && a.name === b.name,
    ),
    transaction: table('transactions', noUnique),
    keywordRule: table(
      'rules',
      (a, b) => a.userId === b.userId && a.keyword === b.keyword,
    ),
    budget: table('budgets', noUnique),
  };

  const reset = () => {
    for (const rows of Object.values(store)) rows.length = 0;
  };

  return { store, memory, reset };
});

vi.mock('../db.js', () => ({ prisma: memory }));

const USER_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const USER_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const cookie = (userId: string) => `fintrack_token=${signToken(userId)}`;
const app = createApp();

async function account(userId: string, name: string) {
  const response = await request(app)
    .post('/api/accounts')
    .set('Cookie', cookie(userId))
    .send({ name, type: 'EWALLET' })
    .expect(201);
  return response.body.id as string;
}

async function category(userId: string, name: string, kind = 'EXPENSE') {
  const response = await request(app)
    .post('/api/categories')
    .set('Cookie', cookie(userId))
    .send({ name, kind })
    .expect(201);
  return response.body.id as string;
}

async function transaction(userId: string, accountId: string, categoryId: string) {
  const response = await request(app)
    .post('/api/transactions')
    .set('Cookie', cookie(userId))
    .send({
      type: 'EXPENSE',
      amount: '25000',
      date: '2026-11-02',
      description: 'KOPI PAGI',
      accountId,
      categoryId,
    })
    .expect(201);
  return response.body.id as string;
}

beforeEach(() => {
  reset();
  store.users.push(
    { id: USER_A, email: 'a@example.com', passwordHash: 'x', createdAt: new Date() },
    { id: USER_B, email: 'b@example.com', passwordHash: 'x', createdAt: new Date() },
  );
});

describe('two-user isolation', () => {
  it('scopes list, read, update and delete for accounts, categories, transactions and rules', async () => {
    const accountA = await account(USER_A, 'Dompet A');
    const accountB = await account(USER_B, 'Dompet B');
    const categoryA = await category(USER_A, 'Makan');
    const categoryB = await category(USER_B, 'Makan');
    const transactionA = await transaction(USER_A, accountA, categoryA);
    const transactionB = await transaction(USER_B, accountB, categoryB);
    const ruleA = await request(app)
      .post('/api/rules')
      .set('Cookie', cookie(USER_A))
      .send({ keyword: 'KOPI', categoryId: categoryA })
      .expect(201);
    const ruleB = await request(app)
      .post('/api/rules')
      .set('Cookie', cookie(USER_B))
      .send({ keyword: 'KOPI', categoryId: categoryB })
      .expect(201);

    const listA = await request(app).get('/api/accounts').set('Cookie', cookie(USER_A)).expect(200);
    expect(listA.body.items.map((row: any) => row.id)).toEqual([accountA]);
    const listB = await request(app).get('/api/accounts').set('Cookie', cookie(USER_B)).expect(200);
    expect(listB.body.items.map((row: any) => row.id)).toEqual([accountB]);

    const cases: Array<[string, string, any]> = [
      ['/api/accounts', accountB, { name: 'Diubah', type: 'BANK' }],
      ['/api/categories', categoryB, { name: 'Diubah' }],
      ['/api/transactions', transactionB, { description: 'DIUBAH' }],
      ['/api/rules', ruleB.body.id, { keyword: 'DIUBAH' }],
    ];
    for (const [path, foreignId, patch] of cases) {
      await request(app)
        .get(`${path}/${foreignId}`)
        .set('Cookie', cookie(USER_A))
        .expect(404);
      await request(app)
        .patch(`${path}/${foreignId}`)
        .set('Cookie', cookie(USER_A))
        .send(patch)
        .expect(404);
      await request(app)
        .delete(`${path}/${foreignId}`)
        .set('Cookie', cookie(USER_A))
        .expect(404);
    }

    // A's own rows survived every cross-user attempt.
    const own = await request(app).get('/api/transactions').set('Cookie', cookie(USER_A)).expect(200);
    expect(own.body.items.map((row: any) => row.id)).toEqual([transactionA]);
    expect(ruleA.body.categoryId).toBe(categoryA);
  });
});

describe('conflicts and validation', () => {
  it('returns friendly 409s for duplicate account, category and keyword names', async () => {
    const accountId = await account(USER_A, 'Dompet');
    const categoryId = await category(USER_A, 'Makan');

    const duplicateAccount = await request(app)
      .post('/api/accounts')
      .set('Cookie', cookie(USER_A))
      .send({ name: 'Dompet', type: 'CASH' })
      .expect(409);
    expect(duplicateAccount.body).toMatchObject({
      error: 'ACCOUNT_NAME_TAKEN',
      message: 'Akun dengan nama itu sudah ada.',
    });

    const duplicateCategory = await request(app)
      .post('/api/categories')
      .set('Cookie', cookie(USER_A))
      .send({ name: 'Makan', kind: 'EXPENSE' })
      .expect(409);
    expect(duplicateCategory.body.error).toBe('CATEGORY_NAME_TAKEN');

    await request(app)
      .post('/api/rules')
      .set('Cookie', cookie(USER_A))
      .send({ keyword: 'KOPI', categoryId })
      .expect(201);
    const duplicateRule = await request(app)
      .post('/api/rules')
      .set('Cookie', cookie(USER_A))
      .send({ keyword: 'KOPI', categoryId })
      .expect(409);
    expect(duplicateRule.body.error).toBe('KEYWORD_TAKEN');
    expect(accountId).toBeTruthy();
  });

  it('blocks deleting an account or a used default category and explains why', async () => {
    const accountId = await account(USER_A, 'Dompet');
    const categoryId = await category(USER_A, 'Makan');
    await transaction(USER_A, accountId, categoryId);

    const accountConflict = await request(app)
      .delete(`/api/accounts/${accountId}`)
      .set('Cookie', cookie(USER_A))
      .expect(409);
    expect(accountConflict.body).toMatchObject({
      error: 'ACCOUNT_IN_USE',
      message: expect.stringContaining('masih memiliki transaksi'),
    });

    store.categories.find((row) => row.id === categoryId)!.isDefault = true;
    const categoryConflict = await request(app)
      .delete(`/api/categories/${categoryId}`)
      .set('Cookie', cookie(USER_A))
      .expect(409);
    expect(categoryConflict.body).toMatchObject({
      error: 'CATEGORY_IN_USE',
      message: expect.stringContaining('Kategori bawaan'),
    });

    const unused = await account(USER_A, 'Kosong');
    await request(app)
      .delete(`/api/accounts/${unused}`)
      .set('Cookie', cookie(USER_A))
      .expect(204);
  });

  it('serializes bigint as a string and rejects invalid bodies and sort fields', async () => {
    const accountId = await account(USER_A, 'Dompet');
    const categoryId = await category(USER_A, 'Makan');
    const created = await request(app)
      .post('/api/transactions')
      .set('Cookie', cookie(USER_A))
      .send({
        type: 'EXPENSE',
        amount: '25000',
        date: '2026-11-02',
        description: 'KOPI',
        accountId,
        categoryId,
      })
      .expect(201);
    expect(created.body.amount).toBe('25000');
    expect(typeof created.body.amount).toBe('string');

    const listed = await request(app)
      .get('/api/transactions?sort=amount&order=asc')
      .set('Cookie', cookie(USER_A))
      .expect(200);
    expect(listed.body.items[0].amount).toBe('25000');

    await request(app)
      .post('/api/transactions')
      .set('Cookie', cookie(USER_A))
      .send({ type: 'EXPENSE', amount: 25000, date: '2026-11-02', description: 'X', accountId })
      .expect(400);
    await request(app)
      .get('/api/transactions?sort=drop_table')
      .set('Cookie', cookie(USER_A))
      .expect(400);
    const foreignAccount = await account(USER_B, 'Dompet B');
    await request(app)
      .get(`/api/transactions?unknown=1&accountId=${foreignAccount}`)
      .set('Cookie', cookie(USER_A))
      .expect(200);
  });

  it('rejects a transfer without a different destination account', async () => {
    const accountId = await account(USER_A, 'Dompet');
    const invalid = await request(app)
      .post('/api/transactions')
      .set('Cookie', cookie(USER_A))
      .send({
        type: 'TRANSFER',
        amount: '1000',
        date: '2026-11-02',
        description: 'PINDAH',
        accountId,
        destinationAccountId: accountId,
      })
      .expect(400);
    expect(invalid.body.error).toBe('VALIDATION_ERROR');
  });
});
