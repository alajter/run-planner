import { progressView } from "@/lib/views";
import { fmtTime } from "@/lib/engine/zones";
import { dateShort, ProgressStats, RunsNav } from "../ui";
import { SyncButton } from "../client";

export const dynamic = "force-dynamic";

/** A small line chart: points over dates, an optional second line, an optional reference value. */
function Line({ data, goal: refV, goalLabel, lower = false, endValue = true, fmt = (v: number) => String(Math.round(v)) }:
  { data: { x: string; y: number | null; y2?: number | null }[]; goal?: number | null; goalLabel?: string; lower?: boolean; endValue?: boolean; fmt?: (v: number) => string }) {
  const pts = data.filter(d => d.y != null);
  if (pts.length < 2) return <span className="muted small">Not enough runs yet.</span>;
  const W = 600, H = 140, P = 4;
  const ys = [...pts.map(d => d.y!), ...data.map(d => d.y2).filter((v): v is number => v != null), ...(refV ? [refV] : [])];
  const lo = Math.min(...ys), hi = Math.max(...ys), span = hi - lo || 1;
  const t0 = Date.parse(pts[0].x), t1 = Date.parse(pts.at(-1)!.x), ts = t1 - t0 || 1;
  const X = (x: string) => P + ((Date.parse(x) - t0) / ts) * (W - 2 * P);
  const Y = (y: number) => P + (1 - (y - lo) / span) * (H - 2 * P);
  // a gap of more than 3 weeks between runs breaks the line instead of bridging it
  const path = (k: "y" | "y2") => data.filter(d => d[k] != null).map((d, i, a) =>
    `${i && Date.parse(d.x) - Date.parse(a[i - 1].x) <= 21 * 86_400_000 ? "L" : "M"}${X(d.x).toFixed(1)},${Y(d[k]!).toFixed(1)}`).join("");
  const last = pts.at(-1)!;
  // the values at the ends, from the smoothed line when there is one: the chart reads without the axis
  const yEnd = (d: (typeof data)[number] | undefined) => d ? (d.y2 ?? d.y) : null;
  const first = yEnd(data.find(d => (d.y2 ?? d.y) != null)), end = yEnd([...data].reverse().find(d => (d.y2 ?? d.y) != null));
  return (
    <figure className="flush">
      <svg viewBox={`0 0 ${W} ${H}`} className="chart" role="img" aria-label={`From ${fmt(pts[0].y!)} to ${fmt(last.y!)}`}>
        {refV != null && <line x1={0} x2={W} y1={Y(refV)} y2={Y(refV)} stroke="var(--muted)" strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />}
        {pts.map(d => <circle key={d.x + d.y} cx={X(d.x)} cy={Y(d.y!)} r={2.5} fill="var(--muted)" opacity={data.some(z => z.y2 != null) ? 0.5 : 1} />)}
        {data.some(d => d.y2 != null) && <path d={path("y2")} fill="none" stroke="var(--text)" strokeWidth={2} vectorEffect="non-scaling-stroke" />}
      </svg>
      <figcaption className="between small muted">
        <span><b className="num">{first != null ? fmt(first) : ""}</b> · {dateShort(pts[0].x)}{pts[0].x.slice(0, 4) !== last.x.slice(0, 4) ? ` ${pts[0].x.slice(0, 4)}` : ""}</span>
        <span>{refV != null && goalLabel ? goalLabel : lower ? "lower is better" : ""}</span>
        <span>{dateShort(last.x)}{endValue && end != null ? <> · <b className="num">{fmt(end)}</b></> : null}</span></figcaption>
    </figure>
  );
}

