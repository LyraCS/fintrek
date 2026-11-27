import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../app.js';
import { buildFictionalStatement } from '../import/fixtures/fictionalStatements.js';
import { signToken } from '../middleware/auth.js';

// The limiter is verified by its configuration in imports.ts; tests disable it
// so many parses can run in one process without hitting the 15-minute window.
vi.mock('express-rate-limit', () => ({
  default: () => (_req: unknown, _res: unknown, next: () => void) => next(),
}));

// No encryption tool is available for fixtures, so password handling is tested
// at the route boundary: a real fictional PDF plus a controlled PasswordException.
let requirePassword = false;
vi.mock('../import/textLines.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../import/textLines.js')>();
  return {
    ...actual,
    extractLines: async (input: { data: Buffer; password?: string }) => {
      if (requirePassword && input.password === undefined) {
        throw new actual.PasswordException('No password given');
      }
      if (input.password !== undefined && input.password !== 'Fiktif123!') {
        throw new actual.PasswordException('Incorrect Password');
      }
      return actual.extractLines({ data: input.data });
    },
  };
});

const { store, memory, reset } = vi.hoisted(() => {
  type Row = Record<string, any>;
  const store: Record<string, Row[]> = {
    users: [],
    accounts: [],
    categories: [],
    rules: [],
    transactions: [],
    budgets: [],
    statementSummaries: [],
  };

  const matches = (row: Row, where: Row): boolean =>
    Object.entries(where ?? {}).every(([key, expected]) => row[key] === expected);

  const table = (name: keyof typeof store) => ({
    findFirst: async ({ where }: Row = {}) =>
      store[name].find((row) => matches(row, where ?? {})) ?? null,
    findMany: async ({ where }: Row = {}) => store[name].filter((row) => matches(row, where ?? {})),
    create: async ({ data }: Row) => {
      const row = { id: crypto.randomUUID(), createdAt: new Date(), ...data };
      store[name].push(row);
      return row;
    },
    count: async ({ where }: Row = {}) => store[name].filter((row) => matches(row, where ?? {})).length,
    groupBy: async ({ by, where }: { by: string[]; where: Row }) => {
      const groups = new Map<string, { group: Row; count: number }>();
      for (const row of store[name].filter((item) => matches(item, where ?? {}))) {
        const group: Row = {};
        for (const field of by) group[field] = row[field];
        const key = by.map((field) => String(group[field])).join('|');
        const found = groups.get(key);
        if (found) found.count += 1;
        else groups.set(key, { group, count: 1 });
      }
      return [...groups.values()].map(({ group, count }) => ({ ...group, _count: { _all: count } }));
    },
  });

  const memory = {
    user: table('users'),
    account: table('accounts'),
    category: table('categories'),
    keywordRule: table('rules'),
    transaction: table('transactions'),
    budget: table('budgets'),
    statementSummary: {
      upsert: async ({ where, create, update }: Row) => {
        const key = where.userId_accountId_month;
        const existing = store.statementSummaries.find(
          (row) =>
            row.userId === key.userId &&
            row.accountId === key.accountId &&
            new Date(row.month).getTime() === new Date(key.month).getTime(),
        );
        if (existing) {
          Object.assign(existing, update);
          return existing;
        }
        const created = { id: crypto.randomUUID(), createdAt: new Date(), updatedAt: new Date(), ...create };
        store.statementSummaries.push(created);
        return created;
      },
    },
    $transaction: async (operations: Promise<unknown>[]) => Promise.all(operations),
  };
  const reset = () => {
    for (const rows of Object.values(store)) rows.length = 0;
  };
  return { store, memory, reset };
});

vi.mock('../db.js', () => ({ prisma: memory }));

const USER_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const USER_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const ACCOUNT_A = '11111111-1111-4111-8111-111111111111';
const ACCOUNT_B = '22222222-2222-4222-8222-222222222222';
const CATEGORY_A = '33333333-3333-4333-8333-333333333333';
const CATEGORY_B = '44444444-4444-4444-8444-444444444444';

const cookie = (userId: string) => `fintrack_token=${signToken(userId)}`;
const app = createApp();

