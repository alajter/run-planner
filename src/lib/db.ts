// One database: Turso (libSQL) in production, a local SQLite file in development. Same SQL both ways.
import { createClient, type Client, type InValue } from "@libsql/client";

let client: Client | null = null;
let migrated: Promise<void> | null = null;

/** The database to use. RUN_PLANNER_DB_URL and RUN_PLANNER_DB_TOKEN come first: Vercel's Turso integration
 *  can point TURSO_DATABASE_URL at a fresh branch for every deployment, and variables it didn't create are
 *  left alone. Then the Turso names, then a local file. */
export function dbTarget(): { url: string; authToken?: string } {
  const own = env("RUN_PLANNER_DB_URL");
  if (own) return { url: own, authToken: env("RUN_PLANNER_DB_TOKEN") };
  return { url: env("TURSO_DATABASE_URL") || "file:local.db", authToken: env("TURSO_AUTH_TOKEN") };
}

/** A variable as pasted: values copied from a .env file often keep their quotes, and those break the URL. */
function env(name: string): string | undefined {
  const v = process.env[name]?.trim().replace(/^(["'])(.*)\1$/, "$2").trim();
  return v || undefined;
}

export function db(): Client {
  if (!client) client = createClient(dbTarget());
  return client;
}

const SCHEMA = [
  // runs as Runalyze reports them, plus the run's own analysis once read from its streams
  `CREATE TABLE IF NOT EXISTS runs (
     id INTEGER PRIMARY KEY, date TEXT NOT NULL, datetime TEXT, title TEXT, type TEXT,
     km REAL NOT NULL, sec INTEGER NOT NULL, hr REAL, hr_max REAL, vo2 REAL, trimp REAL,
     cadence REAL, decoupling REAL, temp REAL, ignored INTEGER NOT NULL DEFAULT 0,
     analysis TEXT, analyzed_at TEXT)`,
  `CREATE INDEX IF NOT EXISTS runs_date ON runs(date)`,
  // overnight markers: hrv, rhr, sleep (minutes) — one value per kind per day
  `CREATE TABLE IF NOT EXISTS markers (kind TEXT NOT NULL, date TEXT NOT NULL, value REAL NOT NULL,
     PRIMARY KEY (kind, date))`,
  // other sports (strength, cycling…): only their TRIMP, which counts toward fitness and fatigue
  `CREATE TABLE IF NOT EXISTS loads (id INTEGER PRIMARY KEY, date TEXT NOT NULL, sport TEXT, trimp REAL)`,
  // the night's sleep stages (minutes), dated by the morning it ended; the longest entry of the night
  `CREATE TABLE IF NOT EXISTS nights (date TEXT PRIMARY KEY, total REAL NOT NULL, deep REAL, rem REAL, light REAL, awake REAL)`,
  // Runalyze's own calculations and prognosis, one snapshot a day
  `CREATE TABLE IF NOT EXISTS snapshots (date TEXT PRIMARY KEY, calc TEXT NOT NULL, prognosis TEXT)`,
  // settings and the goal, as key → JSON
  `CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)`,
  // the plan as built: one row per day
  `CREATE TABLE IF NOT EXISTS plan (date TEXT PRIMARY KEY, kind TEXT NOT NULL, km REAL, strides INTEGER NOT NULL DEFAULT 0,
     note TEXT, week TEXT NOT NULL, built_at TEXT NOT NULL)`,
  // the plan changed by hand: one row per day, over the engine's session (and over a frozen one). kind 'rest' removes the day's session.
  `CREATE TABLE IF NOT EXISTS plan_edit (date TEXT PRIMARY KEY, kind TEXT NOT NULL, km REAL, strides INTEGER NOT NULL DEFAULT 0, note TEXT)`,
  `CREATE TABLE IF NOT EXISTS sync_log (at TEXT PRIMARY KEY, ok INTEGER NOT NULL, summary TEXT)`,
];

// columns added after a table was first made: [table, column, type]
const COLUMNS: [string, string, string][] = [
  ["runs", "indoor", "INTEGER"],          // 1: recorded without GPS (a treadmill), from the sync
  ["runs", "treadmill_set", "INTEGER"],   // 1 or 0: set by hand on the run page, over the sync's guess
  ["runs", "wind", "REAL"],               // km/h at the start, from Runalyze's weather lookup
  ["runs", "temp_set", "REAL"],           // °C set by hand on the run page, over Runalyze's (the sync rewrites temp, not this)
  ["runs", "sun_set", "INTEGER"],         // 1 direct sun, 0 shade or cloud, null: guessed from the clock
  ["runs", "place", "TEXT"],              // the route name Runalyze gives (the neighbourhood), read with the run's streams
  ["runs", "km_set", "REAL"],             // distance and time set by hand over the recorded ones (a watch paused while running); the sync never writes these
  ["runs", "sec_set", "INTEGER"],
  ["runs", "wind_set", "REAL"],           // km/h set by hand on the run page, over the weather lookup's (the sync rewrites wind, not this)
];

/** Create the tables and add any later columns: safe to run on any database, any number of times. */
export async function applySchema(c: Client) {
  await c.batch(SCHEMA, "write");
  for (const [t, col, type] of COLUMNS) {
    const has = (await c.execute(`PRAGMA table_info(${t})`)).rows.some(r => r.name === col);
    if (!has) await c.execute(`ALTER TABLE ${t} ADD COLUMN ${col} ${type}`);
  }
}

export async function ready(): Promise<Client> {
  const c = db();
  if (!migrated) migrated = applySchema(c);
  await migrated;
  return c;
}

export async function all<T = Record<string, unknown>>(sql: string, args: InValue[] = []): Promise<T[]> {
  const c = await ready();
  const r = await c.execute({ sql, args });
  return r.rows.map(row => ({ ...row }) as T);
}

export async function one<T = Record<string, unknown>>(sql: string, args: InValue[] = []): Promise<T | null> {
  return (await all<T>(sql, args))[0] ?? null;
}

export async function run(sql: string, args: InValue[] = []) {
  const c = await ready();
  return c.execute({ sql, args });
}

export async function getSetting<T>(key: string, fallback: T): Promise<T> {
  const r = await one<{ value: string }>("SELECT value FROM settings WHERE key=?", [key]);
  return r ? (JSON.parse(r.value) as T) : fallback;
}

export async function setSetting(key: string, value: unknown) {
  await run("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
    [key, JSON.stringify(value)]);
}
