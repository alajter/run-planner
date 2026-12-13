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

describe("conditions set by hand", () => {
  it("direct sun counts at 20 °C even in the evening", () => expect(heat(run({ sun: true, datetime: "2026-11-15T18:00:00Z" }))).toBe("sun"));
  it("shade or cloud cancels the midday guess", () => expect(heat(run({ sun: false }))).toBeNull());
  it("shade does not cancel 26 °C", () => expect(heat(run({ temp: 26, sun: false }))).toBe("hot"));
  it("direct sun below 20 °C is still not heat", () => expect(heat(run({ temp: 15, sun: true }))).toBeNull());
  it("direct sun at 26 °C says so", () => {
    const d = debrief(run({ temp: 30, sun: true, hr: 149 }), asked, 145, []);
    expect(d.headline).toBe("A touch hard: the heat");
    expect(d.change[0].text).toContain("direct sun");
  });
  it("a strong wind alone allows a few beats", () => {
    const evening = { temp: 15, datetime: "2026-11-15T18:00:00Z" };
    expect(debrief(run({ ...evening, hr: 148, wind: true }), asked, 145, []).headline).toBe("A touch hard: the wind");
    expect(debrief(run({ ...evening, hr: 149, wind: true }), asked, 145, []).headline).toBe("Harder than asked");
  });
  it("heat and wind add up", () => {
    const d = debrief(run({ temp: 28, hr: 153, wind: true }), asked, 145, []);
    expect(d.headline).toBe("A touch hard: the heat and wind");
    expect(debrief(run({ temp: 28, hr: 154, wind: true }), asked, 145, []).headline).toBe("Harder than asked");
  });
});

describe("heat adjustment", () => {
  const adj = { bpm: 8, until: "2026-12-27" };
  it("raises the ceiling the effort check reads", () => {
    const d = debrief(run({ temp: 20, datetime: "2026-11-15T18:00:00Z", hr: 153 }), asked, 145, [], adj);
    expect(d.checks.find(c => c.label === "Effort")).toMatchObject({ asked: "≤ 153 bpm", ok: true });
    expect(d.headline).toBe("As asked");
    expect(d.notes[0].text).toContain("from 145 to 153");
  });
  it("still flags a run well over the raised ceiling", () => {
    const d = debrief(run({ temp: 20, datetime: "2026-11-15T18:00:00Z", hr: 156 }), asked, 145, [], adj);
    expect(d.headline).toBe("Harder than asked");
  });
  it("adds its slack on top in the heat", () =>
    expect(debrief(run({ temp: 30, hr: 158 }), asked, 145, [], adj).headline).toBe("A touch hard: the heat"));
  it("no adjustment, no note", () => expect(debrief(run({}), asked, 145, []).notes).toEqual([]));
});
