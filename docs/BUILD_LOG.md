# Build log

Append-only. Dates are when the work was done, not when the fact becomes stale.

## Phase 0 — parser spike (2026-11-26)

**Scope:** minimal npm-workspace scaffold, fictional BCA-style PDF fixture generator,
`pdf-parse` v2 extraction spike, line-to-row parser, balance reconciliation, tests, local
real-PDF comparison script, and this documentation. No API server, no Prisma, no UI yet.

**Files added**

- `package.json`, `tsconfig.json`, `vitest.config.ts`, `.gitignore`, `.env.example`
- `apps/api/package.json`
- `apps/api/src/import/StatementExtractor.ts` — Phase 0 data contract / future interface
- `apps/api/src/import/textLines.ts` — `pdf-parse` wrapper, password in memory only
- `apps/api/src/import/bcaSpikeExtractor.ts` — grouping, amount/date rules, reconciliation
- `apps/api/src/import/fixtures/fictionalStatements.ts` — 3 fictional PDFs, all values invented
- `apps/api/src/import/bcaSpikeExtractor.test.ts` — 3 tests
- `apps/api/scripts/spike.ts`, `apps/api/scripts/spikeReal.ts`
- `docs/IMPORT_FLOW.md`, `docs/BUILD_LOG.md`

**Verification actually run**

```sh
npm install                                  # 64 packages, Node v24.22.0
npm run typecheck                             # passed
npm test                                     # 3/3 passed
npm run spike:import                         # 3 fixtures parsed, findings recorded
npm run spike:real                           # usage error as expected
npm run spike:real -- package.json           # rejected: outside gitignored folder
npm run spike:real -- example/8801265162_OKT_2026.pdf
                                             # 485 extracted lines printed to stdout only
npm audit --omit=dev                         # 0 production vulnerabilities
```

**Observed results**

- `basic`: period 2026-03, opening 2,450,000, closing 2,354,500, 6 rows, 0 unparsed,
  no warnings; reconciliation matches.
- `page-break`: 9 rows including the row split across page 2's repeated header;
  no warnings.
- `bad-decimal`: non-integer amount row flagged `needs attention`; warnings for the
  non-zero-decimal closing balance and for the row excluded from reconciliation.
- `spike:real` on the encrypted example worked without a password and revealed the real
  summary labels, spaced-out header text, non-zero-cent amounts, and several amount-like
  detail lines. Those observations were folded into the fixtures and parser before the
  final verification run.

**Deliberate decisions**

- Duplicate fingerprint changed from a hard unique index to a soft `possibleDuplicate`
  flag (trade-off in `IMPORT_FLOW.md`), to be implemented in the Phase 1 schema.
- Vitest stayed at v3.2.7; `npm audit` reports 3 dev-only advisories whose fix requires a
  major upgrade to Vitest 5 plus a Vite peer dependency. Ask before changing this.

**Not verified / risks**

- The redacted last page was not pasted separately; its structure was inferred from the
  `spike:real` output (labels `MUTASI CR` / `MUTASI DB`, `SALDO ... :`). Re-check against the
  pasted page when it arrives.
- No API, database, migrations, auth, UI, CI or deployment exists yet — none of that was
  tested in this phase.
- The real example is encrypted but opened with an empty password; behavior with a
  non-empty password was not tested.
- Multi-page splitting is tested with one fictional 2-page statement; other page-break
  shapes may differ.
- `spike:real` enforces the gitignored-folder rule by path segment, not by actually reading
  `.gitignore`; a folder named `example/` elsewhere would pass.

**Next:** Phase 1 (foundation: workspace expansion, auth, Prisma schema + migration) after
approval. Stop here.

## Phase 1 — foundation (2026-11-26)

**Scope:** expanded npm workspaces (`apps/api`, `packages/shared`), shared Zod auth
schemas and fingerprint helpers, Prisma schema + initial migration with hand-written
CHECK constraints, PGlite migration proof, JWT-in-httpOnly-cookie auth with bcryptjs
and rate limiting, count-based soft-duplicate service, fictional demo seed, CI
skeleton, documentation and final verification. No UI, import endpoints or
dashboard yet.

**Files added / changed**

- `package.json` — workspaces, `dev:api` / `start:api` / `db:*` scripts, pinned deps,
  `allowScripts` approvals; `package-lock.json` refreshed
- `.env.example` — placeholders for `NODE_ENV`, `PORT`, `DATABASE_URL`, `JWT_SECRET`,
  `CORS_ORIGIN`; no real values
- `.github/workflows/ci.yml` — `npm ci` → `db:generate` → `typecheck` → `test`,
  placeholder env only, no Neon connection
