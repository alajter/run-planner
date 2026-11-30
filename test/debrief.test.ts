import { describe, expect, it } from "vitest";
import { debrief, type RunRow } from "../src/lib/engine/debrief";

// made-up runs: easy outdoor runs at about 7:00/km, 145 bpm, 160 spm
let id = 1;
const run = (o: Partial<RunRow>): RunRow => ({ id: id++, date: "2026-11-20", km: 6, sec: 6 * 420, hr: 140, cadence: 160,
  decoupling: 4, temp: 18, vo2: 38, analysis: null, datetime: "2026-11-20T19:00:00Z", ...o });
const recent = [0, 1, 2, 3, 4].map(i => run({ date: `2026-11-1${i}`, km: 6, sec: 6 * (415 + i * 3), hr: 143 }));
const asked = { date: "2026-11-29", kind: "long", km: 9.4, strides: false } as never;
const texts = (d: ReturnType<typeof debrief>) => [...d.keep, ...d.change, ...d.notes].map(x => x.text).join(" | ");

describe("debrief on a treadmill", () => {
  // slow on the belt, with the watch's GPS losing distance indoors: a big "drift" that isn't one
  const tm = run({ date: "2026-11-29", km: 9.5, sec: 4800, hr: 136, cadence: 148, decoupling: 16, treadmill: true });
  const d = debrief(tm, asked, 145, recent);
  it("says it's a treadmill run and judges no drift, pacing, beats per km or cadence", () => {
    expect(d.notes[0].text).toMatch(/^Treadmill run/);
    expect([...d.keep, ...d.change].map(x => x.text).join(" | ")).not.toMatch(/drift|beats|Cadence|split|faded/);
    expect(d.notes).toHaveLength(1);
    expect(d.bpkMedian).toBeNull();
  });
  it("still checks the distance and the effort", () => {
    expect(d.checks.map(c => c.word)).toEqual(["as asked", "easy, as asked"]);
    expect(d.headline).toBe("As asked");
  });
});

describe("debrief at an unusual pace", () => {
  it("doesn't blame heat or tiredness for more beats per km on a much slower run", () => {
    const slow = run({ date: "2026-11-29", km: 9.4, sec: Math.round(9.4 * 510), hr: 136, cadence: 148, decoupling: 4 });
    const d = debrief(slow, asked, 145, recent);
    expect(texts(d)).not.toMatch(/cost more beats|Cadence/);
    expect(d.notes.map(x => x.text).join(" ")).toMatch(/8:30\/km, slower than your usual 7:01/);
  });
  it("compares beats per km and cadence with runs at a similar pace", () => {
    const like = run({ date: "2026-11-29", km: 6, sec: 6 * 420, hr: 160, cadence: 150, decoupling: 4 });
    const d = debrief(like, null, 145, recent);
    expect(texts(d)).toMatch(/cost more beats than usual: .* at this pace/);
    expect(texts(d)).toMatch(/Cadence 150 spm, lower than your usual 160 at this pace/);
  });
});
