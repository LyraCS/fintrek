# API

_As of 2026-11-27 (Phase 5 budgets + dashboard analytics)._

Base URL in development: `http://localhost:4000`. The web app calls these via
its same-origin `/api` proxy on `http://localhost:5173`, so the JWT cookie is
never exposed to JavaScript. The web `api()` helper prepends `/api`, so callers
pass paths like `/accounts`, not `/api/accounts`.

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| GET | `/api/health` | no | liveness check → `{"ok":true}` |
| POST | `/api/auth/register` | no | create user + 9 default categories, set cookie |
| POST | `/api/auth/login` | no | verify password, set cookie |
| POST | `/api/auth/logout` | no | clear cookie |
| GET | `/api/auth/me` | cookie | current user id/email/createdAt |
| GET | `/api/accounts` | cookie | list own accounts (`limit`, `offset`) |
| POST | `/api/accounts` | cookie | create account |
| GET | `/api/accounts/:id` | cookie | read one own account |
| PATCH | `/api/accounts/:id` | cookie | rename / change type |
| DELETE | `/api/accounts/:id` | cookie | delete if it has no transactions |
| GET | `/api/categories` | cookie | list own categories (`kind`, `limit`, `offset`) |
| POST | `/api/categories` | cookie | create category |
| GET | `/api/categories/:id` | cookie | read one own category |
| PATCH | `/api/categories/:id` | cookie | rename / change color |
| DELETE | `/api/categories/:id` | cookie | delete if unused |
| GET | `/api/transactions` | cookie | list with allowlisted filters (below) |
| POST | `/api/transactions` | cookie | create transaction |
| GET | `/api/transactions/:id` | cookie | read one own transaction |
| PATCH | `/api/transactions/:id` | cookie | update transaction |
| DELETE | `/api/transactions/:id` | cookie | delete transaction |
| GET | `/api/rules` | cookie | list keyword rules (`limit`, `offset`) |
| POST | `/api/rules` | cookie | create keyword rule |
| GET | `/api/rules/:id` | cookie | read one own rule |
| PATCH | `/api/rules/:id` | cookie | update keyword/keyword category |
| DELETE | `/api/rules/:id` | cookie | delete rule |
| GET | `/api/imports/sample` | cookie | download a fictional BCA-style PDF |
| POST | `/api/imports/parse` | cookie | parse PDF into a review draft (multipart) |
| POST | `/api/imports/confirm` | cookie | insert reviewed rows in one transaction |
| GET | `/api/budgets` | cookie | list budgets for a month with spent/limit progress |
| PUT | `/api/budgets` | cookie | upsert one budget per `(user, EXPENSE category, month)` |
| DELETE | `/api/budgets/:id` | cookie | delete own budget |
| GET | `/api/dashboard/summary` | cookie | income, expense, net for a month (excludes `TRANSFER`) |
| GET | `/api/dashboard/trend` | cookie | last `N` months via `$queryRaw` (`generate_series`) |
| GET | `/api/dashboard/categories` | cookie | expense breakdown by category for a month |
| GET | `/api/dashboard/budgets` | cookie | budget progress for a month (including `> 100%`) |
| GET | `/api/dashboard/statements` | cookie | imported e-Statement monthly snapshots (`SALDO AWAL`/`AKHIR`, `MUTASI CR/DB`) |
| ANY | `/api/*` (unknown) | — | 404 `{"error":"NOT_FOUND"}` |

## Auth contract

- Cookie name: `fintrack_token`; JWT with `sub = userId`, 7-day expiry,
  `httpOnly`, `sameSite: lax`, `secure` only when `NODE_ENV=production`, path `/`.
- Request bodies are Zod-validated: email trimmed/lowercased/max 254, password
  8–128 characters. Invalid input → `400 {"error":"VALIDATION_ERROR","issues":[...]}`.
- Duplicate email → `409 {"error":"EMAIL_TAKEN"}`.
- Wrong password or unknown email → the same `401 {"error":"INVALID_CREDENTIALS"}`.
- Missing/tampered cookie → `401 {"error":"UNAUTHORIZED"}`.
- Auth routes are rate-limited to 10 requests / 15 minutes per IP.
- Unexpected errors → `500 {"error":"INTERNAL_ERROR"}`; the server logs only the
  error class name, never messages that could contain secrets.

## Resource contract

- `userId` comes only from the signed cookie. Every list/read/update/delete is
  scoped by it; another user's ID returns `404 {"error":"NOT_FOUND"}` with the
  Indonesian message `Data tidak ditemukan.`, identical to a missing row.
- Every body and path param is parsed with the shared Zod schemas. Query strings
  are **allowlists**: unknown keys are stripped rather than forwarded to Prisma.
- `GET /api/transactions` accepts only `limit` (1–100, default 20), `offset`
  (default 0), `accountId`, `categoryId`, `type`, `from`, `to`,
  `possibleDuplicate=true|false`, `sort=date|amount|createdAt` and
  `order=asc|desc`. Any other sort value is a 400.
- Money in request bodies is a **decimal string of positive whole rupiah** (`> 0`), e.g.
  `"25000"`; `"0"`, decimals and numbers are rejected. Money in responses is also a string
  (`"amount":"25000"`) so BigInt never reaches `JSON.stringify`.