const upload = (userId: string, data: Buffer, password?: string) => {
  const requestBuilder = request(app)
    .post('/api/imports/parse')
    .set('Cookie', cookie(userId))
    .field('accountId', ACCOUNT_A)
    .attach('file', data, { filename: 'fiktif.pdf', contentType: 'application/pdf' });
  return password ? requestBuilder.field('password', password) : requestBuilder;
};

beforeEach(() => {
  reset();
  requirePassword = false;
  store.users.push(
    { id: USER_A, email: 'a@example.com', passwordHash: 'x', createdAt: new Date() },
    { id: USER_B, email: 'b@example.com', passwordHash: 'x', createdAt: new Date() },
  );
  store.accounts.push(
    { id: ACCOUNT_A, userId: USER_A, name: 'Utama', type: 'BANK', createdAt: new Date() },
    { id: ACCOUNT_B, userId: USER_B, name: 'Asing', type: 'BANK', createdAt: new Date() },
  );
  store.categories.push(
    { id: CATEGORY_A, userId: USER_A, name: 'Makan', kind: 'EXPENSE', isDefault: false, createdAt: new Date() },
    { id: CATEGORY_B, userId: USER_B, name: 'Makan', kind: 'EXPENSE', isDefault: false, createdAt: new Date() },
  );
});

async function parsedRows(userId: string) {
  const response = await upload(userId, await buildFictionalStatement('basic')).expect(200);
  return response.body.rows as Record<string, any>[];
}