- `apps/api/prisma/schema.prisma`,
  `apps/api/prisma/migrations/20261126000000_init/migration.sql`,
  `apps/api/prisma/migrations/migration_lock.toml`, `apps/api/prisma/seed.ts`
- `apps/api/src/{app,server,env,db}.ts`,
  `apps/api/src/middleware/{auth,validate,error,rateLimit}.ts`,
  `apps/api/src/routes/auth.ts`, `apps/api/src/services/duplicates.ts`
- `packages/shared/src/index.ts`; `tsconfig.json` and `vitest.config.ts` updated
- Tests: `apps/api/src/import/migration.test.ts`,
  `apps/api/src/routes/auth.test.ts`, `apps/api/src/services/duplicates.test.ts`
- Docs: `README.md`, `docs/{STACK,ARCHITECTURE,DATABASE,API,HOW_TO,INTERVIEW_NOTES}.md`

**Verification actually run (final pass, after `npm ci`)**

```sh
npm ci                                  # 185 packages, 0 vulnerabilities
npm run db:generate                     # Prisma Client v6.12.0 generated
npm run db:validate                     # schema valid (placeholder DATABASE_URL)
npm run typecheck                       # passed
npm test                                # 4 files / 15 tests passed (Vitest 5.1.2)
npm audit --json                        # vulnerabilities: {}, totals all 0
ruby -ryaml -e '...'                    # ci.yml parsed, job: verify
DATABASE_URL='postgresql://placeholder:placeholder@localhost:5432/fintrack' \
JWT_SECRET='local-smoke-secret-at-least-32-characters' PORT=4010 npm run start:api
# GET /api/health -> {"ok":true}; GET /api/auth/me -> 401;
# POST /api/auth/login with invalid body -> 400 VALIDATION_ERROR
```

Migration proof: the real initial migration SQL was applied to embedded Postgres
(PGlite) in a test; the six tables, three CHECK constraints and the non-unique
fingerprint index (`indisunique = false`) were asserted, and violating inserts
(negative transaction/budget amounts, non-transfer with destination, transfer to
same account) were rejected while a valid transfer inserted successfully.

**Decisions recorded**

- Vitest 3.2.7 → 5.1.2 with Vite 7: typecheck, all tests and `spike:import` still
  passed; dev advisories went from 3 to 0.
- Prisma: npm `latest` is RC `8.0.0-rc.35`; 6.19.3 had 4 high advisories and
  7.10.1 had 3. Pinned stable `prisma@6.12.0` / `@prisma/client@6.12.0` → audit 0.
- bcryptjs chosen over native bcrypt; install scripts approved for the two Prisma
  packages, `@prisma/engines` and esbuild. `fsevents` remains unapproved (macOS
  optional only).
- Duplicate matching is count-based and soft-flagged; the review screen will leave
  flagged rows unchecked (Phase 3). Auth `userId` comes only from the JWT cookie.

**Not verified / risks**

- At the time of writing no real Neon URL was available, so the automated proof
  used PGlite only. **Owner confirmed on 2026-11-26 that migrations were applied
  to the Neon dev branch and CHECK constraints verified there.** A separate
  production branch remains to be set up.
- Register/login against a real database is untested; auth routes are covered by
  Supertest with a mocked Prisma client, and the live smoke covered only health,
  401 and validation paths.
- `npm run db:seed` and demo credentials were not exercised against a real DB.
- GitHub Actions had not run at the time of writing; the exact CI steps were
  reproduced locally and the YAML was parsed. **Owner confirmed CI green on
  2026-11-26.** The added Phase 2 web-build step has not yet run on GitHub.
- Non-empty PDF password behavior remains untested (carried over from Phase 0).
- Real-statement verification remains owner-only; the assistant did not run it.

**Next:** Phase 2 (React + Vite + Tailwind UI) after approval. Stop here.

## Phase 2 — UI foundation (2026-11-26)

**Scope:** React 19 + Vite 7 + Tailwind 4 web workspace, design tokens with one
accent, reusable primitives, deep-linked login/register screens wired to the
Phase 1 API, an empty dashboard with correctly formatted amounts, and consistent
loading/error/empty states. No import flow, transaction list, charts or
deployment yet.

**Files added / changed**

- `package.json` — `apps/web` workspace, `dev:web` / `build:web`, web typecheck;
  React, React Router, Tailwind, React/Vite plugins and React types.
- `.github/workflows/ci.yml` — added `npm run build:web`.
- `apps/web/` — `index.html`, `vite.config.ts` (5173, configurable `/api` proxy),
  `tsconfig.json`, `src/main.tsx`, `src/App.tsx`, `src/styles.css`,
  `src/lib/{api,auth}.tsx`, `src/components/{Button,TextField,Amount,StateView,AppShell}.tsx`,
  `src/pages/{Login,Register,Dashboard,NotFound}Page.tsx`.
