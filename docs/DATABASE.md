# Database

_As of 2026-11-27 (Phase 5)._

## Source of truth

- `apps/api/prisma/schema.prisma`
- `apps/api/prisma/migrations/20261126000000_init/migration.sql` (initial migration)
- `apps/api/prisma/migrations/20261127000000_statement_summary/migration.sql` (`StatementSummary` snapshot table)
- `apps/api/prisma/seed.ts` (fictional demo data only)

Enums: `AccountType` (BANK / EWALLET / CASH), `TransactionType` (INCOME /
EXPENSE / TRANSFER), `CategoryKind` (INCOME / EXPENSE).

| Table | Purpose | Key constraints |
| --- | --- | --- |
| `User` | email + bcrypt hash | unique email |
| `Account` | per-user bank / e-wallet / cash | unique `(userId, name)` |
| `Category` | income/expense categories | unique `(userId, kind, name)` |
| `KeywordRule` | keyword → category rule | unique `(userId, keyword)` |
| `Transaction` | income / expense / transfer | see below |
| `Budget` | monthly category budget | unique `(userId, categoryId, month)` |
| `StatementSummary` | monthly bank e-Statement snapshot (`SALDO AWAL`, `MUTASI CR/DB`, `SALDO AKHIR`) | unique `(userId, accountId, month)` |

Every user-owned table cascades from `User`. Transaction account foreign keys use
`ON DELETE RESTRICT`; deleting a category sets `Transaction.categoryId` to null.

## Transaction design

- `amount`: `BIGINT`, positive integer IDR.
- `date`: `@db.Date`.
- `type = TRANSFER` requires a `destinationAccountId` different from `accountId`;
  other types require it to be null. CHECK constraint enforces both directions.
- `normalizedDescription` uses the shared `normalizeDescription` rule, the same
  one the PDF parser uses, so fingerprints agree across API and DB.
- Fingerprint index `(userId, accountId, date, amount, normalizedDescription)` is
  deliberately **non-unique**: legitimate same-day identical transactions exist.
  Duplicates are a soft `possibleDuplicate` boolean set by count-based matching.

- `Transaction.date` and `Budget.month` are Postgres `DATE` columns (no time or
  timezone). Monthly queries use `[YYYY-MM-01, nextMonth-01)` bounds and `date_trunc('month', t.date)::date`
  so users in `Asia/Jakarta` never experience midnight timezone shifts on the first or
  last day of a month.
- The monthly trend query uses `Prisma.sql` with `generate_series`, `date_trunc`,
  `LEFT JOIN`, and `SUM(...) FILTER (WHERE ...)` so months with zero transactions still
  appear as `"0"`.

## Hand-written CHECK constraints in the initial migration

Prisma cannot express these, so they were appended to the generated SQL:

- `Transaction_amount_positive_check` — `amount > 0`
- `Budget_amount_positive_check` — `amount > 0`
- `Transaction_transfer_accounts_check` — transfer requires two different
  accounts; non-transfer requires no destination account
- `StatementSummary_non_negative_check` — balances and mutasi totals/counts `>= 0`

## Migration proof (local, no Neon needed)

`apps/api/src/import/migration.test.ts` applies the real migration SQL to a
PGlite (embedded Postgres) database and verifies:

- the six tables and all three CHECK constraints exist;
- the fingerprint index exists and `indisunique = false`;
- negative amounts, negative budgets, a non-transfer with a destination, and a
  transfer to the same account are all rejected, while a valid transfer inserts.

## Commands

```sh
npm run db:generate     # generate Prisma client from schema
npm run db:validate     # validate schema (needs DATABASE_URL set)
npm run db:migrate      # prisma migrate deploy against DATABASE_URL
npm run db:seed         # fictional public demo user/data
```

Separate Neon **dev** and **production** branches are required. Migrations must
be applied to the dev branch with `npm run db:migrate` before feature work
continues; production is a later phase. No real connection string is stored in
this repo. The project owner verified that the dev branch is up to date and all
three CHECK constraints exist there.