describe('POST /api/imports/parse', () => {
  it('parses a fictional PDF into validated string amounts and warnings', async () => {
    const response = await upload(USER_A, await buildFictionalStatement('basic')).expect(200);

    expect(response.body.accountId).toBe(ACCOUNT_A);
    expect(response.body.rows).toHaveLength(6);
    expect(response.body.warnings).toHaveLength(0);
    expect(response.body.openingBalance).toBe('2450000');
    expect(response.body.creditTotal).toBe('150000');
    expect(response.body.creditCount).toBe(10);
    expect(response.body.debitTotal).toBe('245500');
    expect(response.body.debitCount).toBe(63);
    expect(typeof response.body.rows[0].amount).toBe('string');
    expect(response.body.rows[0].amount).toBe('75000');
    expect(response.body.rows[0].needsReview).toBe(true); // TRSF E-BANKING
    expect(response.body.rows[1].selected).toBe(true);
  });

  it('accepts a correct PDF password and returns a clear 400 for a missing or wrong one', async () => {
    const data = await buildFictionalStatement('basic');
    requirePassword = true;

    const missing = await upload(USER_A, data).expect(400);
    expect(missing.body).toMatchObject({
      error: 'PDF_PASSWORD_REQUIRED',
      message: 'PDF ini dilindungi kata sandi. Masukkan kata sandinya.',
    });

    const right = await upload(USER_A, data, 'Fiktif123!').expect(200);
    expect(right.body.rows).toHaveLength(6);

    const wrong = await upload(USER_A, data, 'Salah123!').expect(400);
    expect(wrong.body).toMatchObject({
      error: 'PDF_PASSWORD_INVALID',
      message: 'Kata sandi PDF salah.',
    });
    expect(JSON.stringify(wrong.body)).not.toContain('Salah123!');
  });

  it('returns 400 PDF_UNREADABLE for a malformed PDF and logs only error class + code', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const malformed = Buffer.from('%PDF-1.4\nthis is corrupted pdf content %%EOF', 'latin1');
    const response = await upload(USER_A, malformed).expect(400);
    expect(response.body.error).toBe('PDF_UNREADABLE');
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy.mock.calls[0]).toEqual(['Import parse failed:', expect.any(String), 'PDF_UNREADABLE']);
    spy.mockRestore();
  });

  it('returns 400 FORMAT_NOT_RECOGNIZED for a valid PDF without BCA statement structure', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const response = await upload(USER_A, await buildFictionalStatement('unrecognized')).expect(400);
    expect(response.body.error).toBe('FORMAT_NOT_RECOGNIZED');
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy.mock.calls[0]).toEqual(['Import parse failed:', 'HttpError', 'FORMAT_NOT_RECOGNIZED']);
    spy.mockRestore();
  });

  it('turns zero-amount and missing-date rows into needsAttention rows without throwing 500', async () => {
    const response = await upload(
      USER_A,
      await buildFictionalStatement('zero-and-missing-date'),
    ).expect(200);

    expect(response.body.rows).toHaveLength(2);
    const [zeroRow, missingDateRow] = response.body.rows;
    expect(zeroRow).toMatchObject({
      amount: null,
      needsAttention: true,
      selected: false,
    });
    expect(zeroRow.issue).toContain('lebih dari 0');

    expect(missingDateRow).toMatchObject({
      date: '1970-01-01',
      amount: '25000',
      needsAttention: true,
      selected: false,
    });
    expect(missingDateRow.issue).toContain('Tanggal tidak valid');
  });

  it('rejects non-PDF bytes and an oversized upload', async () => {
    const notPdf = await upload(USER_A, Buffer.from('this is not a pdf')).expect(400);
    expect(notPdf.body.error).toBe('INVALID_PDF');

    const tooBig = await upload(USER_A, Buffer.alloc(10 * 1024 * 1024 + 1, 0x41)).expect(400);
    expect(tooBig.body.error).toBe('INVALID_UPLOAD');
    expect(tooBig.body.message).toContain('Berkas terlalu besar');
  });

  it('flags only the first of two identical statement rows when one exists in DB, and saves the second', async () => {
    const initial = await upload(USER_A, await buildFictionalStatement('duplicate-same-day')).expect(200);
    const coffee = initial.body.rows.find((row: Record<string, any>) =>
      String(row.description).includes('Kedai Kopi Awan'),
    );
    expect(coffee).toBeTruthy();

    store.transactions.push({
      id: 'existing-coffee',
      userId: USER_A,
      accountId: ACCOUNT_A,
      date: new Date(`${coffee.date}T00:00:00Z`),
      amount: BigInt(coffee.amount),
      normalizedDescription: coffee.description.toUpperCase(),
      possibleDuplicate: false,
    });

    const reparsed = await upload(USER_A, await buildFictionalStatement('duplicate-same-day')).expect(200);
    const matches = (reparsed.body.rows as Record<string, any>[]).filter(
      (row) => row.description === coffee.description,
    );
    expect(matches).toHaveLength(2);
    expect(matches[0].possibleDuplicate).toBe(true);
    expect(matches[0].selected).toBe(false);
    expect(matches[0].parsedExistingCount).toBe(1);
    expect(matches[1].possibleDuplicate).toBe(false);
    expect(matches[1].selected).toBe(true);
    expect(matches[1].parsedExistingCount).toBe(1);

    const selected = (reparsed.body.rows as Record<string, any>[]).filter((row) => row.selected);
    expect(selected).toHaveLength(2); // 2nd coffee + BIAYA ADM
    const confirmed = await request(app)
      .post('/api/imports/confirm')
      .set('Cookie', cookie(USER_A))
      .send({ accountId: ACCOUNT_A, rows: selected })
      .expect(200);
    expect(confirmed.body).toEqual({ created: 2, skipped: 0 });
    expect(store.transactions).toHaveLength(3);
  });

  it('uses keyword rules to suggest a category of the matching kind', async () => {
    store.rules.push({
      id: 'rule1',
      userId: USER_A,
      keyword: 'INTERCHANGE',
      categoryId: CATEGORY_A,
      createdAt: new Date(),
    });
    const rows = await parsedRows(USER_A);
    const suggested = rows.find((row) => row.description.includes('INTERCHANGE'));
    expect(suggested?.suggestedCategoryId).toBe(CATEGORY_A);
    expect(suggested?.categoryId).toBe(CATEGORY_A);
  });
});

