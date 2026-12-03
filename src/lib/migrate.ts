// Copy a whole database into another: the runs and what Runalyze can't give back (the race and limits in
// Settings, runs marked ignored or treadmill, the days already asked). Used by `npm run migrate` to move
// from the app on your machine to the deployed one. A row with the same key in the target is replaced by
// the source's; rows only in the target stay.
import type { Client, InStatement } from "@libsql/client";
import { applySchema } from "./db";

export const TABLES = ["runs", "loads", "markers", "nights", "snapshots", "settings", "plan", "sync_log"] as const;

/** Settings that only work where they were written: the Runalyze token is encrypted with that machine's
 *  SESSION_SECRET, the passphrase hash would replace the server's sign-in, last_sync is the server's own. */
export const LOCAL_ONLY = ["secret:runalyze_token", "passphrase_hash", "last_sync"];

export interface Copied { table: string; rows: number; skipped: string[] }

async function columns(c: Client, table: string): Promise<string[]> {
  return (await c.execute(`PRAGMA table_info(${table})`)).rows.map(r => String(r.name));
}

/** `to` may be null on a dry run: nothing is opened or written there. */
export async function migrate(from: Client, to: Client | null, opts: { dryRun?: boolean; withSecrets?: boolean } = {}): Promise<Copied[]> {
  const dryRun = opts.dryRun || !to;
  if (to) { if (!dryRun) await applySchema(to); }
  const out: Copied[] = [];
  for (const table of TABLES) {
    const src = await columns(from, table);
    if (!src.length) { out.push({ table, rows: 0, skipped: [] }); continue; }   // an older database without it
    // only the columns both sides have: a source from an older version may lack the newer ones
    const cols = dryRun || !to ? src : (await columns(to, table)).filter(c => src.includes(c));
    let rows = (await from.execute(`SELECT ${cols.join(", ")} FROM ${table}`)).rows;
    const skipped: string[] = [];
    if (table === "settings" && !opts.withSecrets) {
      rows = rows.filter(r => { const keep = !LOCAL_ONLY.includes(String(r.key)); if (!keep) skipped.push(String(r.key)); return keep; });
    }
    if (!dryRun && to) {
      const sql = `INSERT OR REPLACE INTO ${table} (${cols.join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`;
      const stmts: InStatement[] = rows.map(r => ({ sql, args: cols.map(c => r[c] ?? null) }));
      for (let i = 0; i < stmts.length; i += 200) await to.batch(stmts.slice(i, i + 200), "write");
    }
    out.push({ table, rows: rows.length, skipped });
  }
  return out;
}