- Dates are `YYYY-MM-DD` and validated as real calendar dates.
- A `TRANSFER` requires a different `destinationAccountId` and no category.
  Other types must not carry a destination. A category's `kind` must match the
  transaction type.
- Duplicate names → `409` with a friendly `message`: `ACCOUNT_NAME_TAKEN`,
  `CATEGORY_NAME_TAKEN`, `KEYWORD_TAKEN`. Deleting an in-use account →
  `409 ACCOUNT_IN_USE`; deleting a used category (including a used default) →
  `409 CATEGORY_IN_USE`.
- Default categories are created at registration. They can be renamed but not
  deleted while transactions, rules or budgets reference them.

## Import contract (Phase 4)

- `GET /api/imports/sample` → `application/pdf` with `%PDF-` magic bytes. All values are
  invented; it is generated in memory and never read from `example/`.
- `POST /api/imports/parse` takes multipart fields: `file` (PDF), `accountId` (must belong to
  the user) and optional `password`. Requests without a cookie are 401. Uploads are held in
  `multer.memoryStorage()` (no disk writes), limited to 10 MB with one file and four fields,
  and checked for `%PDF-` magic bytes (not only MIME type). The password is
  used only in memory; it is never logged or returned. Errors: `400 INVALID_UPLOAD` (missing,
  too large or unreadable), `400 INVALID_PDF` (bad magic bytes), `400 VALIDATION_ERROR`
  (invalid ID/password length), `400 PDF_PASSWORD_REQUIRED`, `400 PDF_PASSWORD_INVALID`,
  `400 PDF_UNREADABLE`, `400 FORMAT_NOT_RECOGNIZED`,
  `404 NOT_FOUND` for a foreign account, `429 TOO_MANY_REQUESTS` (5 requests / 15 minutes).
  A password failure is always 400, never 500. Unexpected failures keep the generic
  `500 INTERNAL_ERROR`; the error handler logs only the error class name.
- Parse response: `{ accountId, period, openingBalance, closingBalance, creditTotal, creditCount,
  debitTotal, debitCount, warnings, unparsedCount, rows }`. Balances and mutasi totals are strings or `null`. Each row has `clientId`, `type`,
  `amount` (string or `null`), `date`, `description`, `accountId`, `destinationAccountId`,
  `categoryId`, `selected`, `possibleDuplicate`, `needsAttention`, `needsReview`, `issue`,
  `sourceLine`, `suggestedCategoryId`, `parsedExistingCount`, `direction` and `balance`. Every field is Zod-validated
  before the response is sent. Reconciliation failures arrive as
  `{ kind: 'reconciliation', message }` in `warnings` but do not block confirm.
- Keyword rules suggest a `categoryId` of the same kind as the row's direction; longer
  keywords win. `TRSF E-BANKING` rows start `needsReview: true`. Rows with a non-integer
  rupiah amount have `amount: null`, `needsAttention: true` and cannot be confirmed until
  edited. Duplicate flags are count-based against existing rows for the same account;
  flagged and needs-attention rows start unselected.
- `POST /api/imports/confirm` takes `{ accountId, rows, statementSummary? }` where `rows` may be empty. Every
  row is re-validated with the shared Zod schemas (`amount > 0`), and `accountId`,
  `destinationAccountId` and `categoryId` must belong to the user (otherwise 404, identical
  to a missing resource). Duplicates are re-counted server-side against each row's
  `parsedExistingCount` baseline: rows added after `/parse` (from a concurrent import or a
  double-submit of the exact same payload) are skipped, while a legitimate 2nd identical
  same-day row is inserted. Inserts happen in one Prisma transaction, so an invalid row
  anywhere in the batch inserts nothing. Response: `{"created":N,"skipped":M}`. Nothing is
  persisted at `/parse`; re-importing after a successful confirm selects nothing and a confirm
  with an empty selection or double-submit inserts nothing.

## Budgets and dashboard contract (Phase 5)

- `GET /api/budgets?month=YYYY-MM`, `PUT /api/budgets`, and `DELETE /api/budgets/:id`
  manage one monthly limit per `(userId, EXPENSE category, month)`. `PUT` rejects
  `INCOME` categories with `400 VALIDATION_ERROR` and returns `404 NOT_FOUND` for
  another user's category.
- All dashboard endpoints (`/summary`, `/trend`, `/categories`, `/budgets`) scope every
  query by `userId` from the JWT, exclude `TRANSFER` rows, and convert every `BigInt`
  (including `$queryRaw` sums) to decimal strings.
- `month` defaults to the current `Asia/Jakarta` month (`YYYY-MM`). Month filtering uses
  half-open UTC `DATE` bounds `[YYYY-MM-01, nextMonth-01)` so the first and last days of
  a month are always included without timezone drift.

## Local smoke check (no real database required)

```sh
DATABASE_URL='postgresql://placeholder:placeholder@localhost:5432/fintrack' \
JWT_SECRET='local-smoke-secret-at-least-32-characters' \
PORT=4010 npm run start:api
```

In another shell:

```sh
curl -s http://localhost:4010/api/health                       # {"ok":true}
curl -s -i http://localhost:4010/api/auth/me                   # 401 UNAUTHORIZED
curl -s -i -X POST http://localhost:4010/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"bad","password":"x"}'                          # 400 VALIDATION_ERROR
```

The resource routes require a valid cookie; the isolation proof lives in
`apps/api/src/routes/resources.test.ts` and uses an in-memory Prisma double.
