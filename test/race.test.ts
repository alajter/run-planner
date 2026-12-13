import { describe, expect, it } from "vitest";
import { coursePoints, racePlan } from "../src/lib/engine/race";

// a made-up course: a 14 m bump at km 4–5, a 20 m hill from km 12 to 13, down again to km 14, flat to the finish
const HILL = (km: number) => (km < 4 ? 5 : km < 4.5 ? 5 + 28 * (km - 4) : km < 5 ? 19 - 28 * (km - 4.5)
  : km < 12 ? 5 : km < 13 ? 5 + 20 * (km - 12) : km < 14 ? 25 - 20 * (km - 13) : 5);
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
    expect(p.blocks.map(b => b.kind)).toEqual(["start", "settle", "hold", "finish"]);
    const [start, steady, , finish] = p.blocks;
    expect(start.pace).toBeGreaterThan(steady.pace);
    expect(finish.pace).toBeLessThan(steady.pace);
    expect(finish.hrCap).toBeNull();
    expect(start.hrCap).toBe(153);   // 90 % of 170
  });

  it("at most five blocks: the deciding hill is one, smaller hills are notes inside the others", () => {
    const p = racePlan({ raceKm: 21.1, target: 7140, lthr: 170, points: hilly, gelEvery: 30 });
    expect(p.blocks.map(b => b.kind)).toEqual(["start", "settle", "hill", "hold", "finish"]);
    const [, settle, hill, hold] = p.blocks;
    expect(hill.from).toBeGreaterThanOrEqual(11.7);
    expect(hill.to).toBeLessThanOrEqual(13.3);
    expect(hill.rise).toBeGreaterThanOrEqual(17);
    expect(hill.pace - settle.pace).toBeGreaterThan(15);
    // the bump at km 4–5 is a note in Settle in; the way down from the hill is a note in Hold, run faster
    expect(settle.hills.map(x => x.dir)).toContain("up");
    const down = hold.hills.find(x => x.dir === "down")!;
    expect(down.pace).toBeLessThan(settle.pace);
    expect(p.gain).toBeGreaterThanOrEqual(28);
  });

  it("for the watch: whole-km edges, a pace band and a ceiling; no pace alert on the hill, no ceiling at the finish", () => {
    const p = racePlan({ raceKm: 21.1, target: 7140, lthr: 170, points: hilly, gelEvery: 30 });
    expect(p.blocks.slice(0, -1).every(b => Number.isInteger(b.to))).toBe(true);
    expect(p.blocks.map(b => [b.from, b.to])).toEqual([[0, 3], [3, 12], [12, 13], [13, 18], [18, 21.1]]);
    const [start, , hill, , finish] = p.blocks;
    expect(start.alarm).toEqual({ fast: start.pace - 10, slow: start.pace + 10, hr: 153 });
    expect(hill.alarm).toEqual({ fast: null, slow: null, hr: 170 });
    expect(finish.alarm).toEqual({ fast: null, slow: finish.pace + 10, hr: null });
  });

  it("puts a gel due on the climb just before it", () => {
    // at 1:59 (about 5:38/km) a gel every 35 min falls at about km 6.2 and 12.4: the second is on the hill
    const p = racePlan({ raceKm: 21.1, target: 7140, lthr: 170, points: hilly, gelEvery: 35 });
    const climb = p.blocks.find(b => b.kind === "hill")!;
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
