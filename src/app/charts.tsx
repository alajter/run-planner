// Small server-rendered SVG charts: a trace over a run's distance, the readiness gauge, and the
// plan's weekly bars. Colours come from the theme tokens, so they follow light and dark.
import { dateShort } from "./ui";

const pct = (xs: number[], p: number) => {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.max(0, Math.round((s.length - 1) * p)))];
};

/** A line over distance (km). `cut` shades from there to the end (the strides). `up` = higher values plot lower (pace). */
export function Trace({ pts, cut, fmt, invert = false, label, colour = "var(--text)", minSpan = 0, refY = null, refLabel }: {
  pts: { x: number; y: number | null }[]; cut?: number | null; fmt: (v: number) => string; invert?: boolean; label: string; colour?: string;
  minSpan?: number;            // the narrowest range drawn: an even run stays a flat line, not a mountain range
  refY?: number | null; refLabel?: string;   // a line to read against (the asked ceiling)
}) {
  const ok = pts.filter((p): p is { x: number; y: number } => p.y != null && Number.isFinite(p.y));
  if (ok.length < 3) return null;
  const W = 600, H = 120, P = 4;
  // the range ignores the extreme 2 % (walk-backs, GPS jumps) so the line stays readable
  const ys = ok.map(p => p.y);
  let lo = pct(ys, 0.02), hi = pct(ys, 0.98);
  if (hi - lo < minSpan) { const mid = (lo + hi) / 2; lo = mid - minSpan / 2; hi = mid + minSpan / 2; }
  if (refY != null) { lo = Math.min(lo, refY - minSpan * 0.1); hi = Math.max(hi, refY + minSpan * 0.1); }
  const span = hi - lo || 1;
  const x1 = ok.at(-1)!.x;
  const X = (x: number) => P + (x / x1) * (W - 2 * P);
  const Y = (y: number) => {
    const f = (Math.min(hi, Math.max(lo, y)) - lo) / span;
    return P + (invert ? f : 1 - f) * (H - 2 * P);
  };
  const d = ok.map((p, i) => `${i ? "L" : "M"}${X(p.x).toFixed(1)},${Y(p.y).toFixed(1)}`).join("");
  const top = invert ? lo : hi, bottom = invert ? hi : lo;
  return (
    <figure className="flush">
      <div className="between small"><span className="muted">{label}{refY != null && refLabel ? <span className="warn"> · {refLabel}</span> : null}</span><span className="muted num">{fmt(bottom)} – {fmt(top)}</span></div>
      <svg viewBox={`0 0 ${W} ${H}`} className="chart" role="img" aria-label={`${label}, ${fmt(bottom)} to ${fmt(top)}`}>
        {cut != null && cut < x1 && <rect x={X(cut)} y={0} width={X(x1) - X(cut)} height={H} fill="var(--line)" opacity={0.6} />}
        {refY != null && <line x1={0} x2={W} y1={Y(refY)} y2={Y(refY)} stroke="var(--warn)" strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />}
        <path d={d} fill="none" stroke={colour} strokeWidth={1.75} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
      </svg>
    </figure>
  );
}

/** The run's route from its GPS points, drawn on its own (no map tiles, nothing fetched). North is up; the start is the dot, the finish the ring. */
export function Route({ pts }: { pts: [number, number][] }) {
  if (pts.length < 3) return null;
  const lat0 = pts.reduce((a, p) => a + p[0], 0) / pts.length;
  const kx = Math.cos((lat0 * Math.PI) / 180);
  const xy = pts.map(p => [p[1] * kx, -p[0]] as const);
  const xs = xy.map(p => p[0]), ys = xy.map(p => p[1]);
  const x0 = Math.min(...xs), y0 = Math.min(...ys);
  const w = Math.max(...xs) - x0 || 1e-5, h = Math.max(...ys) - y0 || 1e-5;
  const W = 320, P = 14, scale = (W - 2 * P) / Math.max(w, h * 0.75);   // at most 4:3 tall, so a long thin route doesn't push the page down
  const H = Math.min(Math.round(h * scale + 2 * P), Math.round(W * 0.75 + 2 * P));
  const X = (x: number) => P + (x - x0) * scale + (W - 2 * P - w * scale) / 2;
  const Y = (y: number) => P + (y - y0) * scale + (H - 2 * P - h * scale) / 2;
  const d = xy.map((p, i) => `${i ? "L" : "M"}${X(p[0]).toFixed(1)},${Y(p[1]).toFixed(1)}`).join("");
  const a = xy[0], z = xy[xy.length - 1];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="chart" role="img" aria-label="The route of the run, north up">
      <path d={d} fill="none" stroke="var(--text)" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      <circle cx={X(a[0])} cy={Y(a[1])} r={5} fill="var(--ok)" />
      <circle cx={X(z[0])} cy={Y(z[1])} r={5} fill="var(--bg)" stroke="var(--text)" strokeWidth={2} />
    </svg>);
}

