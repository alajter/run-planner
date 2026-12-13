import { afterEach, describe, expect, it } from "vitest";
import { dbTarget } from "../src/lib/db";

const KEYS = ["RUN_PLANNER_DB_URL", "RUN_PLANNER_DB_TOKEN", "TURSO_DATABASE_URL", "TURSO_AUTH_TOKEN"];
const saved = Object.fromEntries(KEYS.map(k => [k, process.env[k]]));
afterEach(() => { for (const k of KEYS) if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k]; });
const set = (o: Record<string, string>) => { for (const k of KEYS) delete process.env[k]; Object.assign(process.env, o); };

describe("dbTarget", () => {
  it("prefers the app's own variables over the integration's", () => {
    set({ RUN_PLANNER_DB_URL: "libsql://main.example.io", RUN_PLANNER_DB_TOKEN: "a", TURSO_DATABASE_URL: "libsql://dpl-x.example.io", TURSO_AUTH_TOKEN: "b" });
    expect(dbTarget()).toEqual({ url: "libsql://main.example.io", authToken: "a" });
  });
  it("strips quotes and spaces pasted from a .env file", () => {
    set({ RUN_PLANNER_DB_URL: ' "libsql://main.example.io" ', RUN_PLANNER_DB_TOKEN: "'tok'\n" });
    expect(dbTarget()).toEqual({ url: "libsql://main.example.io", authToken: "tok" });
  });
  it("falls back to the Turso names, then a local file", () => {
    set({ TURSO_DATABASE_URL: "libsql://t.example.io" });
    expect(dbTarget().url).toBe("libsql://t.example.io");
    set({});
    expect(dbTarget().url).toBe("file:local.db");
  });
});