- `packages/shared` — `money.ts` with `formatIDR` + sign/label presentation, test,
  and a `./money` subpath export so Zod stays out of the client bundle.
- `design-system/fintrack/pages/app-shell.md` — owner overrides for typography,
  single accent and amount semantics; `MASTER.md` generated by the skill.
- Docs: README, `docs/{STACK,ARCHITECTURE,API,HOW_TO,BUILD_LOG}.md`.

**Verification actually run (after `npm ci`)**

```sh
npm ci                                  # 253 packages, 0 vulnerabilities
DATABASE_URL='postgresql://placeholder:placeholder@localhost:5432/fintrack' npm run db:generate
npm run typecheck                       # API + web passed
npm test                                # 5 files / 18 tests passed
npm run build:web                       # 272 kB JS / 86 kB gzip, 11.7 kB CSS
npm audit --json                        # vulnerabilities: {}, totals all 0
ruby -ryaml -e '...'                    # ci.yml parsed, 7 steps
API_PORT=4011 npm run dev:web           # terminal 1
PORT=4011 npm run start:api             # terminal 2, placeholder env
curl http://localhost:5173/api/health   # {"ok":true}, 200 through proxy
curl http://localhost:5173/api/auth/me  # 401 UNAUTHORIZED through proxy
```

**Decisions recorded**

- `@vitejs/plugin-react` pinned to 5.1.4: 6.x requires Vite 8, while Vitest 5
  needs Vite 7. Tailwind 4.3.5 with `@tailwindcss/vite`; React Router 7 for
  deep links. Audit stayed at 0 vulnerabilities.
- Generated design-system typography (Caveat/Quicksand) and two-accent dark
  palette were rejected in favor of the owner's readable system sans, light
  canvas and one accent. Minimalism/Swiss, spacious density, visible focus,
  4.5:1 contrast, reduced-motion and 375px breakpoint rules were kept.
- Numbers use `Intl.NumberFormat('id-ID')` with `tabular-nums`, right alignment,
  integer-only formatting, and a visible sign + label for income/expense.
- Money formatting lives in `@fintrack/shared/money` (subpath export), so the
  web bundle does not include the API's Zod schemas.

**Not verified / risks**

- No visual browser check at desktop or 375px was possible here; layout,
  focus visibility, keyboard order and touch-target sizing need the owner's
  manual check with the commands in `HOW_TO.md`.
- Real browser login/register against the Neon dev API was not exercised; the
  smoke used placeholder env and only health/401 routes through the proxy.
- Transaction-list loading/error states are not exercised because those
  endpoints do not exist until Phase 3; the dashboard shows the zero/empty
  state truthfully.
- Dark mode is out of scope; only the light canvas is implemented.
- The new CI web-build step has not run on GitHub; earlier CI green was
  confirmed by the owner before this step was added.

**Next at the time:** Phase 3; later redefined as the CRUD/isolation phase — see the final section.

## Phase 2 fix — blank page (2026-11-26)

**Symptom:** `http://localhost:5173/` showed only a pale blank white page.

**Root cause:** `AuthProvider` was defined in `apps/web/src/lib/auth.tsx` but never
mounted. `AppShell` and `RequireAuth` call `useAuth()`, which throws
`useAuth must be used inside AuthProvider`; React then rendered nothing. TypeScript
could not catch it because the context type is non-nullable.

**Tight loop before fix:** `npx vitest run apps/web/src/App.test.tsx` failed with
that exact error. The test renders `App` with `MemoryRouter` via `react-dom/server`
and asserts the loading state appears.

**Fix:** `App.tsx` now wraps its routes in `AuthProvider`, so the composition root
owns the provider. Added the regression test and included `apps/web/src/**/*.test.tsx`
in Vitest.

**Verification after fix:** focused test passed; `npm run typecheck` passed;
`npm test` passed 6 files / 19 tests; `npm run build:web` passed; the running Vite
server serves the updated `App.tsx` containing `AuthProvider`.

**Not verified:** still no visual browser check at desktop or 375px, and no real
browser auth against Neon. A hard refresh may be needed to clear the previous
HMR state in an already-open tab.

**Next at the time:** Phase 3; later redefined as the CRUD/isolation phase — see the final section.

## Phase 2 fixes — greeting and focus frame (2026-11-26)

- Owner reported two issues after approving Phase 2.
- **Greeting:** `DashboardPage.tsx` rendered `Halo, {user?.email}` but the `User`
  schema has no `name`, so the greeting had no name. Chosen fix: greet with the
  email local part (`user?.email.split('@')[0]`), e.g. `demo@fintrack.local` →
  `Halo, demo`. No schema change; removing the greeting was the rejected option.
