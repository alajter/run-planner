import Link from "next/link";
import { raceView, settings } from "@/lib/views";
import { fmtPace, fmtTime } from "@/lib/engine/zones";
import { RACE_RULES, type BlockKind } from "@/lib/engine/race";
import { dateShort } from "../ui";
import { RaceCourse } from "../charts";
import { CourseForm, RaceDayForm } from "../client";

export const dynamic = "force-dynamic";

const NAME: Record<BlockKind, string> = { start: "Start", settle: "Settle in", hill: "The hill", hold: "Hold", finish: "Finish" };
const RACE_BAND = RACE_RULES.band;
const km = (x: number) => (Number.isInteger(x) ? String(x) : x.toFixed(1));

export default async function Race({ searchParams }: { searchParams: Promise<{ by?: string }> }) {
  const { by } = await searchParams;
  const v = await raceView(by === "predicted" ? "predicted" : "goal");
  const { raceSaved } = await settings();
  const p = v.plan;
  return (
    <main>
      <div className="top"><h1>Race · {v.race.label}</h1><Link href="/settings">Settings</Link></div>
      {!raceSaved && <section className="card stack"><span>This is the example race. <Link href="/settings">Set your race in Settings</Link>.</span></section>}

      {/* the plan at a glance: the time it adds up to, and which time */}
      <section className="card stack">
        <span className="small muted">{dateShort(v.race.date)} · {v.race.km} km · {v.days > 0 ? `in ${v.days} days` : v.days === 0 ? "today" : "done"}</span>
        <div className="row"><span className="big fig num">{fmtTime(p.target)}</span>
          <span className="muted">{v.by === "goal" ? "your goal" : "Runalyze's prediction"} · <span className="num">{fmtPace(p.target / v.race.km)}</span>/km on average</span></div>
        {v.predicted && v.goal && <div className="seg" role="group" aria-label="Plan for">
          <Link href="/race" className={`segl${v.by === "goal" ? " on" : ""}`} aria-current={v.by === "goal" ? "page" : undefined}>Goal {fmtTime(v.goal)}</Link>
          <Link href="/race?by=predicted" className={`segl${v.by === "predicted" ? " on" : ""}`} aria-current={v.by === "predicted" ? "page" : undefined}>Predicted {fmtTime(v.predicted)}</Link>
        </div>}
        <span className="small muted">Pace leads, heart rate guards: hold each block&apos;s pace, and if your heart rate passes its ceiling, ease off to the
          ceiling. On a climb the pace is allowed to drop; the effort is what stays even.</span>
      </section>

      <section className="card stack">
        <div className="between"><h2>Course</h2>
          <span className="small muted num">{p.hasCourse ? `+${p.gain} m` : "flat"}</span></div>
        <RaceCourse points={v.course?.points ?? []} raceKm={v.race.km} gels={p.gels}
          hills={p.blocks.flatMap<{ from: number; to: number; big: boolean }>(b => b.kind === "hill" ? [{ from: b.from, to: b.to, big: true }] : b.hills.filter(x => x.dir === "up").map(x => ({ from: x.from, to: x.to, big: false })))} />
        <span className="small muted">{v.course
          ? <>Heights from {v.course.title}, {dateShort(v.course.date)}, stretched to {v.race.km} km.</>
          : <>No course yet: the plan assumes it is flat. Pick a run on this course below to add its hills.</>}</span>
      </section>

      {/* one distance step per block on the watch, with its alerts */}
      <section className="card stack">
        <h2>For the watch</h2>
        <table className="splits watch num">
          <thead><tr><th>Step</th><th>km</th><th>Pace alert</th><th>HR under</th></tr></thead>
          <tbody>{p.blocks.map(b => <tr key={b.from}>
            <td>{NAME[b.kind]}</td><td>{km(b.from)}–{km(b.to)}</td>
            <td>{b.alarm.fast != null && b.alarm.slow != null ? `${fmtPace(b.alarm.fast)}–${fmtPace(b.alarm.slow)}`
              : b.alarm.slow != null ? `under ${fmtPace(b.alarm.slow)}` : "off"}</td>
            <td>{b.alarm.hr ?? "off"}</td></tr>)}</tbody>
        </table>
        <span className="small muted">Pace alerts: {RACE_BAND} s/km either side of the block&apos;s pace. On the hill only heart rate counts; at the finish
          only slowing down does. Set pace alerts on lap or average pace if your watch offers it: instant pace jumps around.</span>
      </section>

      <section className="card stack">
        <h2>Blocks</h2>
        <ul className="list">
          {p.blocks.map(b => <li key={b.from} className="block">
            <div className="between"><span>km {km(b.from)}–{km(b.to)} · <b>{NAME[b.kind]}</b>{b.kind === "hill" && <> <span className="tag">{b.rise} m up</span></>}</span>
              <span className="small muted num">{fmtTime(Math.round(b.pace * (b.to - b.from)))}</span></div>
            <div className="row"><span className="pace num">{fmtPace(b.pace)}<span className="small muted">/km</span></span>
              <span className="small muted">{b.hrCap ? <>heart rate under <span className="num">{b.hrCap}</span></> : "no ceiling"}</span></div>
            <span className="small">{b.note}</span>
            {b.hills.length > 0 && <ul className="hills small muted">{b.hills.map(x => <li key={x.from}>
              km {km(x.from)}–{km(x.to)} · {x.rise} m {x.dir} · <span className="num">{fmtPace(x.pace)}</span>/km{x.dir === "up" ? ", by effort" : ""}</li>)}</ul>}
          </li>)}
        </ul>
        <span className="small muted">Ceilings from your threshold heart rate ({v.lthr} in Settings): start 90 %, settle in and hold 95 %, the hill 100 %.</span>
      </section>

      <section className="card stack">
        <h2>Splits and gels</h2>
        <table className="splits num">
          <thead><tr><th>km</th><th>time</th></tr></thead>
          <tbody>{p.splits.map(s => <tr key={s.km}><td>{km(s.km)}</td><td>{fmtTime(s.sec)}</td></tr>)}</tbody>
        </table>
        <ul className="list">
          {p.gels.map(g => <li key={g.km} className="between small"><span>Gel at km <span className="num">{km(g.km)}</span>
            {g.moved && <span className="muted"> · before the climb</span>}</span><span className="num muted">{fmtTime(g.sec)}</span></li>)}
        </ul>
      </section>

      <section className="card stack">
        <h2>Set up</h2>
        <CourseForm runs={v.candidates} current={v.course?.runId ?? null} />
        <RaceDayForm gelEvery={v.raceDay.gelEvery} />
      </section>
    </main>
  );
}