/** The readiness speedometer: 0–100 on a half dial, rest / easier / go bands. */
export function Gauge({ score, tone, dim = false, small = false }: { score: number; tone: "ok" | "warn" | "bad"; dim?: boolean; small?: boolean }) {
  const R = 44, C = 50;
  const at = (v: number) => {
    const a = Math.PI * (1 - v / 100);
    return [C + R * Math.cos(a), C - R * Math.sin(a)] as const;
  };
  const arc = (a: number, b: number) => { const [x0, y0] = at(a), [x1, y1] = at(b); return `M${x0},${y0} A${R},${R} 0 0 1 ${x1},${y1}`; };
  const [nx, ny] = at(score);
  return (
    <svg viewBox="0 0 100 58" width={small ? 64 : 120} role="img" aria-label={`Readiness ${score} of 100`}>
      <path d={arc(0, 39.5)} stroke="var(--line)" strokeWidth={8} fill="none" />
      <path d={arc(40.5, 69.5)} stroke="var(--line)" strokeWidth={8} fill="none" />
      <path d={arc(70.5, 100)} stroke="var(--line)" strokeWidth={8} fill="none" />
      <path d={arc(0, Math.max(0.5, score))} stroke={`var(--${tone})`} strokeWidth={8} fill="none" opacity={dim ? 0.5 : 1} />
      <line x1={C} y1={C} x2={nx} y2={ny} stroke="var(--text)" strokeWidth={2} strokeLinecap="round" />
      <circle cx={C} cy={C} r={3} fill="var(--text)" />
      <text x={C} y={C - 12} textAnchor="middle" fontSize={16} fontWeight={500} fill="var(--text)" className="num">{score}</text>
    </svg>
  );
}

export interface Bar { start: string; planned: number; ran: number | null; long: number; current: boolean; down: boolean; race: boolean }

/** The plan as bars: the outline is what's planned, the fill what was run; the tick is the long run. */
export function WeekBars({ weeks }: { weeks: Bar[] }) {
  const W = 600, H = 150, P = 2, gap = 4;
  const peak = Math.max(1, ...weeks.map(w => Math.max(w.planned, w.ran ?? 0)));
  const bw = (W - 2 * P - gap * (weeks.length - 1)) / weeks.length;
  const Y = (km: number) => H - (km / peak) * (H - 14);
  const race = weeks.findIndex(w => w.race);
  return (
    <figure className="flush bars">
      {race >= 0 && <span className="bar-tag small muted" aria-hidden="true" style={{ right: `${(100 * (weeks.length - 1 - race)) / weeks.length}%`, width: `${100 / weeks.length}%` }}>race</span>}
      <svg viewBox={`0 0 ${W} ${H}`} className="chart" role="img" aria-label={`Weekly km, peak ${peak} km`}>
        {weeks.map((w, i) => {
          const x = P + i * (bw + gap);
          return <g key={w.start}>
            <title>{`${dateShort(w.start)}: ${w.ran != null ? `${w.ran} of ` : ""}${w.planned} km, long ${w.long}`}</title>
            <rect x={x} y={Y(w.planned)} width={bw} height={H - Y(w.planned)} rx={2}
              fill={w.current ? "var(--accent)" : "var(--line)"} opacity={w.current ? 0.25 : w.down ? 0.6 : 1} />
            {w.ran != null && w.ran > 0 && <rect x={x + bw * 0.2} y={Y(w.ran)} width={bw * 0.6} height={H - Y(w.ran)} rx={2}
              fill={w.current ? "var(--accent)" : "var(--text)"} />}
            <line x1={x} x2={x + bw} y1={Y(w.long)} y2={Y(w.long)} stroke="var(--muted)" strokeWidth={2} vectorEffect="non-scaling-stroke" />
          </g>;
        })}
      </svg>
      <figcaption className="between small muted">
        <span>{dateShort(weeks[0].start)}</span><span>peak {peak} km</span><span>{dateShort(weeks.at(-1)!.start)}</span>
      </figcaption>
    </figure>
  );
}