describe('POST /api/imports/confirm', () => {
  const confirm = (userId: string, rows: Record<string, any>[]) =>
    request(app)
      .post('/api/imports/confirm')
      .set('Cookie', cookie(userId))
      .send({ accountId: ACCOUNT_A, rows });

  it('inserts all selected rows once and is idempotent on a second import', async () => {
    const first = await parsedRows(USER_A);
    const selected = first.filter((row) => row.selected);
    expect(selected.length).toBeGreaterThan(0);

    const saved = await confirm(USER_A, selected).expect(200);
    expect(saved.body).toMatchObject({ created: selected.length, skipped: 0 });
    expect(store.transactions).toHaveLength(selected.length);

    const again = await parsedRows(USER_A);
    expect(again.filter((row) => row.selected)).toHaveLength(0);
    const noop = await confirm(USER_A, []).expect(200);
    expect(noop.body).toEqual({ created: 0, skipped: 0 });
    expect(store.transactions).toHaveLength(selected.length);
  });

  it('inserts nothing on a double-submit of the exact same confirm payload', async () => {
    const rows = await parsedRows(USER_A);
    const selected = rows.filter((row) => row.selected);

    const first = await confirm(USER_A, selected).expect(200);
    expect(first.body).toEqual({ created: selected.length, skipped: 0 });

    const second = await confirm(USER_A, selected).expect(200);
    expect(second.body).toEqual({ created: 0, skipped: selected.length });
    expect(store.transactions).toHaveLength(selected.length);
  });

  it('re-checks duplicates server-side when the client draft is stale', async () => {
    const rows = await parsedRows(USER_A);
    await confirm(USER_A, [rows[1]]).expect(200);
    const stale = { ...rows[1], possibleDuplicate: false };
    const result = await confirm(USER_A, [stale]).expect(200);
    expect(result.body).toEqual({ created: 0, skipped: 1 });
    expect(store.transactions).toHaveLength(1);
  });

  it('returns 404 when user B imports into user A account or category', async () => {
    const rows = await parsedRows(USER_A);

    const account = await confirm(USER_B, rows.filter((row) => row.selected)).expect(404);
    expect(account.body.error).toBe('NOT_FOUND');

    const mine = { ...rows[1], categoryId: CATEGORY_B };
    const category = await confirm(USER_A, [mine]).expect(404);
    expect(category.body.error).toBe('NOT_FOUND');

    const destination = {
      ...rows[1],
      type: 'TRANSFER',
      categoryId: null,
      destinationAccountId: ACCOUNT_B,
    };
    await confirm(USER_A, [destination]).expect(404);

    expect(store.transactions).toHaveLength(0);
  });

  it('re-validates every row and rejects a zero, non-integer, or null amount', async () => {
    const rows = await parsedRows(USER_A);
    const badAmount = await confirm(USER_A, [{ ...rows[1], amount: '12.5' }]).expect(400);
    expect(badAmount.body.error).toBe('VALIDATION_ERROR');

    const zeroAmount = await confirm(USER_A, [{ ...rows[1], amount: '0' }]).expect(400);
    expect(zeroAmount.body.error).toBe('VALIDATION_ERROR');

    const badType = await confirm(USER_A, [
      { ...rows[1], amount: null },
    ]).expect(400);
    expect(badType.body.error).toBe('VALIDATION_ERROR');
    expect(store.transactions).toHaveLength(0);
  });

  it('inserts nothing if one row in the batch is invalid', async () => {
    const rows = await parsedRows(USER_A);
    const valid = rows[1];
    await confirm(USER_A, [valid, { ...rows[2], categoryId: CATEGORY_B }]).expect(404);
    expect(store.transactions).toHaveLength(0);
  });

  it('upserts statementSummary when provided on confirm', async () => {
    const rows = await parsedRows(USER_A);
    const selected = rows.filter((row) => row.selected);
    await request(app)
      .post('/api/imports/confirm')
      .set('Cookie', cookie(USER_A))
      .send({
        accountId: ACCOUNT_A,
        rows: selected,
        statementSummary: {
          month: '2026-03',
          openingBalance: '2450000',
          closingBalance: '2354500',
          creditTotal: '150000',
          creditCount: 10,
          debitTotal: '245500',
          debitCount: 63,
        },
      })
      .expect(200);
    expect(store.statementSummaries).toHaveLength(1);
    expect(store.statementSummaries[0]).toMatchObject({
      userId: USER_A,
      accountId: ACCOUNT_A,
      openingBalance: 2450000n,
      closingBalance: 2354500n,
      creditCount: 10,
      debitCount: 63,
    });
  });
});

describe('GET /api/imports/sample', () => {
  it('serves a fictional PDF with the right magic bytes', async () => {
    const response = await request(app)
      .get('/api/imports/sample')
      .set('Cookie', cookie(USER_A))
      .expect(200);
    expect(response.headers['content-type']).toContain('application/pdf');
    expect(response.body.subarray(0, 5).toString('latin1')).toBe('%PDF-');
  });
});
