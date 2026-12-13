import { describe, expect, it } from "vitest";
import { analyze } from "../src/lib/analysis";
import { demoRunner } from "../demo/runner.mjs";

// the demo runner's last easy run with strides: easy running, then 6 strides of 20 s with a jog back after each
const demo = demoRunner("2026-11-25");
const run = demo.runs.filter(r => r.strides).at(-1)!;

describe("analyze", () => {
  it("splits an easy run from its strides", () => {
    const a = analyze(run.streams);
    expect(a.easy).not.toBeNull();
    expect(a.strides!.n).toBe(6);
    expect(a.easy!.km).toBeGreaterThan(run.km - 1.6);
    expect(a.easy!.km).toBeLessThan(run.km - 0.6);
    expect(a.easy!.km + a.strides!.km).toBeCloseTo(run.km, 1);
    expect(a.easy!.hr).toBeLessThan(run.maxHr);
  });

  it("leaves a steady run whole", () => {
    const steady = demo.runs.find(r => r.kind === "easy" && !r.strides)!;
    expect(analyze(steady.streams).easy).toBeNull();
  });

  it("cuts a run into 100 m steps", () => {
    const a = analyze(run.streams);
    expect(a.series!.length).toBeGreaterThan(run.km * 10 - 2);
  });

  it("finds the same strides when the stream comes one point every 4 s (Runalyze's 1,000-point cap)", () => {
    const sparse = Object.fromEntries(Object.entries(run.streams).map(([k, v]) => [k, (v as unknown[]).filter((_, i) => i % 4 === 0)]));
    const a = analyze(sparse);
    expect(a.easy).not.toBeNull();
    expect(a.strides!.n).toBe(6);
    expect(a.easy!.km).toBeGreaterThan(run.km - 1.6);
    expect(a.easy!.km).toBeLessThan(run.km - 0.6);
  });
});

describe("route", () => {
  it("has one position per 100 m step", () => {
    const a = analyze(run.streams);
    expect(a.route).toBeDefined();
    expect(a.route!.length).toBe(a.series!.length);
  });
  it("is absent without GPS", () => {
    const { latitude, longitude, ...noGps } = run.streams;
    void latitude; void longitude;
    expect(analyze(noGps).route).toBeUndefined();
  });
  it("holds the last position through a GPS dropout and ignores 0,0", () => {
    const n = run.streams.distance.length;
    const lat = run.streams.latitude.map((x: number, i: number) => (i > n / 3 && i < n / 2 ? null : i < 5 ? 0 : x));
    const a = analyze({ ...run.streams, latitude: lat });
    expect(a.route!.every(p => Number.isFinite(p[0]) && p[0] !== 0)).toBe(true);
  });
});