- **Focus frame:** route changes call `mainRef.current?.focus()` in `AppShell`,
  which makes the browser show a focus frame on `<main>` even for pointer users.
  The global rule was already `:focus-visible`, so the cause was programmatic
  focus, not a `:focus` selector. Fix: keep the focus move (keyboard/screen-reader
  users still land on new content) and add `#main-content:focus { outline: none }`
  in `styles.css`. `<main>` is not an interactive control; `:focus-visible` rings
  remain on all links, buttons and inputs.
- **Verification:** `npm run typecheck` passed; `npm test` passed 6 files / 19
  tests; `npm run build:web` passed (273 kB JS / 87 kB gzip, 11.7 kB CSS). The
  built CSS contains both `#main-content:focus{outline:none}` and the global
  `:focus-visible` rule. The running Vite server serves the updated greeting.
- **Not verified:** no visual browser check of the frame at desktop or 375px;
  a hard refresh is needed to clear HMR state in an already-open tab.

**Next at the time:** Phase 3; later redefined as the CRUD/isolation phase — see the final section.

## Phase 2 fix — blank page after login (2026-11-26)

**Symptom:** after pressing "Masuk", the page became blank white.

**Root cause:** TCP port 4000 is occupied by an unrelated project's server
(`/Users/lyra/Documents/Project`), so Vite's `/api` proxy was talking to that
server, not the Fintrack API. Its login payload has no top-level `email` (its
error body is `{ error: { message, code } }`, unlike Fintrack's
`{ error: 'CODE' }`). The earlier empty greeting was the same bug rendered
harmlessly; changing it to `user.email.split('@')[0]` threw
`Cannot read properties of undefined (reading 'split')` in `DashboardPage`,
unmounting the app.

**Tight loop:** added `apps/web/src/loginFlow.test.tsx` (jsdom, test-only
dependency) that drives the login click. With a mock login response missing
`email`, it failed with that exact TypeError; the normal-shaped response passed.

**Fix:** `parseAuthUser()` in `lib/api.ts` validates `id` and `email` at the
client trust boundary. Both `/auth/me` and login/register responses go through
it. A wrong-shaped response now yields a retryable error state and the message
"Data akun tidak dikenali. Periksa server API lalu coba lagi." instead of a
blank page. The test now asserts the visible error. No schema change.

**Environment fix still required from owner:** run the Fintrack API on a port
it actually owns, e.g. `PORT=4011 npm run dev:api` with
`API_PORT=4011 npm run dev:web`, or stop the other process on 4000 first.

**Verification:** `npm run typecheck` passed; `npm test` passed 7 files / 21
tests; `npm run build:web` passed (273 kB JS / 87 kB gzip). The malformed-shape
test went RED → GREEN. `npm audit` stayed at 0 vulnerabilities after adding
jsdom.

**Not verified:** the owner's browser and exact console message were not
inspected; the port-4000 mismatch was confirmed by comparing live response
shapes. A hard refresh is needed after restarting Vite.

**Next at the time:** Phase 3; later redefined as the CRUD/isolation phase — see the final section.

## Phase 3 — CRUD and ownership isolation (2026-11-26)

**Scope change:** the log previously listed Phase 3 as "import review screen +
import endpoints". The owner's Phase 3 requirements were CRUD/isolation, so on
approval Phase 3 was redefined to accounts/categories/transactions/keyword CRUD
and import review moved to Phase 4. No import endpoint or review screen was
built in this phase.

**New concepts applied**

- One shared Zod contract set in `packages/shared/src/index.ts` for every body,
  path param and query. Query schemas are **allowlists**: unknown sort/filter
  keys are stripped, so an arbitrary field can never reach Prisma `where` or
  `orderBy`. Rejected input is `400 VALIDATION_ERROR` with issues.
- `validateParams` writes back to `req.params`; `validateQuery` stores the parsed
  value in `res.locals.query` because Express 5 makes `req.query` read-only.
- Ownership helpers in `routes/shared.ts` scope every lookup by `userId` from the
  JWT. A foreign ID returns the same **404** as a missing ID, so existence is
  never leaked. The isolation test proves read, update and delete across two
  users for all four resources.
- Prisma `P2002` is mapped once in `uniqueConflict()` to a friendly 409 with an
  Indonesian message (`ACCOUNT_NAME_TAKEN`, `CATEGORY_NAME_TAKEN`,
  `KEYWORD_TAKEN`). Deleting an in-use account or category returns a specific
  409 explaining why (`ACCOUNT_IN_USE`, `CATEGORY_IN_USE`). Default categories
  get the same guard when used.
- Money crosses JSON as a **decimal string** (`row.amount.toString()`); no
  BigInt ever reaches `JSON.stringify`. The web table feeds it into the existing
  `Amount` primitive, so sign + visible label and tabular figures stay identical
  to the dashboard.
