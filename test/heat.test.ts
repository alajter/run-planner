import { describe, expect, it } from "vitest";
import { debrief, heat, type RunRow } from "../src/lib/engine/debrief";

// a made-up long run at midday in the sun
const run = (o: Partial<RunRow>): RunRow => ({ id: 1, date: "2026-11-15", km: 12, sec: 4500, hr: 148, cadence: 170,
  decoupling: 6, temp: 24, vo2: 45, analysis: null, datetime: "2026-11-15T12:00:00Z", ...o });
const asked = { date: "2026-11-15", kind: "long", km: 12, strides: false } as never;

describe("heat", () => {
  it("26 °C or more at any hour", () => expect(heat(run({ temp: 26, datetime: "2026-11-15T19:00:00Z" }))).toBe("hot"));
  it("20 °C or more in the midday sun", () => expect(heat(run({}))).toBe("sun"));
  it("a run that starts before 11 and runs into it counts", () => expect(heat(run({ datetime: "2026-11-15T10:30:00Z" }))).toBe("sun"));
  it("not a cool midday", () => expect(heat(run({ temp: 14 }))).toBeNull());
  it("not a 25 °C evening", () => expect(heat(run({ datetime: "2026-11-15T18:00:00Z" }))).toBeNull());
});

describe("debrief in the heat", () => {
  it("a few beats over in the midday sun reads neutral", () => {
    const d = debrief(run({}), asked, 145, []);
    expect(d.headline).toBe("A touch hard: the heat");
    expect(d.neutral).toBe(true);
    expect(d.change[0].text).toContain("midday sun");
  });
  it("well over the ceiling is still harder than asked", () => {
    const d = debrief(run({ hr: 155 }), asked, 145, []);
    expect(d.headline).toBe("Harder than asked");
    expect(d.neutral).toBe(false);
  });
  it("the same run in the evening is harder than asked", () =>
    expect(debrief(run({ datetime: "2026-11-15T18:00:00Z" }), asked, 145, []).headline).toBe("Harder than asked"));
});

describe("debrief in the wind", () => {
  const cool = { temp: 15, datetime: "2026-12-08T17:00:00+02:00" };
  it("a few beats over on a windy day reads neutral, and says where the wind comes from", () => {
    const d = debrief(run({ ...cool, hr: 150, wind: 22 }), asked, 145, []);
    expect(d.headline).toBe("A touch hard: the wind");
    expect(d.neutral).toBe(true);
    expect(d.change[0].text).toMatch(/^Wind 22 km\/h where you started/);
  });
  it("a light wind changes nothing", () =>
    expect(debrief(run({ ...cool, hr: 150, wind: 12 }), asked, 145, []).headline).toBe("Harder than asked"));
  it("no wind indoors", () =>
    expect(debrief(run({ ...cool, hr: 150, wind: 22, treadmill: true }), asked, 145, []).headline).toBe("Harder than asked"));
  it("well over the ceiling is still harder than asked", () =>
    expect(debrief(run({ ...cool, hr: 156, wind: 30 }), asked, 145, []).headline).toBe("Harder than asked"));
});

describe("conditions set by hand", () => {
  it("direct sun counts at 20 °C even in the evening", () => expect(heat(run({ sun: true, datetime: "2026-11-15T18:00:00Z" }))).toBe("sun"));
  it("shade or cloud cancels the midday guess", () => expect(heat(run({ sun: false }))).toBeNull());
  it("shade does not cancel 26 °C", () => expect(heat(run({ temp: 26, sun: false }))).toBe("hot"));
  it("direct sun below 20 °C is still not heat", () => expect(heat(run({ temp: 15, sun: true }))).toBeNull());
  it("direct sun at 30 °C says so", () => {
    const d = debrief(run({ temp: 30, sun: true, hr: 149 }), asked, 145, []);
    expect(d.headline).toBe("A touch hard: the heat");
    expect(d.change[0].text).toContain("direct sun");
  });
  it("a wind set by hand says so, and counts from 20 km/h", () => {
    const cool = { temp: 15, datetime: "2026-11-15T18:00:00Z", windSet: true };
    const d = debrief(run({ ...cool, hr: 149, wind: 25 }), asked, 145, []);
    expect(d.headline).toBe("A touch hard: the wind");
    expect(d.change[0].text).toContain("(set by you)");
    expect(debrief(run({ ...cool, hr: 149, wind: 10 }), asked, 145, []).headline).toBe("Harder than asked");
  });
});

describe("heat adjustment", () => {
  const adj = { bpm: 8, until: "2026-12-27" };
  const evening = { temp: 20, datetime: "2026-11-15T18:00:00Z" };
  it("raises the ceiling the effort check reads", () => {
    const d = debrief(run({ ...evening, hr: 153 }), asked, 145, [], adj);
    expect(d.checks.find(c => c.label === "Effort")).toMatchObject({ asked: "≤ 153 bpm", ok: true });
    expect(d.headline).toBe("As asked");
    expect(d.notes[0].text).toContain("from 145 to 153");
  });
  it("still flags a run well over the raised ceiling", () =>
    expect(debrief(run({ ...evening, hr: 156 }), asked, 145, [], adj).headline).toBe("Harder than asked"));
  it("adds the heat's allowance on top", () =>
    expect(debrief(run({ temp: 30, hr: 158 }), asked, 145, [], adj).headline).toBe("A touch hard: the heat"));
  it("no adjustment, no note", () => expect(debrief(run({}), asked, 145, []).notes).toEqual([]));
});
