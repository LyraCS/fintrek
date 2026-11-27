# How to run

_Phase 1–4 implemented (2026-11-27)._

## Local development

```sh
npm install
cp .env.example .env
# Edit .env: set a dev-only DATABASE_URL (Neon dev branch) and a random JWT_SECRET.
npm run db:generate
npm run db:validate
npm run db:migrate          # applies the initial migration to the dev database
npm run db:seed             # optional: fictional public demo user
npm run dev:api             # terminal 1: http://localhost:4000
npm run dev:web             # terminal 2: http://localhost:5173
```

The web dev server proxies `/api` to port 4000. **Check that port first:**
`lsof -iTCP:4000 -sTCP:LISTEN -n -P`. If another project owns it, Fintrack's
`npm run dev:api` will fail to bind and login will hit the wrong server (the
symptom is an empty greeting or a blank dashboard). Use a free port instead:

```sh
PORT=4011 npm run dev:api      # terminal 1
API_PORT=4011 npm run dev:web  # terminal 2
```

Checks:

```sh
npm run typecheck           # API + web TypeScript
npm test                    # 12 files / 47 tests; migration test uses PGlite only
npm run build:web           # production bundle in apps/web/dist
npm run spike:import        # fictional fixtures
npm audit --json            # 0 vulnerabilities as of 2026-11-27
```

Manual UI check: open `http://localhost:5173` at desktop width and at 375px
(DevTools device toolbar). Tab through login/register with the keyboard; focus
must stay visible. Confirm numbers are right-aligned with tabular figures and
that income/expense have both a sign and a label. Check loading, error and empty
states: loading appears while a session resolves, error with "Coba lagi" if the
API stops, empty on the dashboard before any transactions exist.

Phase 3 screens are at `/transactions`, `/accounts`, `/categories` and `/rules`.
On each, confirm the loading spinner, the empty state on first use, and the error
state with "Coba lagi" when the API is stopped. Tab through each form and table:
focus must stay visible on every control, and the tables must scroll sideways at
375px without breaking the page. Enter an expense and a transfer; both rows must
show a sign **and** a text label, and the transfer row must name its source and
destination accounts. Try deleting an account that has transactions and a used
default category — both must show a clear Indonesian 409 message, never a 500.

The real-statement scripts (`npm run spike:real` and `npm run import:check-real`) are run
by the project owner only, against a statement in a gitignored folder. They are never run by
the assistant. `import:check-real` prints only aggregate numbers and pass/fail codes (never
file paths, passwords, or row contents). See [`IMPORT_FLOW.md`](IMPORT_FLOW.md).

## Demo login (fictional data only)

The demo seed (`apps/api/prisma/seed.ts`) generates 5 months of fictional transactions and budgets **relative to the current month** (`Asia/Jakarta`), so the dashboard never looks empty as time passes.

- First time: `npm run db:seed` (skips cleanly if `demo@fintrack.local` already exists).
- Refresh relative dates later: `SEED_REFRESH=1 npm run db:seed` (recreates only `demo@fintrack.local` and its fictional data).

Credentials (deliberately public; use only against a dev/demo database):

- email: `demo@fintrack.local`
- password: `Demo1234!`

## Database branches

You create two separate Neon branches/databases: one for development, one for
production. Put only the **dev** connection string in your local `.env`. Never
commit `.env`, never print the production URL, and never point tests or local
commands at production. You confirmed the migration was applied to the Neon dev
branch and its CHECK constraints verified there; the automated proof still uses
embedded Postgres only.

**Neon dev status (verified by owner on 2026-11-27):** the Neon dev branch migration is
up to date and all three CHECK constraints exist there.

## CI

`.github/workflows/ci.yml` runs on push/PR: `npm ci`, `npm run db:generate`,
`npm run typecheck`, `npm test`, `npm run build:web`. The env values there are
placeholders; CI does not connect to Neon.

## Deployment (Neon prod + Render + Vercel)

### 1. Neon (Production database branch)
1. In the Neon console, create a separate **`production`** branch (keep `dev` separate).
2. Copy the **production** pooled connection string (`postgresql://...`).
3. From your local machine (one-time per release, never pointing tests at prod):
   ```sh
   DATABASE_URL="<PROD_DATABASE_URL>" npm run db:migrate
   DATABASE_URL="<PROD_DATABASE_URL>" npm run db:seed   # optional: public demo account
   ```

### 2. Render (Express API)
Create a **Web Service** connected to `https://github.com/LyraCS/fintrek.git`:
- **Runtime:** Node (`>=22.3.0`)
- **Build Command:** `npm ci && npm run db:generate`
- **Start Command:** `npm run start:api`
- **Health Check Path:** `/api/health`
- **Environment Variables:**
  - `NODE_ENV` = `production`
  - `DATABASE_URL` = `<Neon production connection string>`
  - `JWT_SECRET` = `<random 32+ char secret>`
  - `CORS_ORIGIN` = `https://<your-vercel-domain>.vercel.app`

### 3. Vercel (React + Vite web app)
Import `https://github.com/LyraCS/fintrack.git` in Vercel:
- `vercel.json` sets `buildCommand` (`npm run build:web`), `outputDirectory` (`apps/web/dist`), SPA fallback, and `/api/:path*` rewrite.
- Before deploying (or if your Render URL differs), update the `/api/:path*` destination in `vercel.json` from `https://fintrack-api.onrender.com/api/:path*` to your actual Render service URL so `httpOnly` + `sameSite: lax` cookies stay same-origin.
