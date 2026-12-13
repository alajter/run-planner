import Link from "next/link";
import { planView, settings } from "@/lib/views";
import { RULES } from "@/lib/engine/plan";
import { dateShort, DayLine, Limits, target } from "../ui";
import { PhaseBars } from "../charts";

export const dynamic = "force-dynamic";

const r1 = (x: number) => Math.round(x * 10) / 10;
const PHASES = ["Base", "Build", "Peak", "Taper"] as const;

/** What's coming: the weeks as phase-coloured bars to pick from, the picked week in full, and why it's that size. */
export default async function Plan({ searchParams }: { searchParams: Promise<{ w?: string }> }) {
  const { w: ws } = await searchParams;
  const v = await planView();
  const { raceSaved } = await settings();
  const focus = v.weeks.find(w => w.focus) ?? v.weeks[0];
  const sel = v.weeks.find(w => w.n === Number(ws)) ?? focus;
  const ran = (w: typeof sel) => (w.past || w.current ? r1(w.ranKm - w.stridesKm) : null);
  // a week run well over its plan is worth a look, a down week above all (my choice: 15 %)
  const over = (w: typeof sel) => { const r = ran(w); return w.past && r != null && w.km > 0 && r > w.km * 1.15 ? Math.round((100 * r) / w.km) : null; };
  const pct = v.progress.askedKm > 0 ? Math.round((100 * (v.progress.ranKm - v.progress.stridesKm)) / v.progress.askedKm) : null;
  const isRace = (w: typeof sel) => w.sessions.some(x => x.kind === "race");
  const selOver = over(sel);
  return (
    <main>
      {!raceSaved && <section className="card stack"><span>This is the example race. <Link href="/settings">Set your race in Settings</Link>:
        until then the plan isn&apos;t yours, and no day is kept as asked.</span></section>}

      <section className="card raised stack">
        <div className="between"><h2 className="flush">{v.settings.race.label}</h2><span className="small muted">{dateShort(v.settings.race.date)}</span></div>
        <span className="small">Week <b className="num">{v.progress.week}</b> of {v.progress.weeks}
          {pct != null && <> · <span className="num">{r1(v.progress.ranKm - v.progress.stridesKm)} of {v.progress.askedKm} km</span> asked so far ({pct} %)</>}</span>
        <PhaseBars selected={sel.n} href={n => `/plan?w=${n}`}
          weeks={v.weeks.map(w => ({ n: w.n, phase: w.phase, planned: w.km, ran: ran(w), current: w.current, race: isRace(w) }))} />
        <p className="legend-row small muted flush">{PHASES.map(p => <span key={p}><i style={{ background: `var(--ph-${p.toLowerCase()})` }} />{p}</span>)}
          <span>tint planned · solid run · tap a week</span></p>
      </section>

      {/* the picked week, in full */}
      <section className="card stack" id="week">
        <div className="between"><h2 className="flush">Week {sel.n} · {sel.phase} {sel.phaseWeek}{sel.down ? " · down week" : ""}</h2>
          <span className="small muted num">{isRace(sel) ? `race week · ${r1(sel.km - v.settings.race.km)} km before`
            : `${ran(sel) != null ? `${ran(sel)} of ` : ""}${sel.km} km · long ${sel.longKm}`}</span></div>
        {selOver && <span className="small warn">Ran {selOver} % of {sel.down ? "a down week" : "the plan"}: the next weeks are sized from it, but a down week is meant to be lighter.</span>}
        <span className="small muted">Easy and long days: {target("easy", v.easyCeiling, v.paces)}</span>
        <div>{sel.days.map(d => <DayLine key={d.date} d={d} easyCeiling={v.easyCeiling} paces={v.paces} today={v.today} easyOnce />)}</div>
        <details className="limit">
          <summary className="small">Why this week looks like this ›</summary>
          <Limits title={false} limits={sel.limits} binding={sel.binding}
            note={sel.current && v.acwr != null ? `Runalyze's load ratio today: ${v.acwr.toFixed(2)}: today's fatigue over today's fitness; the plan's ratio averages the whole week.` : null} />
        </details>
      </section>

      {/* every week, one line each, grouped by phase */}
      <section className="stack">
        {PHASES.map(p => {
          const ws = v.weeks.filter(w => w.phase === p);
          if (!ws.length) return null;
          return <div key={p} className="stack tight">
            <h2 className="flush phase-h"><i style={{ background: `var(--ph-${p.toLowerCase()})` }} />{p}</h2>
            <ul className="list weeks">{ws.map(w => <li key={w.n}>
              <Link href={`/plan?w=${w.n}#week`} className="between plain" aria-current={w.n === sel.n ? "true" : undefined}>
                <span><b className={w.current ? "now-sq num" : "num"}>{w.n}</b> <span className="small muted">{dateShort(w.start)}{w.down ? " · down" : ""}</span></span>
                <span className="small num">{isRace(w) ? "race week" : <>{ran(w) != null ? <span className={over(w) ? "warn" : undefined}>{ran(w)} of </span> : null}{w.km} km · long {w.longKm}</>}</span>
              </Link></li>)}</ul>
          </div>;
        })}
      </section>

      <details className="card">
        <summary className="small">How the plan is built ›</summary>
        <p className="small muted">The long run grows at most {Math.round((RULES.longStep - 1) * 100)} % a week, to {v.settings.longMaxKm} km; every {RULES.downEvery}th
          week is a down week; weeks stay at or under {v.settings.volumeHoldKm} km until three of four reach it; each week is sized from what you actually ran.
          {v.settings.rules === "conservative" ? " Conservative rules (Settings): weeks grow up to 12 % but the long run shrinks with a capped week, easy runs are trimmed over a load ratio of 1.25, and the taper is three weeks on a long block." : ""}
          {v.progress.stridesKm > 0 ? ` Strides and walk-backs (${v.progress.stridesKm} km so far) don't count toward the km asked.` : ""}</p>
      </details>
    </main>
  );
}
