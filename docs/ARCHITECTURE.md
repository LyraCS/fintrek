# Architecture

_Phase 1 foundation + Phase 2 UI foundation + Phase 3 CRUD/isolation +
Phase 4 import + Phase 5 budgets and dashboard analytics done._

## Layout

```
apps/api/src/
  app.ts              Express wiring, health route, error handler
  server.ts           listen() entry point
  env.ts              Zod validation of process.env at startup
  db.ts               PrismaClient singleton
  middleware/         auth (JWT cookie), validation, rate limit, error handler
  routes/auth.ts      register / login / logout / me
  routes/shared.ts    userId-scoped lookups + JSON DTOs (bigint → string)
  routes/accounts.ts  categories.ts  transactions.ts  rules.ts  budgets.ts  dashboard.ts
  routes/resources.test.ts  two-user isolation + conflict integration tests
  routes/analytics.test.ts  PGlite $queryRaw + budget/dashboard isolation tests
  routes/imports.ts   parse/confirm/sample endpoints + imports.test.ts
  services/duplicates.ts  count-based soft-duplicate flagging
  services/analytics.ts   shared budget progress + Prisma.sql monthly trend
  import/             Phase 0 parser, migration proof test, aggregateSummary.ts,
                      sampleStatement.ts (fictional PDF bytes in memory)
  import/fixtures/    fictional PDFs only
apps/api/scripts/     spike.ts, spikeReal.ts, checkRealImport.ts (aggregate-only)
packages/shared/src/index.ts
                      Zod auth + CRUD/query schemas, description normalization,
                      fingerprint key, default categories
packages/shared/src/money.ts
                      id-ID formatting + sign/label presentation
apps/api/prisma/      schema.prisma, initial migration, fictional seed
.github/workflows/ci.yml

apps/web/src/
  main.tsx            BrowserRouter + StrictMode
  App.tsx             AuthProvider + routes + RequireAuth guard
  styles.css          Tailwind v4 @theme tokens (one accent, light canvas)
  lib/api.ts          same-origin /api fetch wrapper, credentials: include
  lib/auth.tsx        session state: loading / ready / error
  components/         Button, TextField, SelectField, Amount, StateView, AppShell
  lib/useList.ts      shared loading/ready/error list hook
  pages/              Login, Register, Dashboard, Budgets, Accounts, Categories,
                      Transactions, Imports, Rules, NotFound
  importScreen.test.tsx  jsdom review-screen test
  dashboardAndBudgets.test.tsx  jsdom dashboard + budgets test
```

## Web (Phase 2)

- Vite dev server on 5173 proxies `/api` to the API (configurable with
  `API_PORT`), so cookies stay same-origin and the token is never read by JS.
- Routes are deep-linkable: `/login`, `/register`, `/`, `/transactions`,
  `/imports`, `/accounts`, `/categories`, `/rules`, plus a 404 screen. `RequireAuth` shows
  loading/error states and redirects to `/login`.
- Every amount uses `Intl.NumberFormat('id-ID')`, `tabular-nums`, right
  alignment, and a visible sign + label — income/expense are never color-only.
- Design tokens and owner overrides live in
  `design-system/fintrack/MASTER.md` and `design-system/fintrack/pages/app-shell.md`.

## Request boundaries

- `userId` comes **only** from the signed JWT in the `fintrack_token` httpOnly
  cookie. It is never accepted from a request body or query string.
- Ownership rule for all resource routes: scope every query by `userId` and
  return **404** for another user's resource, so existence is not leaked.
  `resources.test.ts` proves read/update/delete isolation with two users.
- Bodies, params and queries use shared Zod schemas; query objects are allowlists,
  so unknown sort/filter fields are stripped before reaching Prisma. `P2002`
  becomes a friendly 409; deleting an account or used category also returns 409.
- Passwords are hashed with bcryptjs (cost 12); plaintext is never logged.
  The error handler logs only the error class name.
- Auth routes share a 10-request / 15-minute rate limiter. Login returns the
  same 401 for an unknown email and a wrong password. `/api/imports/parse` has its own
  5-request / 15-minute limiter because text extraction is CPU-heavy.
- Import uploads use `multer.memoryStorage()` with a 10 MB limit and a `%PDF-` magic-byte
  check; no file is written to disk. The PDF password lives only in the parse function's
  scope: wrong or missing passwords map to a clear 400, never 500, and the value is absent
  from logs and error bodies. Confirm re-validates every row and re-checks ownership and
  duplicates before a single Prisma transaction writes anything.

## Money and transfers

- All monetary values are **integer IDR** (`BIGINT` in Prisma, `bigint` in Node).
  No floats, no decimal parsing; the client formats with `Intl.NumberFormat('id-ID')`.
- Resource DTOs convert BigInt to decimal strings before JSON serialization;
  dashboard `$queryRaw` results (Phase 5) must do the same.
- A transfer is **one** `Transaction` row with `type = TRANSFER`, `accountId`
  as source and `destinationAccountId` as destination. Transfers are excluded
  from income/expense totals by type, never by amount sign.

## Import and duplicates

- Uploaded PDFs are processed **in memory**: magic bytes `%PDF-` check, password
  held only in memory, text extracted, rows parsed, then reviewed before save.
  Nothing is persisted between `/parse` and `/confirm` except in browser memory.
- Duplicate detection is a **soft flag**, not a unique index. Matching is
  count-based: if the DB has 1 identical row and the statement has 2, only 1 is
  flagged. Flagged rows are unchecked by default in the review screen.
- `/parse` builds a Zod-validated draft in browser memory: string amounts, per-row
  `needsAttention`/`needsReview`/`possibleDuplicate`, keyword category suggestions, and
  reconciliation warnings. The review screen edits that draft locally and only `/confirm`
  writes to the database; re-importing is idempotent.
- Full import rules and trade-offs: [`IMPORT_FLOW.md`](IMPORT_FLOW.md).

## Database proof

The initial migration is applied to embedded Postgres (PGlite) in
`apps/api/src/import/migration.test.ts`, which asserts the CHECK constraints
exist and rejects violating inserts. Tests never touch Neon or production.
See [`DATABASE.md`](DATABASE.md).