- All four screens use one `useList` hook with the same
  loading/ready/error contract. Native `<select>` controls with real `<label>`s
  keep keyboard access; tables use `overflow-x-auto` on narrow screens.

**Verification (2026-11-26)**

- `npm run typecheck` passed.
- `npm test` passed **9 files / 29 tests** (was 7 / 21). New: five two-user
  route-integration tests and three jsdom screen tests.

**Phase 3 fix (2026-11-27):** the amount field used `pattern="\\d+"` in JSX.
JSX string attributes do not process backslash escapes, so the browser saw two
literal backslashes and rejected every digit string with "please match the
requested format". Replaced with `pattern="[0-9]+"` and added a jsdom validity
test (`25000` valid, `25.000` invalid).
- `npm run build:web` passed (59 modules, 288.07 kB JS / 89.25 kB gzip,
  13.06 kB CSS).
- `npm audit --json` → 0 vulnerabilities.
- The new screen test caught a real bug: the screens passed `/api/...` to an
  `api()` helper that already prepends `/api`, so every request went to
  `/api/api/...`. All new call sites were corrected to the existing convention.

**Not verified / risks**

- No visual browser check at desktop or 375px for the four new screens; keyboard
  order, focus visibility and table scrolling need the owner's manual check.
- No real browser CRUD against Neon: the current `.env` database still reports
  migration `20261126000000_init` as unapplied (`User` table missing), so login
  returns 500 there. Integration tests use an in-memory Prisma double and never
  touch Neon; the real CHECK constraints are proven separately by PGlite.
- The UI exposes create/list/delete for each resource; PATCH is available on the
  API but has no edit form yet.
- BigInt amounts above `Number.MAX_SAFE_INTEGER` were not exercised end to end;
  the API and `Amount` component use `BigInt` throughout, but the browser test
  used small values.
- No live GitHub Actions run has been observed for the new tests.

**Next:** Phase 4 — import review screen + parse/confirm endpoints. Stop here.

## Phase 4 — statement import (2026-11-27)

**Scope:** authenticated parse/review/confirm flow for text-based BCA PDFs. Multipart upload
is kept in memory, validated by magic bytes and size, rate-limited, and parsed by the Phase 0
extractor. A browser review table allows editing, deletion, re-categorisation, type changes and
transfer destinations; nothing reaches the database until confirm. Fictional fixtures only.

**Files added / changed**

- `packages/shared/src/index.ts` — `parsedRowSchema`, `parsedImportSchema`,
  `confirmRowSchema`, `confirmImportSchema`; shared by parse response and confirm request.
- `apps/api/src/routes/imports.ts` — `/sample`, `/parse`, `/confirm`; multer memory storage,
  10 MB limit, `%PDF-` check, 5/15-minute parse limiter, password error mapping, keyword
  suggestions, count-based duplicate flags and server-side duplicate re-check.
- `apps/api/src/routes/imports.ts` — imported in `app.ts` at `/api/imports`.
- `apps/api/src/import/sampleStatement.ts` — fictional PDF bytes encoded from the fixture, so
  `pdf-lib` is not needed at runtime.
- `apps/api/src/routes/imports.test.ts` — 11 backend integration tests.
- `apps/web/src/lib/api.ts` — `ParsedImport`, `apiForm`, `apiBlob`, shared error parsing.
- `apps/web/src/pages/ImportsPage.tsx` — review table, warnings, draft notice, sample button,
  loading/error/empty states; wired into `App.tsx` at `/imports` and `AppShell.tsx`.
- `apps/web/src/importScreen.test.tsx` — 3 jsdom screen tests.
- `multer` is a runtime dependency (it is imported by the API) and `@types/multer` is a dev
  dependency; `package.json` / `package-lock.json` refreshed. Docs: `IMPORT_FLOW.md`,
  `API.md`, `ARCHITECTURE.md`, this log.

**Verification actually run (final pass)**

```sh
npx vitest run apps/api/src/routes/imports.test.ts   # 1 file / 11 tests passed
npx vitest run apps/web/src/importScreen.test.tsx    # 1 file / 3 tests passed
npm run typecheck                                    # API + web passed
npm test                                             # 11 files / 43 tests passed
npm run build:web                                    # 60 modules, 298.05 kB JS / 91.36 kB gzip,
                                                     # 13.64 kB CSS
npm audit --json                                     # totals all 0
```

Backend tests cover the parse happy path, correct/wrong password handling at the route
boundary, non-PDF and oversized rejection, count-based duplicate flagging, keyword rules,
two-user isolation on confirm, invalid rows, batch atomicity, stale-duplicate skipping and
idempotent re-import. Screen tests cover the empty state, warning banner, untouched duplicate
checkbox and row deletion.