/** A small trend line over equal steps (weeks); a missing week breaks the line instead of bridging it. */
export function Spark({ values, label }: { values: (number | null)[]; label: string }) {
  const W = 300, H = 40, P = 3;
  const ok = values.filter((v): v is number => v != null);
  if (ok.length < 2) return <span className="small muted">Not enough weeks yet.</span>;
  const lo = Math.min(...ok), hi = Math.max(...ok), span = hi - lo || 1;
  const X = (i: number) => P + (i / (values.length - 1)) * (W - 2 * P);
  const Y = (v: number) => P + (1 - (v - lo) / span) * (H - 2 * P);
  let d = "", pen = false;
  values.forEach((v, i) => { if (v == null) { pen = false; return; } d += `${pen ? "L" : "M"}${X(i).toFixed(1)},${Y(v).toFixed(1)}`; pen = true; });
  const li = values.map((v, i) => (v != null ? i : -1)).filter(i => i >= 0).at(-1)!;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="chart" role="img" aria-label={label}>
      <path d={d} fill="none" stroke="var(--text-2)" strokeWidth={1.75} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
      {values.map((v, i) => v != null && <circle key={i} cx={X(i)} cy={Y(v)} r={i === li ? 3 : 1.5} fill={i === li ? "var(--text)" : "var(--muted)"} />)}
    </svg>);
}

/** The race course as an elevation profile, its climbs shaded and the gels marked; flat when there is no course. */
export function RaceCourse({ points, raceKm, hills, gels, blocks = [] }: {
  points: { km: number; ele: number }[]; raceKm: number;
  hills: { from: number; to: number; big: boolean }[]; gels: { km: number }[];
  blocks?: { from: number; to: number }[];
}) {
  const W = 600, H = 104, top = 18, base = 100;
  const flat = points.length < 2;
  const len = flat ? raceKm : points[points.length - 1].km;
  const lo = flat ? 0 : Math.min(...points.map(p => p.ele)), hi = flat ? 1 : Math.max(...points.map(p => p.ele));
  const span = Math.max(20, hi - lo);   // a 5 m wobble shouldn't look like the Alps
  const X = (raceKmAt: number) => (raceKmAt / raceKm) * W;
  const Y = (e: number) => base - ((e - lo) / span) * (base - top);
  const line = flat ? `M0 ${base - 8}L${W} ${base - 8}` : "M" + points.map(p => `${((p.km / len) * W).toFixed(1)} ${Y(p.ele).toFixed(1)}`).join("L");
  const ticks = [5, 10, 15, 20].filter(k => k < raceKm);
  return (
    <figure className="flush">
      <svg viewBox={`0 0 ${W} ${H}`} className="chart" role="img"
        aria-label={flat ? "Flat course" : `Course profile, ${Math.round(hi - lo)} m between lowest and highest point; ${hills.length} climb${hills.length === 1 ? "" : "s"}`}>
        {hills.map(b => <rect key={b.from} x={X(b.from)} y={top - 6} width={X(b.to) - X(b.from)} height={base - top + 6}
          fill={b.big ? "var(--warn)" : "var(--muted)"} opacity={b.big ? 0.16 : 0.12} />)}
        <path d={`${line}L${W} ${base}L0 ${base}Z`} fill="var(--text)" opacity={0.07} />
        <path d={line} fill="none" stroke="var(--text-2)" strokeWidth={1.5} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
        <line x1={0} x2={W} y1={base} y2={base} stroke="var(--line)" vectorEffect="non-scaling-stroke" />
        {ticks.map(k => <line key={k} x1={X(k)} x2={X(k)} y1={base} y2={base + 6} stroke="var(--muted)" vectorEffect="non-scaling-stroke" />)}
        {blocks.slice(1).map(b => <line key={b.from} x1={X(b.from)} x2={X(b.from)} y1={top - 10} y2={base} stroke="var(--muted)" strokeDasharray="1 3" vectorEffect="non-scaling-stroke" />)}
        {gels.map(g => <g key={g.km}><circle cx={X(g.km)} cy={top - 10} r={4} fill="var(--text)" />
          <line x1={X(g.km)} x2={X(g.km)} y1={top - 6} y2={base} stroke="var(--text)" strokeDasharray="2 3" opacity={0.35} vectorEffect="non-scaling-stroke" /></g>)}
      </svg>
      {/* the blocks, numbered as in the list below, under the profile */}
      {blocks.length > 0 && <div className="block-band" aria-hidden="true">
        {blocks.map((b, i) => <span key={b.from} style={{ left: `${(100 * b.from) / raceKm}%`, width: `${(100 * (b.to - b.from)) / raceKm}%` }}><b>{i + 1}</b></span>)}
      </div>}
      {/* km labels in HTML, so they stay readable at any width */}
      <div className="km-ticks small muted num" aria-hidden="true">
        {ticks.map(k => <span key={k} style={{ left: `${(100 * k) / raceKm}%` }}>{k}</span>)}
      </div>
      <figcaption className="small muted">km · <span aria-hidden="true">●</span> gel{hills.length ? " · shaded: climbs" : ""}</figcaption>
    </figure>
  );
}

