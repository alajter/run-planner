import { describe, expect, it } from "vitest";
import { coursePoints, racePlan } from "../src/lib/engine/race";

// a made-up course: flat, a 20 m hill from km 12 to 13, down again to km 14, flat to the finish
const HILL = (km: number) => (km < 12 ? 5 : km < 13 ? 5 + 20 * (km - 12) : km < 14 ? 25 - 20 * (km - 13) : 5);
const dist = Array.from({ length: 2111 }, (_, i) => i * 10);          // metres, every 10 m
const hilly = coursePoints(dist, dist.map(m => HILL(m / 1000)));

describe("race day", () => {
  it("adds up to the target, flat or hilly", () => {
    for (const points of [[], hilly]) {
      const p = racePlan({ raceKm: 21.1, target: 7140, lthr: 170, points, gelEvery: 30 });
      expect(p.splits[p.splits.length - 1].sec).toBe(7140);
      const sum = p.blocks.reduce((a, b) => a + b.pace * (b.to - b.from), 0);
      expect(Math.abs(sum - 7140)).toBeLessThan(15);
    }
  });

  it("holds the start back, pushes the finish, and has no climb on a flat course", () => {
    const p = racePlan({ raceKm: 21.1, target: 7140, lthr: 170, points: [], gelEvery: 30 });
    expect(p.hasCourse).toBe(false);
    expect(p.blocks.map(b => b.kind)).toEqual(["start", "steady", "finish"]);
    const [start, steady, finish] = p.blocks;
    expect(start.pace).toBeGreaterThan(steady.pace);
    expect(finish.pace).toBeLessThan(steady.pace);
    expect(finish.hrCap).toBeNull();
    expect(start.hrCap).toBe(153);   // 90 % of 170
  });

  it("finds the hill, slows it, gives some back on the way down", () => {
    const p = racePlan({ raceKm: 21.1, target: 7140, lthr: 170, points: hilly, gelEvery: 30 });
    const climb = p.blocks.find(b => b.kind === "climb")!, down = p.blocks.find(b => b.kind === "descent")!;
    const steady = p.blocks.find(b => b.kind === "steady")!;
    expect(climb.from).toBeGreaterThanOrEqual(11.7);
    expect(climb.to).toBeLessThanOrEqual(13.3);
    expect(climb.rise).toBeGreaterThanOrEqual(17);
    expect(climb.big).toBe(true);
    expect(climb.pace - steady.pace).toBeGreaterThan(15);
    expect(down.pace).toBeLessThan(steady.pace);
    expect(p.gain).toBeGreaterThanOrEqual(18);
  });

  it("puts a gel due on the climb just before it", () => {
    // at 1:59 (about 5:38/km) a gel every 35 min falls at about km 6.2 and 12.4: the second is on the hill
    const p = racePlan({ raceKm: 21.1, target: 7140, lthr: 170, points: hilly, gelEvery: 35 });
    const climb = p.blocks.find(b => b.kind === "climb")!;
    const moved = p.gels.find(g => g.moved);
    expect(moved).toBeDefined();
    expect(moved!.km).toBeLessThan(climb.from);
    expect(p.gels.every(g => g.km < climb.from || g.km >= climb.to)).toBe(true);
  });

  it("gels: one every N minutes, none in the last 10", () => {
    const p = racePlan({ raceKm: 21.1, target: 7140, lthr: 170, points: [], gelEvery: 30 });
    expect(p.gels.map(g => Math.round(g.sec / 60))).toEqual([30, 60, 90]);
  });

  it("resamples a stream in km or metres to 100 m steps", () => {
    const a = coursePoints([0, 0.5, 1], [0, 10, 0]);
    const b = coursePoints([0, 500, 1000], [0, 10, 0]);
    expect(a.length).toBe(11);
    expect(a).toEqual(b);
    expect(a[5].ele).toBeGreaterThan(5);
  });
});