**Decisions recorded**

- `confirmImportSchema` allows an empty `rows` array: "nothing selected" is a valid no-op, so
  an idempotent re-import returns `{ created: 0, skipped: 0 }` rather than 400.
- No encrypted-PDF fixture tool is installed, so right/wrong password tests mock
  `PasswordException` at the `extractLines` boundary with a real fictional PDF. They assert
  the response is a clear 400 and that the attempted password is absent from the response.
- Uploads are limited to 10 MB by multer and checked for `%PDF-` magic bytes before parsing;
  `memoryStorage()` means no uploaded file touches disk. The rate limiter is configured at
  5 requests / 15 minutes and mocked in tests so many parses can run in one process.
- `/sample` serves base64 bytes generated earlier from the fictional fixture, avoiding a
  runtime `pdf-lib` dependency. The sample button downloads it and feeds it to `/parse`.
- At confirm, a flagged row the user explicitly kept is inserted; a row the client believed
  was new but now matches an existing fingerprint is skipped. This keeps stale review drafts
  from silently duplicating data.

**Not verified / risks**

- No browser/visual check at desktop or 375px for the review screen; keyboard order, focus
  visibility and horizontal table scrolling need the owner's manual check.
- No live import against Neon with a real statement. Tests use an in-memory Prisma double;
  the browser test mocks `apiForm`/`apiBlob`. `example/` was never read or referenced.
- Encrypted PDF behaviour is proven only at the route boundary via a mocked
  `PasswordException`; an actual password-protected PDF was not generated or parsed.
- The parse rate limiter's configuration was not exercised live (tests mock it); confirm
  its 429 behaviour in a browser if needed.
- No live GitHub Actions run has been observed for the new Phase 4 tests.
- Port 4000 is still occupied by another project; use `PORT=4011 npm run dev:api` with
  `API_PORT=4011 npm run dev:web` when verifying locally.

**Next:** owner verification of Phase 4. Stop here.

## Phase 4 hardening (2026-11-27)

**Scope:** closed remaining Phase 4 bugs, test gaps, doc drift, and added the aggregate-only
real-statement checker without changing dependencies or starting Phase 5.

**Files added / changed**

- `packages/shared/src/index.ts` — tightened `amountSchema` to reject `"0"` (`> 0n` matching
  the DB `CHECK` constraint) and added `parsedExistingCount` (default `0`) to `importRowBase`.
- `apps/api/src/routes/imports.ts` — `/parse` emits unique `clientId` (`${index}-${sourceLine}`)
  and `parsedExistingCount`; `/confirm` compares `counts[key] - parsedExistingCount` so a
  legitimate 2nd identical same-day row saves while concurrent imports and exact double-submits
  insert nothing.
- `apps/api/src/import/aggregateSummary.ts`, `apps/api/scripts/checkRealImport.ts`,
  `package.json` (`import:check-real`) — local-only aggregate checker that prints only counts,
  reconciliation `PASS`/`FAIL`, and error/schema codes (never file paths, passwords, or row data).
- `apps/web/src/lib/api.ts`, `apps/web/src/pages/ImportsPage.tsx`, `apps/web/src/pages/DashboardPage.tsx` —
  clears `password` state after parse, clears `categoryId` on any type switch (`EXPENSE` ↔
  `INCOME` as well as `TRANSFER`), rejects `"0"` amounts in row selection, adds a review summary
  strip with formatted opening/closing balances, and updates stale dashboard copy.
- `apps/api/src/import/fixtures/fictionalStatements.ts` (`duplicate-same-day`),
  `apps/api/src/import/aggregateSummary.test.ts`, `apps/api/src/routes/imports.test.ts`,
  `apps/web/src/importScreen.test.tsx` — tests for 1-in-DB + 2-in-statement, double-submit
  idempotency, `PDF_PASSWORD_REQUIRED`, `"0"` amount rejection, aggregate privacy, and UI type
  switching.
- Docs: `README.md`, `docs/{IMPORT_FLOW,API,ARCHITECTURE,DATABASE,HOW_TO,STACK,INTERVIEW_NOTES}.md`
  synced (including owner-verified Neon dev migration & CHECK constraints).

**Verification actually run**

```sh
npm run typecheck                                    # API + web passed
npm test                                             # 12 files / 47 tests passed
npm run build:web                                    # 60 modules, 299.33 kB JS / 91.64 kB gzip,
                                                     # 13.67 kB CSS
npm audit --json                                     # 0 vulnerabilities
npm run import:check-real                            # exit 1: ERROR: MISSING_ARG
npm run import:check-real -- package.json            # exit 1: ERROR: PATH_NOT_ALLOWED (no path echoed)
npm run import:check-real -- example/nonexistent-fictional-check.pdf
                                                     # exit 1: ERROR: FILE_READ_FAILED ENOENT (no path echoed)
```

