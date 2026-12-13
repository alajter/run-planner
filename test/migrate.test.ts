import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createClient, type Client } from "@libsql/client";
import { beforeEach, describe, expect, it } from "vitest";
import { applySchema } from "../src/lib/db";
import { migrate } from "../src/lib/migrate";

let from: Client, to: Client;
beforeEach(async () => {
  const dir = mkdtempSync(join(tmpdir(), "migrate-"));
  from = createClient({ url: `file:${join(dir, "from.db")}` });
  to = createClient({ url: `file:${join(dir, "to.db")}` });
  await applySchema(from);
  await from.batch([
    "INSERT INTO runs (id, date, km, sec, ignored, treadmill_set) VALUES (1, '2026-11-19', 7.3, 3150, 0, NULL), (2, '2026-11-19', 6.1, 3177, 1, 0)",
    `INSERT INTO settings (key, value) VALUES ('plan', '{"race":{"label":"My Half"}}'), ('passphrase_hash', '"x"'),
       ('secret:runalyze_token', '"y"'), ('last_sync', '"2026-12-01"'), ('tz', '"Europe/Lisbon"')`,
    "INSERT INTO plan (date, kind, km, strides, week, built_at) VALUES ('2026-11-01', 'long', 7, 0, '2026-11-01', 'x')",
  ], "write");
});
const count = async (c: Client, t: string) => Number((await c.execute(`SELECT count(*) AS n FROM ${t}`)).rows[0].n);

describe("migrate", () => {
  it("copies the runs with their flags, the race and the asked days, and keeps local-only settings back", async () => {
    const res = await migrate(from, to);
    expect(res.find(r => r.table === "runs")?.rows).toBe(2);
    expect((await to.execute("SELECT ignored, treadmill_set FROM runs WHERE id=2")).rows[0]).toMatchObject({ ignored: 1, treadmill_set: 0 });
    expect(await count(to, "plan")).toBe(1);
    const keys = (await to.execute("SELECT key FROM settings ORDER BY key")).rows.map(r => r.key);
    expect(keys).toEqual(["plan", "tz"]);
    expect(res.find(r => r.table === "settings")?.skipped.sort()).toEqual(["last_sync", "passphrase_hash", "secret:runalyze_token"]);
  });

  it("replaces rows with the same key and keeps rows only the target has", async () => {
    await applySchema(to);
    await to.batch([
      "INSERT INTO plan (date, kind, km, strides, week, built_at) VALUES ('2026-11-01', 'long', 13.6, 0, '2026-10-25', 'example'), ('2026-12-03', 'easy', 5, 0, '2026-11-29', 'x')",
      `INSERT INTO settings (key, value) VALUES ('passphrase_hash', '"server"')`,
    ], "write");
    await migrate(from, to);
    expect((await to.execute("SELECT km FROM plan WHERE date='2026-11-01'")).rows[0].km).toBe(7);
    expect(await count(to, "plan")).toBe(2);
    expect((await to.execute("SELECT value FROM settings WHERE key='passphrase_hash'")).rows[0].value).toBe('"server"');
  });

  it("writes nothing on a dry run", async () => {
    const res = await migrate(from, null, { dryRun: true });
    expect(res.find(r => r.table === "runs")?.rows).toBe(2);
    expect((await to.execute("SELECT name FROM sqlite_master WHERE type='table'")).rows.length).toBe(0);
  });

  it("copies from an older database that lacks the newer columns", async () => {
    const dir = mkdtempSync(join(tmpdir(), "migrate-old-"));
    const old = createClient({ url: `file:${join(dir, "old.db")}` });
    await old.execute("CREATE TABLE runs (id INTEGER PRIMARY KEY, date TEXT NOT NULL, km REAL NOT NULL, sec INTEGER NOT NULL, ignored INTEGER NOT NULL DEFAULT 0)");
    await old.execute("INSERT INTO runs VALUES (5, '2026-10-01', 10, 3600, 0)");
    const res = await migrate(old, to);
    expect(res.find(r => r.table === "runs")?.rows).toBe(1);
    expect(res.find(r => r.table === "plan")?.rows).toBe(0);
    expect((await to.execute("SELECT km, treadmill_set FROM runs WHERE id=5")).rows[0]).toMatchObject({ km: 10, treadmill_set: null });
  });

  it("copies the secrets only when asked", async () => {
    await migrate(from, to, { withSecrets: true });
    expect(await count(to, "settings")).toBe(5);
  });
});
