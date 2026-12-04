// Race day: how to run the race itself, over its course.
//
// Pace leads and heart rate guards. Every 100 m of the course gets a time at even effort: a climb costs time and a
// descent gives some back (each 1 % of grade up about 3.3 % slower, down about 1.8 % faster, at most 10 %; the usual
// rule of thumb from grade-adjusted pace). The start is held back a little and the last kilometres pushed, and the
// flat pace is solved so the whole adds up to the target. The course is cut into blocks (start, steady, climb,
// descent, finish); each gets its pace, a heart-rate ceiling from LTHR, and one line on how to run it.

export interface CoursePoint { km: number; ele: number }
export interface Course { runId: number; title: string; date: string; points: CoursePoint[] }
export type BlockKind = "start" | "steady" | "climb" | "descent" | "finish";
export interface Block {
  kind: BlockKind; from: number; to: number;
  pace: number;              // sec/km, the block's average
  hrCap: number | null;      // bpm, null: no ceiling
  rise: number;              // metres up (a climb) or down (a descent)
  big: boolean;              // the climb that decides the race
  note: string;
}
export interface Gel { km: number; sec: number; moved: boolean }
export interface Split { km: number; sec: number }
export interface RacePlan { target: number; flatPace: number; blocks: Block[]; gels: Gel[]; splits: Split[]; gain: number; hasCourse: boolean }

export const RACE_RULES = {
  step: 0.1,            // km per piece
  startKm: 3,           // held back
  startSlower: 8,       // s/km
  finishKm: 3,          // pushed
  finishFaster: 4,      // s/km
  up: 0.033, down: 0.018, maxAdj: 0.1,   // share of pace per 1 % of grade
  climbGrade: 1.2,      // % over 200 m marks a climb or a descent
  shoulder: 0.5,        // % : still rising, so still part of the hill
  climbGap: 0.3,        // km: a flatter stretch this short inside a climb is still the climb
  climbRise: 8,         // m: smaller bumps are run at steady effort
  bigRise: 15,          // m: the climb that decides the race
  gelLead: 0.5,         // km: a gel due on a climb is taken this far before it
  // heart-rate ceilings as shares of LTHR
  cap: { start: 0.9, steady: 0.95, climb: 1.0, descent: 0.95, finish: null } as Record<BlockKind, number | null>,
};

/** Resample a run's distance and elevation streams to one height every 100 m, lightly smoothed. Distance may be in
 *  metres or kilometres. */
export function coursePoints(dist: number[], ele: (number | null)[]): CoursePoint[] {
  const scale = dist[dist.length - 1] > 200 ? 1000 : 1;
  const pts: { d: number; e: number }[] = [];
  dist.forEach((d, i) => { const e = ele[i]; if (d != null && e != null) pts.push({ d: d / scale, e }); });
  if (pts.length < 2) return [];
  const total = pts[pts.length - 1].d, out: CoursePoint[] = [];
  let j = 0;
  for (let k = 0; k * RACE_RULES.step <= total + 1e-9; k++) {
    const km = k * RACE_RULES.step;
    while (j < pts.length - 2 && pts[j + 1].d < km) j++;
    const a = pts[j], b = pts[j + 1];
    const f = b.d > a.d ? Math.min(1, Math.max(0, (km - a.d) / (b.d - a.d))) : 0;
    out.push({ km: Math.round(km * 10) / 10, ele: a.e + (b.e - a.e) * f });
  }
  // a 300 m moving average: GPS heights jump a metre or two between samples
  return out.map((p, i) => {
    const w = out.slice(Math.max(0, i - 1), i + 2);
    return { km: p.km, ele: Math.round((w.reduce((s, x) => s + x.ele, 0) / w.length) * 10) / 10 };
  });
}

/** Height at `km` on the course stretched to the race distance; flat without a course. */
function heightAt(points: CoursePoint[], km: number, raceKm: number): number {
  if (points.length < 2) return 0;
  const x = (km / raceKm) * points[points.length - 1].km;
  const i = Math.min(points.length - 2, Math.floor(x / RACE_RULES.step));
  const a = points[i], b = points[i + 1];
  return a.ele + (b.ele - a.ele) * Math.min(1, Math.max(0, (x - a.km) / (b.km - a.km || 1)));
}

