import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import { beforeAll, describe, expect, it } from 'vitest';

/**
 * Applies the REAL initial migration to an embedded Postgres (PGlite) and
 * proves the hand-written CHECK constraints by attempting violating inserts.
 * This is a dev database only; tests never touch Neon production.
 */
const migrationPath = fileURLToPath(
  new URL('../../prisma/migrations/20261126000000_init/migration.sql', import.meta.url),
);
const statementMigrationPath = fileURLToPath(
  new URL('../../prisma/migrations/20261127000000_statement_summary/migration.sql', import.meta.url),
);

const USER_ID = '11111111-1111-4111-8111-111111111111';
const ACCOUNT_1 = '22222222-2222-4222-8222-222222222222';
const ACCOUNT_2 = '33333333-3333-4333-8333-333333333333';
const CATEGORY_ID = '44444444-4444-4444-8444-444444444444';

let db: PGlite;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(await readFile(migrationPath, 'utf8'));
  await db.exec(await readFile(statementMigrationPath, 'utf8'));
  await db.query(
    'INSERT INTO "User" ("id", "email", "passwordHash") VALUES ($1, $2, $3)',
    [USER_ID, 'migration-test@example.com', 'not-a-real-hash'],
  );
  await db.query(
    'INSERT INTO "Account" ("id", "userId", "name", "type") VALUES ($1, $2, $3, $4), ($5, $2, $6, $7)',
    [ACCOUNT_1, USER_ID, 'Saku', 'EWALLET', ACCOUNT_2, 'Tabungan', 'BANK'],
  );
  await db.query(
    'INSERT INTO "Category" ("id", "userId", "name", "kind") VALUES ($1, $2, $3, $4)',
    [CATEGORY_ID, USER_ID, 'Groceries', 'EXPENSE'],
  );
});

describe('initial migration', () => {
  it('creates the expected tables, CHECK constraints and non-unique fingerprint index', async () => {
    const tables = await db.query<{ tablename: string }>(
      "SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename",
    );
    expect(tables.rows.map((row) => row.tablename)).toEqual(
      expect.arrayContaining(['User', 'Account', 'Category', 'KeywordRule', 'Transaction', 'Budget', 'StatementSummary']),
    );

    const checks = await db.query<{ conname: string }>(
      "SELECT conname FROM pg_constraint WHERE contype = 'c' ORDER BY conname",
    );
    expect(checks.rows.map((row) => row.conname)).toEqual(
      expect.arrayContaining([
        'Transaction_amount_positive_check',
        'Transaction_transfer_accounts_check',
        'Budget_amount_positive_check',
        'StatementSummary_non_negative_check',
      ]),
    );

    const index = await db.query<{ indisunique: boolean }>(
      "SELECT ix.indisunique FROM pg_index ix JOIN pg_class c ON c.oid = ix.indexrelid WHERE c.relname = 'Transaction_userId_accountId_date_amount_normalizedDescript_idx'",
    );
    expect(index.rows).toHaveLength(1);
    expect(index.rows[0].indisunique).toBe(false);
  });

  it('rejects a non-positive amount', async () => {
    await expect(
      db.query(
        `INSERT INTO "Transaction" ("id", "userId", "type", "amount", "date", "description", "normalizedDescription", "accountId")
         VALUES ($1, $2, 'EXPENSE', -1, '2026-11-02', 'x', 'X', $3)`,
        ['55555555-5555-4555-8555-555555555555', USER_ID, ACCOUNT_1],
      ),
    ).rejects.toThrow(/Transaction_amount_positive_check/);
  });

  it('rejects a destination account on a non-transfer', async () => {
    await expect(
      db.query(
        `INSERT INTO "Transaction" ("id", "userId", "type", "amount", "date", "description", "normalizedDescription", "accountId", "destinationAccountId")
         VALUES ($1, $2, 'EXPENSE', 1000, '2026-11-02', 'x', 'X', $3, $4)`,
        ['66666666-6666-4666-8666-666666666666', USER_ID, ACCOUNT_1, ACCOUNT_2],
      ),
    ).rejects.toThrow(/Transaction_transfer_accounts_check/);
  });

  it('rejects a transfer to the same account, but accepts a valid transfer', async () => {
    await expect(
      db.query(
        `INSERT INTO "Transaction" ("id", "userId", "type", "amount", "date", "description", "normalizedDescription", "accountId", "destinationAccountId")
         VALUES ($1, $2, 'TRANSFER', 1000, '2026-11-02', 'x', 'X', $3, $3)`,
        ['77777777-7777-4777-8777-777777777777', USER_ID, ACCOUNT_1],
      ),
    ).rejects.toThrow(/Transaction_transfer_accounts_check/);

    await expect(
      db.query(
        `INSERT INTO "Transaction" ("id", "userId", "type", "amount", "date", "description", "normalizedDescription", "accountId", "destinationAccountId")
         VALUES ($1, $2, 'TRANSFER', 1000, '2026-11-02', 'x', 'X', $3, $4)`,
        ['88888888-8888-4888-8888-888888888888', USER_ID, ACCOUNT_1, ACCOUNT_2],
      ),
    ).resolves.toBeDefined();
  });

  it('rejects a negative budget and negative statement summary balance', async () => {
    await expect(
      db.query(
        `INSERT INTO "Budget" ("id", "userId", "categoryId", "month", "amount")
         VALUES ($1, $2, $3, '2026-11-01', -1)`,
        ['99999999-9999-4999-8999-999999999999', USER_ID, CATEGORY_ID],
      ),
    ).rejects.toThrow(/Budget_amount_positive_check/);

    await expect(
      db.query(
        `INSERT INTO "StatementSummary" ("id", "userId", "accountId", "month", "openingBalance", "closingBalance", "updatedAt")
         VALUES ($1, $2, $3, '2026-11-01', -1, 1000, NOW())`,
        ['aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', USER_ID, ACCOUNT_1],
      ),
    ).rejects.toThrow(/StatementSummary_non_negative_check/);
  });
});
