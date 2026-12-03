// Move everything from the app on your machine to the deployed one: `npm run migrate` (docs/DEPLOY.md, step 4).
//   --from <file>    the local database (default: local.db)
//   --dry-run        count what would be copied, write nothing
//   --with-secrets   also copy the saved Runalyze token and passphrase (only if the server has the same SESSION_SECRET)
// The target is the deployed database: RUN_PLANNER_DB_URL / RUN_PLANNER_DB_TOKEN (or the TURSO_* pair), from the
// shell or .env.local.
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { createClient } from "@libsql/client";
import { dbTarget } from "../src/lib/db";
import { migrate } from "../src/lib/migrate";

const args = process.argv.slice(2);
const at = args.indexOf("--from");
const path = resolve(at >= 0 && args[at + 1] ? args[at + 1] : "local.db");
const dryRun = args.includes("--dry-run"), withSecrets = args.includes("--with-secrets");

const target = dbTarget();
const host = (u: string) => (u.startsWith("file:") ? u : new URL(u.replace(/^libsql:/, "https:")).host);
const set = !!(process.env.RUN_PLANNER_DB_URL?.trim() || process.env.TURSO_DATABASE_URL?.trim());
if (!set || (target.url.startsWith("file:") && resolve(target.url.slice(5)) === path)) {
  console.error("No deployed database set. Put RUN_PLANNER_DB_URL and RUN_PLANNER_DB_TOKEN in the shell or .env.local:\n" +
    "  RUN_PLANNER_DB_URL=libsql://… RUN_PLANNER_DB_TOKEN=… npm run migrate");
  process.exit(1);
}
if (!existsSync(path)) { console.error(`No local database at ${path} (use --from <file>).`); process.exit(1); }

(async () => {
  console.log(`${dryRun ? "Would copy" : "Copying"} ${path} → ${host(target.url)}`);
  const from = createClient({ url: `file:${path}` });
  const res = await migrate(from, dryRun ? null : createClient(target), { dryRun, withSecrets });
  for (const r of res) console.log(`  ${r.table.padEnd(10)} ${String(r.rows).padStart(6)} rows` + (r.skipped.length ? `  (kept local: ${r.skipped.join(", ")})` : ""));
  const race = (await from.execute("SELECT 1 FROM sqlite_master WHERE name='settings'")).rows.length
    && (await from.execute("SELECT 1 FROM settings WHERE key='plan'")).rows.length;
  console.log(dryRun ? "Nothing written (--dry-run)." : "Done.");
  if (!race) console.log("The local database has no race saved: set it on the site, in Settings, before opening Plan.");
})().catch(e => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
