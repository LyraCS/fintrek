# Stack and dependency decisions

_As of 2026-11-27 (end of Phase 4)._

| Area | Choice | Status |
| --- | --- | --- |
| Language | TypeScript, strict mode, Node ESM | Local Node v24.22.0; CI Node 22 (`engines: >=22.3.0`) |
| Monorepo | npm workspaces: `apps/api`, `apps/web`, `packages/shared` | Phase 1 done |
| API | Express 5.3 + helmet 8 + cors 2 + cookie-parser 1 + express-rate-limit 8 | Phase 1–4 done |
| Database | PostgreSQL via Prisma 6.12.0, Neon dev + prod branches (separate) | Dev branch migrated & CHECKs verified by owner; prod pending |
| Auth | JWT in httpOnly cookie (`fintrack_token`), bcryptjs 3, Zod-validated body | Phase 1 done |
| Validation | Zod 4 shared schemas in `packages/shared` | Phase 1–4 done |
| PDF import | `pdf-parse` v2 (`PDFParse`, `getText()`), `multer` memory upload, text-based BCA e-Statements | Phase 4 done |
| Tests | Vitest 5.1.2, Vite 7.3.8, Supertest 7, PGlite 0.6 (dev only) | 47 tests pass |
| Frontend | React 19.3.1 + Vite 7 + Tailwind 4.3.5 TS | Phase 2–4 done; recharts planned for Phase 5 |
| Hosting | Vercel (web), Render (API), Neon (dev/prod branches) | User creates accounts/branches; checklist later |

## Why these versions

- **Vitest upgraded** from 3.2.7 to 5.1.2 (with Vite 7) during workspace setup.
  `npm run typecheck`, `npm test` and `npm run spike:import` still passed;
  `npm audit` went from 3 dev advisories to **0 vulnerabilities**.
- **Prisma pinned to 6.12.0 / `@prisma/client` 6.12.0.** The npm `latest` tag is an
  RC (`8.0.0-rc.35`). Stable 6.19.3 had 4 high-severity advisories and 7.10.1 had
  3; 6.12.0 audits clean. Upgrade only after checking the audit result.
- **bcryptjs** instead of native `bcrypt`: same algorithm, no native build on
  Render or CI.
- **React Router 7** gives deep links for login/register/dashboard. `@vitejs/plugin-react`
  is pinned to 5.1.4 because 6.x requires Vite 8; Vite stays on 7 for Vitest 5.
- The web app imports `@fintrack/shared/money` directly so Zod schemas are not
  pulled into the client bundle (272 kB raw / 86 kB gzip after this change).
- **PGlite** is an embedded Postgres used only to apply the real migration SQL in
  tests. It is never used by the running API or in production.
- Install scripts approved locally: `@prisma/engines@6.12.0`, `prisma@6.12.0`,
  `@prisma/client@6.12.0`, `esbuild@0.28.2`. `fsevents` stays unapproved (macOS
  optional dependency only).