export function racePlan(o: { raceKm: number; target: number; lthr: number; points: CoursePoint[]; gelEvery: number }): RacePlan {
  const R = RACE_RULES, n = Math.round(o.raceKm / R.step);
  const len = (i: number) => Math.min(R.step, o.raceKm - i * R.step);
  const h = Array.from({ length: n + 1 }, (_, i) => heightAt(o.points, Math.min(o.raceKm, i * R.step), o.raceKm));
  const grade = (i: number) => (100 * (h[i + 1] - h[i])) / (len(i) * 1000 || 1);
  // the trend over 200 m decides climb or descent; one steep piece doesn't
  const trend = (i: number) => {
    const a = Math.max(0, i - 1), b = Math.min(n, i + 1);
    return (100 * (h[b] - h[a])) / ((b - a) * R.step * 1000);
  };
  const label: BlockKind[] = [];
  for (let i = 0; i < n; i++) {
    const km = i * R.step, t = trend(i);
    label.push(t >= R.climbGrade ? "climb" : t <= -R.climbGrade ? "descent"
      : km < R.startKm ? "start" : km >= o.raceKm - R.finishKm ? "finish" : "steady");
  }
  // a hill's gentler shoulders still belong to it: grow each climb (descent) while the road keeps rising (falling)
  const flatKind = (i: number): BlockKind => (i * R.step < R.startKm ? "start" : i * R.step >= o.raceKm - R.finishKm ? "finish" : "steady");
  for (const [kind, sign] of [["climb", 1], ["descent", -1]] as const) {
    for (let pass = 0; pass < 2; pass++) for (let i = 0; i < n; i++) {
      if (label[i] !== kind) continue;
      if (i + 1 < n && label[i + 1] === flatKind(i + 1) && sign * trend(i + 1) >= R.shoulder) label[i + 1] = kind;
      if (i > 0 && label[i - 1] === flatKind(i - 1) && sign * trend(i - 1) >= R.shoulder) label[i - 1] = kind;
    }
  }
  // runs of pieces, then climbs and descents too small to matter fold back into the effort around them
  let runs = merge(label.map((k, i) => ({ kind: k, a: i, b: i + 1 })));
  // a short easing inside a climb (or a descent) belongs to it: the hill isn't over
  for (let i = 1; i < runs.length - 1; i++) {
    const [p, r, q] = [runs[i - 1], runs[i], runs[i + 1]];
    if ((p.kind === "climb" || p.kind === "descent") && q.kind === p.kind && r.kind !== "climb" && r.kind !== "descent"
      && (r.b - r.a) * R.step <= R.climbGap + 1e-9) { p.b = q.b; runs.splice(i, 2); i--; }
  }
  runs = runs.map(r => {
    if (r.kind !== "climb" && r.kind !== "descent") return r;
    const rise = Math.abs(h[r.b] - h[r.a]);
    if (rise >= R.climbRise) return r;
    const km = r.a * R.step;
    return { ...r, kind: (km < R.startKm ? "start" : km >= o.raceKm - R.finishKm ? "finish" : "steady") as BlockKind };
  });
  runs = merge(runs);

  // even effort: piece time = flat × (1 + grade cost) + the start and finish offsets; solve flat for the target
  const adj = (i: number) => { const g = grade(i); return g >= 0 ? Math.min(R.maxAdj, R.up * g) : -Math.min(R.maxAdj, R.down * -g); };
  const off = (i: number) => (i * R.step < R.startKm ? R.startSlower : i * R.step >= o.raceKm - R.finishKm ? -R.finishFaster : 0);
  let fixed = 0, per = 0;
  for (let i = 0; i < n; i++) { fixed += len(i) * off(i); per += len(i) * (1 + adj(i)); }
  const flat = (o.target - fixed) / per;
  const t = Array.from({ length: n }, (_, i) => len(i) * (flat * (1 + adj(i)) + off(i)));
  const cum = [0]; t.forEach(x => cum.push(cum[cum.length - 1] + x));
  const kmAt = (i: number) => Math.min(o.raceKm, i * R.step);

  const climbs = runs.filter(r => r.kind === "climb").map(r => h[r.b] - h[r.a]);
  const biggest = climbs.length ? Math.max(...climbs) : 0;
  const blocks: Block[] = runs.map(r => {
    const from = kmAt(r.a), to = kmAt(r.b), sec = cum[r.b] - cum[r.a];
    const rise = Math.round(Math.abs(h[r.b] - h[r.a]));
    const big = r.kind === "climb" && rise >= R.bigRise && h[r.b] - h[r.a] === biggest;
    const cap = R.cap[r.kind];
    return { kind: r.kind, from: round1(from), to: round1(to), pace: Math.round(sec / (to - from)), hrCap: cap == null ? null : Math.round(o.lthr * cap),
      rise, big, note: note(r.kind, rise, big) };
  });

  // gels: one every gelEvery minutes; one due on a climb is taken just before it
  const gels: Gel[] = [];
  const timeAt = (km: number) => { const i = Math.min(n - 1, Math.floor(km / R.step)); return cum[i] + (cum[i + 1] - cum[i]) * ((km - i * R.step) / len(i)); };
  const kmAtTime = (s: number) => { const i = cum.findIndex(c => c >= s); return i <= 0 ? 0 : kmAt(i - 1) + len(i - 1) * ((s - cum[i - 1]) / (cum[i] - cum[i - 1])); };
  for (let s = o.gelEvery * 60; s < o.target - 10 * 60; s += o.gelEvery * 60) {
    let km = kmAtTime(s), moved = false;
    const on = blocks.find(b => b.kind === "climb" && km >= b.from - 0.1 && km < b.to);
    if (on) { km = Math.max(0, on.from - R.gelLead); moved = true; }
    gels.push({ km: round1(km), sec: Math.round(timeAt(km)), moved });
  }
  const splits: Split[] = [];
  for (let k = 5; k < o.raceKm; k += 5) splits.push({ km: k, sec: Math.round(timeAt(k)) });
  splits.push({ km: o.raceKm, sec: Math.round(cum[n]) });
  let gain = 0;
  for (let i = 0; i < n; i++) gain += Math.max(0, h[i + 1] - h[i]);
  return { target: o.target, flatPace: Math.round(flat), blocks, gels, splits, gain: Math.round(gain), hasCourse: o.points.length > 1 };
}

