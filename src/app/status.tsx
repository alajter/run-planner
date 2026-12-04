// The block at a glance, first on Today: where you are on the way to the race, in one word and four small pictures.
// The course is the plan drawn as an elevation profile (height: each week's planned km), filled with what was run.
import Link from "next/link";
import type { Status } from "@/lib/engine/status";
import { fmtTime } from "@/lib/engine/zones";
import { dow } from "@/lib/dates";
import { KIND } from "./ui";

type Phase = "Base" | "Build" | "Peak" | "Taper";
interface WeekPt { n: number; phase: Phase; km: number; ran: number | null }
export interface StatusProps {
  status: Status; pctAsked: number | null; seq: boolean[]; weeks: WeekPt[]; nextPhase: { phase: Phase; n: number } | null;
  week: { n: number; weeks: number; phase: Phase | null; phaseWeek: number | null; phaseWeeks: number | null; down: boolean };
  daysIn: number; days: number; raceDays: number; ranKm: number; askedKm: number;
  bpk: { series: (number | null)[]; before: number | null; now: number | null } | null;
  race: { label: string; predicted: number | null; target: number | null };
  next: { kind: string; km: number; date: string } | null;
}

const r1 = (n: number) => Math.round(n * 10) / 10;
const PH = { Base: "base", Build: "build", Peak: "peak", Taper: "taper" } as const;

