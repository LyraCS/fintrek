# Fintrack

A free-to-run Indonesian (IDR) personal finance tracker that turns text-based BCA e-Statement PDFs into reviewed, categorized transactions and SQL-backed monthly analytics.

## Features

- **In-memory PDF statement import:** Upload a text-based BCA e-Statement PDF (optional password in memory only), review/edit/re-categorize rows, convert `TRSF E-BANKING` candidates into `TRANSFER` rows, and save in a single database transaction.
- **Count-based duplicate protection:** Flags matching rows (`possibleDuplicate`) without rejecting legitimate identical same-day purchases; re-checks against a parse-time baseline at confirm so double-submits are idempotent.
- **Integer-rupiah accounting & single-row transfers:** Stores IDR as PostgreSQL `BIGINT` (sent as strings in JSON) and models transfers as one `TRANSFER` row excluded from income/expense totals.
- **Budgets & SQL analytics:** Monthly per-category expense budgets (including over-100% alerts), monthly income/expense trends (`$queryRaw` with `generate_series`, `date_trunc`, `FILTER`), category breakdowns, and accessible table alternatives alongside Recharts graphs.
- **Multi-user isolation & security:** JWT in `httpOnly` cookie, bcryptjs (cost 12), Zod validation at every boundary, `userId`-scoped queries returning `404` on foreign IDs, helmet, and rate-limited auth/parse routes.

## Screenshots

- *Dashboard & monthly trend (desktop & 375px):* `docs/screenshots/dashboard.png` *(placeholder — capture after deploy)*
- *PDF import review table:* `docs/screenshots/import-review.png` *(placeholder — capture after deploy)*
- *Monthly budgets & over-limit progress:* `docs/screenshots/budgets.png` *(placeholder — capture after deploy)*

## Public Demo Login (Intentionally Public)

> **Note:** The credentials below are **intentionally public** for portfolio reviewers and point only to fictional demo data seeded by `npm run db:seed`. Do not store real personal data in this account.

- **Email:** `demo@fintrack.local`
- **Password:** `Demo1234!`

## How PDF Import Works & Limitations

1. **Upload & validation:** `POST /api/imports/parse` reads the multipart PDF into memory (`multer.memoryStorage()`, 10 MB limit, `%PDF-` magic-byte check, 5 req / 15 min rate limit). Nothing is written to disk.
2. **Extraction:** `pdf-parse` v2 extracts text lines in memory (with any password scoped only to the parse call). `BcaSpikeExtractor` groups multi-line rows, resolves `dd/mm` dates from `PERIODE : <BULAN> <TAHUN>`, matches keyword rules, and reconciles opening/closing balances.
3. **Browser review & confirm:** Drafts live in React state only (refreshing discards them). `POST /api/imports/confirm` re-validates every row with Zod, verifies ownership, re-checks duplicates, and inserts in one `prisma.$transaction`.

**Limitations:**
- Supports **text-based** BCA e-Statement PDFs only; scanned/image PDFs have no text layer.
- `dd/mm` dates assume the statement's `PERIODE` year and month (December → January rollover is not handled).
- Balance reconciliation is informational (warnings do not block confirm if a row was skipped or unparsed).

## Architecture

```mermaid
flowchart LR
  Web["React + Vite + Tailwind (apps/web)"] -->|"/api/* (same-origin cookie)"| API["Express 5 + Zod (apps/api)"]
  API -->|"Prisma 6.12.0 + $queryRaw"| DB["PostgreSQL (Neon dev / prod)"]
  API -->|"In-memory Buffer"| PDF["pdf-parse v2 + BcaSpikeExtractor"]
  Shared["@fintrack/shared (Zod + IDR money)"] --> Web
  Shared --> API
```

## Start here

```sh
npm install
cp .env.example .env    # fill dev-only DATABASE_URL and JWT_SECRET
npm run db:generate
npm run db:migrate
npm run db:seed         # optional: fictional demo user (relative dates)
npm run dev:api         # terminal 1: http://localhost:4000
npm run dev:web         # terminal 2: http://localhost:5173
```

Checks: `npm run typecheck`, `npm test`, `npm run build:web`, `npm audit --json`.

Documentation: [Stack](docs/STACK.md) · [Architecture](docs/ARCHITECTURE.md) ·
[Database](docs/DATABASE.md) · [API](docs/API.md) · [How to run](docs/HOW_TO.md) ·
[Import flow](docs/IMPORT_FLOW.md) · [Interview notes](docs/INTERVIEW_NOTES.md) ·
[Build log](docs/BUILD_LOG.md).
