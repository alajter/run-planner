# Deploying Run Planner (free)

Two free services: **Vercel** hosts the app and runs the daily sync, **Turso** holds the database (libSQL, the same
SQL as the local `local.db`). Nothing else is needed: no paid plan, no other accounts. Plan for about 20 minutes.

| What | Service | Plan | Why it fits |
|---|---|---|---|
| App, API, daily sync | [Vercel](https://vercel.com) | Hobby (free, personal use) | Next.js runs as is; one cron job a day is what the Hobby plan allows, and the app needs exactly one |
| Database | [Turso](https://turso.tech) | Free | One small database: a year of runs, the plan and a few settings are a few thousand rows |

Free-tier limits change: check [vercel.com/docs/limits](https://vercel.com/docs/limits) and
[turso.tech/pricing](https://turso.tech/pricing) before you rely on a number. This app stays far below both: one sync
a day, one database, one user.

## What you need first

- A GitHub account with this repository (private is fine).
- Your **Runalyze personal API token**: Runalyze → Settings → Personal API.
- A terminal with Node 20+ and this repo checked out, with `npm install` done.

## 1. Create the database (Turso)

You need two values from this step: the database's **URL** (`libsql://…`) and an **auth token**. They go into
`RUN_PLANNER_DB_URL` and `RUN_PLANNER_DB_TOKEN` (step 3). Two ways to get them; pick one.

**A. The Turso CLI** (simplest to reason about: one database, nothing else touches it):

```bash
brew install tursodatabase/tap/turso      # or: curl -sSfL https://get.tur.so/install.sh | bash
turso auth signup                          # first time (opens the browser); later: turso auth login
turso db create run-planner                # pick the location nearest to you if asked
turso db show run-planner --url            # → libsql://run-planner-<you>.turso.io   = RUN_PLANNER_DB_URL
turso db tokens create run-planner         # → a long token                          = RUN_PLANNER_DB_TOKEN
```

**B. From inside Vercel.** The project → **Storage** → Marketplace → **Turso**: create a database and connect it.
Vercel creates the Turso account and adds `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN` to the project. **Don't rely on
those two.** The integration can point them at a fresh *branch* of the database for every deployment (`dpl-…` in
the Turso dashboard), so each deploy starts from a copy and what the app saves never reaches the main database: your
race, your marked runs, the days already asked disappear on the next deploy. Instead, open the database in the Turso
dashboard (Vercel → Storage → the database → **Open in Turso Cloud**, or its **Quickstart**), copy the main
database's URL and token, and use them for `RUN_PLANNER_DB_URL` and `RUN_PLANNER_DB_TOKEN`. The app reads those
first, and the integration leaves variables it didn't create alone.

Paste the values without quotes; quotes copied from a `.env` file are stripped anyway. The app creates its own tables
on the first request.

Why a database and not JSON files: on Vercel the app runs as serverless functions whose disk is temporary and not
shared, so a file written by the nightly sync would be gone by the next request.

## 2. Make the secrets

```bash
openssl rand -hex 32    # SESSION_SECRET  (signs the login cookie, encrypts a token saved in Settings)
openssl rand -hex 24    # CRON_SECRET     (Vercel sends it to /api/cron/sync)
```

Choose a **passphrase** of 12+ characters for `APP_PASSPHRASE`. It is the only login. You can change it later in
Settings → Sign-in; the app then keeps a hash and ignores this variable.

## 3. Deploy on Vercel

1. [vercel.com/new](https://vercel.com/new) → **Import** the GitHub repository. Framework: Next.js (detected). Leave
   the build settings as they are.
2. Before the first deploy, open **Environment Variables** and add, for **Production** (and Preview if you use it):

   | Name | Value |
   |---|---|
   | `RUNALYZE_TOKEN` | your Runalyze token |
   | `APP_PASSPHRASE` | your passphrase (12+ characters) |
   | `SESSION_SECRET` | from step 2 |
   | `CRON_SECRET` | from step 2 |
   | `ATHLETE_TZ` | your time zone, e.g. `Europe/Lisbon` (decides what "today" is) |
   | `RUN_PLANNER_DB_URL` | the database URL from step 1 (`libsql://…`) |
   | `RUN_PLANNER_DB_TOKEN` | the token from step 1 |

   The app also accepts the `TURSO_DATABASE_URL` / `TURSO_AUTH_TOKEN` names, but the `RUN_PLANNER_` pair wins when
   both are set: see step 1, B.

3. **Deploy.** The site is at `https://<project>.vercel.app`. Don't set anything up in it yet: fill the database
   first (step 4).

`vercel.json` already holds the cron job: `0 20 * * *`, every day at 20:00 UTC (on Hobby it fires some time within
that hour). Vercel adds `Authorization: Bearer $CRON_SECRET` to the call by itself.

## 4. Fill the database once, from your machine

Run these from the repo on your machine, pointing at the deployed database. Variables given on the command line win
over `.env.local`, so nothing local changes.

**If you already use the app on your machine** (a `local.db` with your runs), move everything over with one command:

```bash
RUN_PLANNER_DB_URL=libsql://… RUN_PLANNER_DB_TOKEN=… npm run migrate -- --dry-run   # what would be copied
RUN_PLANNER_DB_URL=libsql://… RUN_PLANNER_DB_TOKEN=… npm run migrate               # copy it
```

It copies the runs and their analysis, your race and limits from Settings, the time zone, runs marked *ignored* or
*treadmill*, the days already asked, and the sleep and readiness markers. A sync can't bring those settings and marks
back: Runalyze doesn't have them. A row that exists on both sides is replaced by your local one; rows only the deployed
database has are kept, so it is safe to run again. Three settings stay local, because they only work where they were
written: a Runalyze token saved in Settings (encrypted with your local `SESSION_SECRET`), a passphrase changed in
Settings (it would replace the server's sign-in) and the last-sync time. Add `--with-secrets` to copy the first two
anyway, if the server has the same `SESSION_SECRET`. `--from <file>` reads another database than `./local.db`.

**If you start fresh**, pull a year of runs from Runalyze (a few minutes: each run is analysed, more than one
serverless call allows):

```bash
RUN_PLANNER_DB_URL=libsql://… RUN_PLANNER_DB_TOKEN=… npm run sync -- --full
```

`.env.local` must hold your `RUNALYZE_TOKEN`. Then open the site, sign in with the passphrase, and **set your race in
Settings first**: until a race is saved the plan is the built-in example, and no day is kept as asked. After this, the
daily cron only reads the last two weeks, which fits easily in one call. The **Sync** button on Today runs the same
sync on demand.

## 5. Check it works

- **Today** shows readiness, the week strip and the race prediction.
- **Settings → Runalyze → Test connection** answers with your VO₂max.
- **Settings → Server** shows `Turso · <your database host>`, the main database (not a `dpl-…` branch), and both
  secrets as `set`.
- **Settings → Race** shows your race, and **Plan** is titled with it (not "Riverside Half (fictional)").
- The next day, **Settings → Runalyze** shows a last-sync time around 20:00 UTC. In Vercel → the project → **Cron
  Jobs**, the job is listed and can be run once by hand (**Run**).

## 6. On the phone

Open the site in Safari → Share → **Add to Home Screen**. It opens full screen like an app.

## Later

- **Changing a secret.** Edit it in Vercel → Settings → Environment Variables, then **Redeploy**. Changing
  `SESSION_SECRET` signs you out, and a Runalyze token saved in Settings can no longer be read, so the app falls back
  to `RUNALYZE_TOKEN`.
- **A new Runalyze token.** Paste it in Settings → Runalyze (tested before it is saved, stored encrypted), or update
  `RUNALYZE_TOKEN` and redeploy.
- **Backups.** `turso db shell run-planner .dump > backup.sql` saves everything; the data can always be re-synced
  from Runalyze, except the frozen plan days, your settings and the runs you marked.
- **Logs.** Vercel → the project → **Logs** shows each sync's result; Settings → Runalyze shows the last sync time.

## If something goes wrong

| Symptom | Cause and fix |
|---|---|
| Sign-in says the passphrase doesn't match | `APP_PASSPHRASE` is under 12 characters or differs; set it and redeploy |
| Every page sends you back to sign in | `SESSION_SECRET` missing or under 32 characters |
| "SESSION_SECRET must be set" in the logs | the same: add it and redeploy |
| Empty Today, no runs | step 4 not run yet, or `RUNALYZE_TOKEN` wrong (Settings → Test connection) |
| Data or settings gone after a deploy; Settings → Server shows `dpl-…` | the Vercel Turso integration gave the deploy its own branch: set `RUN_PLANNER_DB_URL` / `RUN_PLANNER_DB_TOKEN` to the main database (step 1, B) and redeploy |
| Plan shows "Riverside Half (fictional)" | no race saved in this database: set it in Settings, or run `npm run migrate` (step 4) |
| Every page shows "Application error: a server-side exception" | the database URL or token is wrong; check them in Vercel and redeploy (Vercel → Logs shows the error) |
| A run counts that shouldn't (a duplicate) | open it under Runs → **Ignore this run**; `npm run migrate` carries the marks you made locally |
| Cron Jobs shows 401 | `CRON_SECRET` in Vercel differs from the one the deploy was built with: redeploy after changing it |
| Turso queries fail with `BLOCKED` | a free-plan quota was exceeded: check usage with `turso plan show` |
| "Today" is a day off | `ATHLETE_TZ`, or the time zone in Settings, is wrong |