**Not verified / risks**

- No live browser/visual check at desktop or 375px for `/imports`; keyboard order, focus
  visibility, and horizontal table scrolling need the owner's manual check.
- `example/` was never read or executed by the assistant; `npm run import:check-real` on a real
  statement must be run by the owner.
- Encrypted PDF handling is still verified only via the `PasswordException` route-boundary mock
  (no encrypted PDF fixture generator is installed).
- API route tests (`auth`, `resources`, `imports`) use an in-memory Prisma double; live Neon
  import/confirm round-trips were not executed by the assistant.
- `parseLimiter` (5 requests / 15 min) is mocked in tests; 429 behavior was not exercised live.
- No `.git` repository or GitHub Actions run was checked in this workspace.

**Next:** owner runs `npm run import:check-real` on their real statement and verifies `/imports`
in the browser; Phase 5 (budgets + dashboard analytics) waits for approval. Stop here.

## Phase 5 — budgets and dashboard analytics (2026-11-27)

**Scope:** monthly budgets (`PUT`/`GET`/`DELETE /api/budgets`), four authenticated dashboard
analytics endpoints (`/summary`, `/trend`, `/categories`, `/budgets`) excluding `TRANSFER`,
`recharts` charts with accessible HTML table alternatives on `/`, `/budgets` management screen,
and multi-month fictional demo seed.

**Files added / changed**

- `package.json`, `package-lock.json` — added `recharts` (0 audit vulnerabilities).
- `packages/shared/src/index.ts` — `monthSchema`, `currentJakartaMonth`, `monthBounds`,
  `upsertBudgetSchema`, `budgetQuerySchema`, `dashboardMonthQuerySchema`,
  `dashboardTrendQuerySchema`.
- `apps/api/src/services/analytics.ts` — shared `getBudgetProgress` and `getMonthlyTrend`
  (`Prisma.sql` + `generate_series` + `date_trunc` + `FILTER`, `BigInt` → string).
- `apps/api/src/routes/budgets.ts`, `apps/api/src/routes/dashboard.ts`,
  `apps/api/src/routes/shared.ts`, `apps/api/src/app.ts` — routes and `ownedBudget`.
- `apps/api/prisma/seed.ts` — 4 months (2026-08..2026-11) of fictional data, sparse month,
  transfer, and an over-100% budget example.
- `apps/web/src/pages/{BudgetsPage,DashboardPage}.tsx`, `apps/web/src/lib/api.ts`,
  `apps/web/src/App.tsx`, `apps/web/src/components/AppShell.tsx` — Recharts bar charts +
  accessible `<table>` alternatives, over-100% progress text, loading/error/empty states.
- Tests: `apps/api/src/routes/analytics.test.ts` (4 tests executing `$queryRaw` against real
  PGlite), `apps/web/src/dashboardAndBudgets.test.tsx` (2 tests), `apps/web/src/loginFlow.test.tsx`
  updated for dashboard fetches.
- Docs: `docs/{API,DATABASE,ARCHITECTURE,INTERVIEW_NOTES,BUILD_LOG}.md`.

**Verification actually run**

```sh
npm install recharts && npm audit --json   # 0 vulnerabilities across 428 packages
npm run typecheck                          # API + web passed
npm test                                   # 14 files / 53 tests passed
npm run build:web                          # 674 modules, 757.07 kB JS / 223.36 kB gzip,
                                           # 14.26 kB CSS
```

**Not verified / risks**

- No live browser visual check at desktop or 375px for `/`, `/budgets`, or Recharts SVG sizing.
- `apps/api/prisma/seed.ts` was not executed against Neon (no database changes made).
- `analytics.test.ts` executes `$queryRaw` against PGlite while ORM calls (`budget`, `category`,
  `transaction.groupBy`) use an in-memory double; live Neon round-trips were not executed.
- Bundle size warning from Vite (`757 kB` JS due to Recharts in one chunk); code-splitting can be
  addressed in Phase 6/7 if desired.

**Next:** owner verification of Phase 5; Phase 6 (UX polish) waits for approval. Stop here.

## Phase 6 — UX polish and demo readiness (2026-11-27)

**Scope:** relative/idempotent demo seed, lazy-loaded chart route (`React.lazy` + `Suspense`),
skeleton loading states, React `ErrorBoundary`, clearer empty-state next steps, and polished
`README.md` / `HOW_TO.md`.

**Files added / changed**

- `apps/api/prisma/seed.ts` — computes the last 5 months relative to `currentJakartaMonth()`
  and supports `SEED_REFRESH=1` to refresh demo data idempotently.