export default async function Progress() {
  const v = await progressView();
  // one number per metric: the same "last 4 weeks" figure as Today and the stats above
  const m = (k: string) => v.metrics.find(x => x.key === k) ?? null;
  const bpkM = m("bpk"), vo2M = m("vo2");
  const vo2runs = v.points.filter(p => p.vo2);
  const vo2trend = v.points.map(p => {
    if (!p.vo2) return null;
    const upto = vo2runs.filter(q => q.date <= p.date).slice(-10);
    return upto.reduce((a, q) => a + q.vo2!, 0) / upto.length;
  });
  const snap = v.snaps.at(-1);
  const drop = bpkM?.now != null && bpkM.before != null ? Math.round(bpkM.now - bpkM.before) : null;
  const acwr = snap?.calc.acuteChronicWorkloadRatio ?? null;
  return (
    <main>
      <RunsNav on="trends" />
      {v.points.length < 2 && <div className="empty"><span className="muted">Trends need a few runs of 4 km or more. Sync to bring them in from Runalyze.</span><SyncButton /></div>}

      <section className="card raised stack">
        {drop != null && <span className="day-title">{drop < 0 ? "Fitter" : drop > 0 ? "Not fitter yet" : "Holding"}</span>}
        {drop != null && <span className="small">{drop < 0 ? `${-drop} fewer beats per km` : drop > 0 ? `${drop} more beats per km` : "The same beats per km"} than the 4 weeks before.</span>}
        <ProgressStats metrics={v.metrics} />
      </section>

      <section className="card stack">
        <div className="between"><h2 className="flush">Beats per km</h2><span className="small muted">last 4 weeks <b className="num">{bpkM?.now != null ? Math.round(bpkM.now) : "—"}</b></span></div>
        <Line data={v.points.map((p, i) => ({ x: p.date, y: p.bpk, y2: v.smooth[i].bpk }))} lower endValue={false} />
        <span className="small muted">Heartbeats per km on runs of 4 km or more (the easy part, when a run ended with strides); the line is the 4-week median. Fewer beats for the same km: fitter.</span>
      </section>

      <section className="card stack">
        <div className="between"><h2 className="flush">VO₂max</h2><span className="small muted">last 4 weeks <b className="num">{vo2M?.now != null ? vo2M.now.toFixed(1) : "—"}</b></span></div>
        <Line data={v.points.map((p, i) => ({ x: p.date, y: p.vo2, y2: vo2trend[i] }))} fmt={x => x.toFixed(1)} endValue={false} />
        <span className="small muted">Each run&apos;s VO₂max from Runalyze; the line is the mean of the last 10 runs.{snap ? ` Runalyze's effective VO₂max, which sets your paces: ${snap.calc.effectiveVO2max.toFixed(1)}.` : ""}</span>
      </section>

      {snap && <section className="card stack">
        <h2 className="flush">Load, from Runalyze</h2>
        <dl className="stat-grid">
          <div><dt>fitness</dt><dd className="num">{snap.calc.fitness}</dd></div>
          <div><dt>fatigue</dt><dd className="num">{snap.calc.fatigue}</dd></div>
          <div><dt>form</dt><dd className="num">{snap.calc.fitness - snap.calc.fatigue}</dd></div>
        </dl>
        {acwr != null && <div className="stack tight">
          <div className="between small"><span className="muted">Load ratio</span><b className={`num${acwr > 1.3 || acwr < 0.8 ? " warn" : ""}`}>{acwr.toFixed(2)}</b></div>
          <div className="ratio-bar" aria-hidden="true"><span className="safe" style={{ left: `${(0.8 / 2) * 100}%`, width: `${(0.5 / 2) * 100}%` }} />
            <i style={{ left: `${Math.min(100, (acwr / 2) * 100)}%` }} /></div>
          <span className="small muted">Shaded: 0.8–1.3, the range where load builds without piling up.</span>
        </div>}
      </section>}

      {v.snaps.length > 1 && <section className="card stack">
        <div className="between"><h2 className="flush">Half prediction</h2><span className="small muted">goal {v.race.target}</span></div>
        <Line data={v.snaps.map(s => ({ x: s.date, y: s.pred, y2: s.pred }))} goal={v.target} goalLabel={`dashed: goal ${v.race.target}`} lower fmt={fmtTime} />
      </section>}
    </main>
  );
}