// ---- the course ----
const VW = 320, YB = 66, H = 46, X0 = 2, XF = 294;
function curve(kms: number[], max: number, xs: (i: number) => number): [number, number][] {
  const y = (km: number) => YB - (km / max) * H;
  const pts: [number, number][] = [[X0, y(kms[0] * 0.5)], ...kms.map((k, i) => [xs(i), y(k)] as [number, number]), [XF, y(kms[kms.length - 1] * 0.4)]];
  const out: [number, number][] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    for (let t = 0; t < 1; t += 1 / 12) {
      const t2 = t * t, t3 = t2 * t;
      const f = (a: number, b: number, c: number, d: number) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push([f(p0[0], p1[0], p2[0], p3[0]), Math.min(YB - 1, f(p0[1], p1[1], p2[1], p3[1]))]);
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}
const path = (ps: [number, number][]) => "M" + ps.map(p => `${r1(p[0])} ${r1(p[1])}`).join("L");
const area = (ps: [number, number][]) => `${path(ps)}L${XF} ${YB}L${X0} ${YB}Z`;
const yAt = (ps: [number, number][], x: number) => {
  for (let i = 1; i < ps.length; i++) if (ps[i][0] >= x) { const [a, b] = [ps[i - 1], ps[i]]; return a[1] + (b[1] - a[1]) * ((x - a[0]) / (b[0] - a[0] || 1)); }
  return ps[ps.length - 1][1];
};

function Course({ weeks, daysIn, days, shortfall, alt }: { weeks: WeekPt[]; daysIn: number; days: number; shortfall: boolean; alt: string }) {
  const xd = (d: number) => X0 + (Math.max(0, Math.min(days, d)) / days) * (XF - X0);
  const max = Math.max(1, ...weeks.map(w => Math.max(w.km, w.ran ?? 0)));
  const xs = (i: number) => xd(i * 7 + 3.5);
  const plan = curve(weeks.map(w => w.km), max, xs);
  // the current week still running counts at its planned height: a half-done week isn't a dip
  const cur = Math.floor(daysIn / 7);
  const act = curve(weeks.map((w, i) => (i < cur && w.ran != null ? w.ran : w.km)), max, xs);
  const xt = xd(daysIn), yt = yAt(act, xt);
  const spans: { p: Phase; a: number; b: number }[] = [];
  weeks.forEach((w, i) => { const a = xd(i * 7), b = xd((i + 1) * 7); const l = spans[spans.length - 1]; if (l && l.p === w.phase) l.b = b; else spans.push({ p: w.phase, a, b }); });
  const rects = (from: number, to: number) => spans.map(sp => { const a = Math.max(sp.a, from), b = Math.min(sp.b, to);
    return b > a ? <rect key={sp.p + from} x={r1(a)} y={0} width={r1(b - a)} height={YB} fill={`var(--ph-${PH[sp.p]})`} /> : null; });
  const late = daysIn > days * 0.8;
  const lx = late ? xt - 10 : xt, anchor = late ? "end" : "middle";
  const ly = Math.min(yt - 12, ...plan.concat(act).filter(p => p[0] >= lx - 40 && p[0] <= lx + 40).map(p => p[1] - 6));
  return (
    <svg className="course-svg" viewBox={`0 0 ${VW} 92`} role="img" aria-label={alt}>
      <defs>
        <clipPath id="c-plan"><path d={area(plan)} /></clipPath>
        <clipPath id="c-ran"><path d={area(act)} /></clipPath>
        <pattern id="c-chk" width={4} height={4} patternUnits="userSpaceOnUse"><rect width={4} height={4} fill="var(--surface)" />
          <rect width={2} height={2} fill="var(--text)" /><rect x={2} y={2} width={2} height={2} fill="var(--text)" /></pattern>
      </defs>
      <g clipPath="url(#c-plan)" opacity={0.16}>{rects(xt, XF)}</g>
      <g className="ran"><g clipPath="url(#c-ran)" className="ran-fill">{rects(X0, xt)}</g>
        <path className="ran-line" d={`${path(act.filter(p => p[0] <= xt))}L${r1(xt)} ${r1(yt)}`} /></g>
      <path className="plan-line" d={path(plan.filter(p => p[0] >= xt - 2))} />
      {shortfall && <path className="plan-line" d={path(plan.filter(p => p[0] <= xt))} />}
      <line className="c-base" x1={X0} x2={XF + 22} y1={YB} y2={YB} />
      {spans.slice(1).map(sp => <line key={sp.p} className="c-sep" x1={r1(sp.a)} x2={r1(sp.a)} y1={YB} y2={YB + 18} />)}
      {spans.map(sp => <text key={sp.p} className="c-lbl" x={r1(sp.a + (sp.a > X0 ? 4 : 0))} y={YB + 15} fill={`var(--ph-${PH[sp.p]}-ink)`}>{sp.p}</text>)}
      <g className="c-finish"><line x1={XF} x2={XF} y1={20} y2={YB} /><rect x={XF} y={20} width={20} height={10} rx={1} fill="url(#c-chk)" />
        <text x={XF + 10} y={13} textAnchor="middle">Race</text></g>
      <g className="you">
        <line className="today" x1={r1(xt)} x2={r1(xt)} y1={r1(yt)} y2={YB} />
        <circle cx={r1(xt)} cy={r1(yt)} r={4.5} className="pin" />
        <text x={r1(lx)} y={r1(ly)} textAnchor={anchor} className="you-l">You · day {daysIn}</text>
      </g>
    </svg>);
}

// ---- the four instruments ----
function Ring({ pct }: { pct: number }) {
  const R = 17, C = 2 * Math.PI * R, f = Math.min(1, pct / 100);
  return (
    <svg className="ring" viewBox="0 0 44 44" aria-hidden="true">
      <circle cx={22} cy={22} r={R} className="track" />
      <circle cx={22} cy={22} r={R} className={`val${pct < 90 ? " short" : ""}`} strokeDasharray={`${r1(C * f)} ${r1(C)}`} transform="rotate(-90 22 22)" />
      {pct > 100 && <circle cx={22} cy={22} r={R} className="over" strokeDasharray={`${r1((C * Math.min(100, pct - 100)) / 100)} ${r1(C)}`} transform="rotate(-90 22 22)" />}
    </svg>);
}
function Trend({ values }: { values: (number | null)[] }) {
  const xs = values.map((v, i) => [i, v] as const).filter((p): p is readonly [number, number] => p[1] != null);
  if (xs.length < 2) return null;
  const W = 132, Hh = 34, min = Math.min(...xs.map(p => p[1])), max = Math.max(...xs.map(p => p[1]));
  // beats per km: lower is better, so a falling count draws as a rising line
  const pt = (i: number, v: number) => [4 + (i / (values.length - 1)) * (W - 8), 4 + ((v - min) / (max - min || 1)) * (Hh - 8)] as const;
  const d = "M" + xs.map(([i, v]) => pt(i, v).map(r1).join(" ")).join("L");
  const a = pt(...xs[0]), b = pt(...xs[xs.length - 1]);
  return (
    <svg className="trend" viewBox={`0 0 ${W} ${Hh}`} aria-hidden="true">
      <path d={d} className="t-line" /><circle cx={r1(a[0])} cy={r1(a[1])} r={2.5} className="t-a" /><circle cx={r1(b[0])} cy={r1(b[1])} r={3.5} className="t-b" />
    </svg>);
}
function Scale({ pred, goal }: { pred: number; goal: number }) {
  const lo = goal - 240, hi = goal + 240, W = 132, x = (s: number) => 4 + ((hi - s) / (hi - lo)) * (W - 8);
  const xp = Math.max(4, Math.min(W - 4, x(pred))), xg = x(goal);
  return (
    <svg className="scale" viewBox={`0 0 ${W} 26`} aria-hidden="true">
      <rect x={4} y={13} width={W - 8} height={4} rx={2} className="s-track" />
      <rect x={r1(xg)} y={13} width={r1(W - 4 - xg)} height={4} rx={2} className="s-zone" />
      <line x1={r1(xg)} x2={r1(xg)} y1={8} y2={22} className="s-goal" />
      <circle cx={r1(xp)} cy={15} r={4.5} className={`s-pred${pred <= goal ? "" : " short"}`} />
    </svg>);
}
const Chev = () => <svg className="ic cell-chev" viewBox="0 0 16 16" aria-hidden="true"><path d="M6 3.5 10.5 8 6 12.5" /></svg>;
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;

export function StatusCard(p: StatusProps) {
  const phase = p.week.phase;
  const kicker = p.week.n > 0
    ? `Week ${p.week.n} of ${p.week.weeks}${phase ? ` · ${phase} ${p.week.phaseWeek}${p.week.phaseWeeks ? ` of ${p.week.phaseWeeks}` : ""}` : ""}${p.week.down ? " · down week" : ""}`
    : "Before the block";
  const missed = p.seq.filter(x => !x).length, done = p.seq.length - missed;
  const gap = p.race.predicted != null && p.race.target != null ? p.race.target - p.race.predicted : null;
  const alt = `Course: day ${p.daysIn} of ${p.days}${phase ? `, ${phase} phase` : ""}.${p.nextPhase ? ` ${p.nextPhase.phase} starts in week ${p.nextPhase.n}.` : ""} Race in ${p.raceDays} days.`;
  return (
    <section className={`card raised status${p.raceDays <= 7 ? " race-week" : ""}`} data-status={p.status.key} aria-label="Training status">
      <header className="st-head">
        <div>
          <p className="kicker">{kicker}</p>
          <p className="st-word"><span className="st-dot" aria-hidden="true" />{p.status.word}</p>
        </div>
        <Link className="countdown tap" href="/race"><b className="num">{p.raceDays}</b><span>{p.raceDays === 1 ? "day" : "days"} to<br />the race</span></Link>
      </header>
      {p.status.advice && <p className="st-advice">{p.status.advice}</p>}
      {p.weeks.length > 0 && <Link className="course tap" href="/plan"><Course weeks={p.weeks} daysIn={p.daysIn} days={p.days} shortfall={p.status.key === "behind"} alt={alt} /></Link>}
      <div className="inst">
        <Link className="cell tap" href="/plan"><Chev /><span className="lbl">Runs</span>
          <span className="fig num">{done}<small> of {p.seq.length}</small></span>
          <span className={`dots${p.seq.length > 20 ? " fine" : ""}`} aria-hidden="true">{p.seq.map((ok, i) => <i key={i} className={ok ? undefined : "m"} />)}</span>
          <span className="sub">{missed ? `${missed} missed` : "none missed"}</span></Link>
        <Link className="cell tap" href="/plan"><Chev /><span className="lbl">Km asked</span>
          {p.pctAsked != null ? <span className="ringrow"><Ring pct={p.pctAsked} /><span><span className="fig num">{p.pctAsked}<small> %</small></span>
            <span className="sub num"><span className="nw">{r1(p.ranKm)}</span> of <span className="nw">{p.askedKm} km</span></span></span></span>
            : <span className="sub">Nothing asked yet</span>}</Link>
        <Link className="cell tap" href="/progress"><Chev /><span className="lbl">Beats per km</span>
          {p.bpk && <Trend values={p.bpk.series} />}
          {p.bpk?.now != null ? <span className="pair-v num nowrap">{p.bpk.before != null && <><span className="muted">{Math.round(p.bpk.before)}</span><span className="muted">→</span></>}
            <b>{Math.round(p.bpk.now)}</b></span> : <span className="sub">Not enough runs yet</span>}
          <span className="sub nw">lower is fitter</span></Link>
        <Link className="cell tap" href="/race"><Chev /><span className="lbl">Half · predicted</span>
          {p.race.predicted != null && p.race.target != null && <Scale pred={p.race.predicted} goal={p.race.target} />}
          {p.race.predicted != null ? <span className="pair-v num stack"><b>{fmtTime(p.race.predicted)}</b>
            {gap != null && <span className={gap >= 0 ? "muted" : "warn"}>{gap >= 0 ? `${mmss(gap)} under goal` : `${mmss(-gap)} over`}</span>}</span>
            : <span className="sub">No prediction yet</span>}
          {p.race.target != null && <span className="sub num">goal {fmtTime(p.race.target)}</span>}</Link>
      </div>
      {p.next && <Link className="next tap" href="/plan"><span className={`kind-chip k-${p.next.kind}`} aria-hidden="true" />
        <span className="next-t"><span className="lbl">Next</span>
          <b><span className="nw">{KIND[p.next.kind]} {p.next.km} km</span> · <span className="nw">{dow(p.next.date)}</span></b>
          {p.nextPhase && <span className="sub">{p.nextPhase.phase} starts in week {p.nextPhase.n}</span>}</span>
        <svg className="ic chev" viewBox="0 0 16 16" aria-hidden="true"><path d="M6 3.5 10.5 8 6 12.5" /></svg></Link>}
    </section>);
}