- `apps/web/src/components/ErrorBoundary.tsx` — catches unexpected render errors in any screen
  and offers a recovery button instead of a blank page.
- `apps/web/src/components/StateView.tsx` — skeleton loading (`aria-busy="true"`, `animate-pulse`)
  and optional `actionTo` link for empty states.
- `apps/web/src/App.tsx` — lazy-loads `DashboardPage` (splitting Recharts out of the main
  bundle) with `Suspense` + `ErrorBoundary`.
- `apps/web/src/pages/{DashboardPage,TransactionsPage}.tsx` — actionable empty-state links.
- Docs: `README.md`, `docs/HOW_TO.md`, `docs/BUILD_LOG.md`.

**Verification actually run**

```sh
npm run typecheck                          # API + web passed
npm test                                   # 14 files / 53 tests passed
npm run build:web                          # main chunk split from DashboardPage (Recharts)
npm audit --json                           # 0 vulnerabilities
```

**Not verified / risks**

- No live browser visual/responsive check at desktop or `375px` width; keyboard order, focus
  visibility, skeleton layout, and Recharts sizing need manual browser verification.
- `npm run db:seed` / `SEED_REFRESH=1` was not executed against Neon (no database changes made).

**Next:** owner verifies desktop & 375px UI, then approves Phase 7 (deploy + final docs). Stop here.

## Phase 6 follow-up — statement summary stats (2026-11-27)

**Scope:** store and display the BCA e-Statement last-page monthly summary (`SALDO AWAL`,
`MUTASI CR` + count, `MUTASI DB` + count, `SALDO AKHIR`) per `(userId, accountId, month)`.

**Files added / changed**

- `apps/api/prisma/schema.prisma`, `apps/api/prisma/migrations/20261127000000_statement_summary/migration.sql` —
  added `StatementSummary` table + `StatementSummary_non_negative_check` constraint.
- `apps/api/src/import/{StatementExtractor,bcaSpikeExtractor}.ts` — extracts `MUTASI CR`/`DB`
  totals and counts and deduplicates repeated `Opening balance has non-zero decimals.` warnings.
- `packages/shared/src/index.ts`, `apps/api/src/routes/{imports,dashboard}.ts` — `statementSummaryInputSchema`,
  atomic upsert on `/api/imports/confirm`, and `GET /api/dashboard/statements`.
- `apps/web/src/lib/api.ts`, `apps/web/src/pages/{ImportsPage,DashboardPage}.tsx` — sends
  `statementSummary` on confirm and renders `Ringkasan rekening e-Statement` cards on `/`.
- Tests & docs: `migration.test.ts`, `imports.test.ts`, `analytics.test.ts`,
  `dashboardAndBudgets.test.tsx`, `loginFlow.test.tsx`, `importScreen.test.tsx`,
  `docs/{INTERVIEW_NOTES,DATABASE,API,IMPORT_FLOW,BUILD_LOG}.md`.

**Not verified / action required**

- **Migration not applied to Neon:** run `npm run db:migrate` against your Neon dev branch
  before testing `/imports` confirm or `/dashboard/statements` locally (proven locally on PGlite).

**Next:** run `npm run db:migrate` on Neon dev, verify, then approve Phase 7. Stop here.

## Phase 7 — deployment readiness and final verification (2026-11-27)

**Scope:** production proxy/cookie readiness (`trust proxy` on Express + `vercel.json` `/api`
rewrite), `.gitignore` update (`docs/INTERVIEW_NOTES.md`), exact Neon/Render/Vercel deployment
checklists in `docs/HOW_TO.md`, final verification pass, and GitHub push.

**Files added / changed**

- `.gitignore` — added `docs/INTERVIEW_NOTES.md`.
- `apps/api/src/app.ts` — enabled `app.set('trust proxy', 1)` for Render rate-limiting.
- `vercel.json` — Vite build command, `apps/web/dist` output, SPA fallback, and `/api/:path*`
  proxy rewrite to Render for same-origin `httpOnly` cookies.
- `docs/HOW_TO.md`, `docs/BUILD_LOG.md` — production deployment checklists and final verification.

**Verification actually run**

```sh
npm run typecheck                          # API + web passed
npm test                                   # 14 files / 57 tests passed
npm run build:web                          # 676 modules, 307.47 kB main JS / 453.83 kB DashboardPage
npm audit --json                           # 0 vulnerabilities
```

**Not verified / risks**

- Live deployment on Render/Vercel/Neon production has not been executed by the assistant (user
  creates the services and enters the dashboard values from `docs/HOW_TO.md`).
- `vercel.json` uses placeholder `https://fintrack-api.onrender.com`; update it to your exact
  Render service URL once created.

**Next:** create the Neon prod branch, Render web service, and Vercel project using `docs/HOW_TO.md`.