const round1 = (x: number) => Math.round(x * 10) / 10;

function merge<T extends { kind: BlockKind; a: number; b: number }>(rs: T[]): T[] {
  const out: T[] = [];
  for (const r of rs) {
    const l = out[out.length - 1];
    if (l && l.kind === r.kind) l.b = r.b; else out.push({ ...r });
  }
  // a sliver under 400 m joins the block before it (or after it, at the start)
  for (let i = 0; i < out.length; i++) {
    if ((out[i].b - out[i].a) * RACE_RULES.step >= 0.4 - 1e-9 || out.length === 1) continue;
    if (out[i].kind === "climb" || out[i].kind === "descent") continue;
    if (i > 0) { out[i - 1].b = out[i].b; out.splice(i, 1); i--; }
    else if (out[1]) { out[1].a = out[0].a; out.splice(0, 1); i--; }
  }
  return out;
}

function note(kind: BlockKind, rise: number, big: boolean): string {
  switch (kind) {
    case "start": return "Let the crowd go. Settle your breathing; the time lost here is seconds.";
    case "steady": return "Goal effort: controlled, you could say a short sentence. Don't bank time for the hills.";
    case "climb": return big
      ? `The hill that decides the race, ${rise} m up. Run it by effort: shorter steps, let the pace drop, keep under the ceiling. Climbs load the calves most.`
      : `${rise} m up. By effort, not pace: shorter steps, keep under the ceiling.`;
    case "descent": return `${rise} m down. Let it carry you with quick, light steps; back to goal effort within 300–400 m of the top.`;
    case "finish": return "Everything left. No ceiling: push to the line.";
  }
}