/** The plan as phase-coloured bars, one per week: the tint is planned, the solid fill what was run. Each bar opens its week. */
export function PhaseBars({ weeks, selected, href }: {
  weeks: { n: number; phase: "Base" | "Build" | "Peak" | "Taper"; planned: number; ran: number | null; current: boolean; race: boolean }[];
  selected: number; href: (n: number) => string;
}) {
  const W = 600, H = 140, gap = 4;
  const peak = Math.max(1, ...weeks.map(w => Math.max(w.planned, w.ran ?? 0)));
  const bw = (W - gap * (weeks.length - 1)) / weeks.length;
  const Y = (km: number) => H - (km / peak) * (H - 8);
  const ph = (p: string) => `var(--ph-${p.toLowerCase()})`;
  return (
    <svg viewBox={`0 0 ${W} ${H + 10}`} className="chart phase-bars" role="group" aria-label="Weeks of the plan">
      {weeks.map((w, i) => {
        const x = i * (bw + gap), sel = w.n === selected;
        return <a key={w.n} href={href(w.n)} aria-label={`Week ${w.n}, ${w.phase}: ${w.ran != null ? `${w.ran} of ` : ""}${w.planned} km${w.current ? ", this week" : ""}`}
          aria-current={sel ? "true" : undefined}>
          <rect x={x} y={0} width={bw} height={H + 10} fill="transparent" />
          <rect x={x} y={Y(w.planned)} width={bw} height={H - Y(w.planned)} rx={3} fill={ph(w.phase)} opacity={0.22} />
          {w.ran != null && w.ran > 0 && <rect x={x + bw * 0.18} y={Y(w.ran)} width={bw * 0.64} height={H - Y(w.ran)} rx={2} fill={ph(w.phase)} />}
          {sel && <rect x={x - 1} y={Y(Math.max(w.planned, w.ran ?? 0)) - 2} width={bw + 2} height={H - Y(Math.max(w.planned, w.ran ?? 0)) + 3} rx={4}
            fill="none" stroke="var(--accent)" strokeWidth={2} vectorEffect="non-scaling-stroke" />}
          {w.current && <rect x={x + bw / 2 - 3} y={H + 4} width={6} height={6} rx={1} fill="var(--accent)" />}
        </a>;
      })}
    </svg>
  );
}
