import Link from "next/link";
import { raceView, settings } from "@/lib/views";
import { fmtPace, fmtTime } from "@/lib/engine/zones";
import { RACE_RULES, type Block, type BlockKind } from "@/lib/engine/race";
import { dateShort } from "../ui";
import { RaceCourse } from "../charts";
import { CourseForm, GpxCourseForm, RaceDayForm } from "../client";
import { Scale } from "../status";

export const dynamic = "force-dynamic";

const NAME: Record<BlockKind, string> = { start: "Start", settle: "Settle in", hill: "The hill", hold: "Hold", finish: "Finish" };
const km = (x: number) => (Number.isInteger(x) ? String(x) : x.toFixed(1));
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;
const alarm = (b: Block) => [
  b.alarm.fast != null && b.alarm.slow != null ? `pace ${fmtPace(b.alarm.fast)}–${fmtPace(b.alarm.slow)}` : b.alarm.slow != null ? `pace under ${fmtPace(b.alarm.slow)}` : "pace off",
  b.alarm.hr != null ? `HR under ${b.alarm.hr}` : "HR off"].join(" · ");

/** Race day: is the goal right, the course with its blocks, each block once (with its watch alerts), and the way there in time. */
export default async function Race({ searchParams }: { searchParams: Promise<{ by?: string }> }) {
  const { by } = await searchParams;
  const v = await raceView(by === "predicted" ? "predicted" : "goal");
  const { raceSaved } = await settings();
  const p = v.plan;
  const margin = v.goal && v.predicted ? v.goal - v.predicted : null;
  // a prediction far under the goal: the goal may be soft (my choice: 5 %)
  const soft = margin != null && v.goal && margin > v.goal * 0.05;
  const timeline = [...p.splits.map(s => ({ km: s.km, sec: s.sec, gel: false, moved: false })), ...p.gels.map(g => ({ km: g.km, sec: g.sec, gel: true, moved: g.moved }))]
    .sort((a, b) => a.km - b.km);
  return (
    <main>
      {!raceSaved && <section className="card stack"><span>This is the example race. <Link href="/settings">Set your race in Settings</Link>.</span></section>}

      {/* the goal against the prediction, and which one the plan is for */}
      <section className="card raised stack">
        <span className="small muted">{v.race.label} · {dateShort(v.race.date)} · {v.race.km} km · {v.days > 0 ? `in ${v.days} days` : v.days === 0 ? "today" : "done"}</span>
        <div className="race-hero">
          <div><span className="lbl">Goal</span><b className="num">{v.goal ? fmtTime(v.goal) : "—"}</b></div>
          <div><span className="lbl">Predicted</span><b className="num">{v.predicted ? fmtTime(v.predicted) : "—"}</b></div>
        </div>
        {v.goal && v.predicted && <div className="wide-scale"><Scale pred={v.predicted} goal={v.goal} /></div>}
        {margin != null && <span className={`small${margin < 0 ? " warn" : ""}`}>{margin >= 0 ? `${mmss(margin)} under the goal` : `${mmss(-margin)} over the goal`} (Runalyze&apos;s prognosis)</span>}
        {soft && <span className="small">You&apos;re on course for well under {fmtTime(v.goal!)}. <Link href="/settings">A faster goal?</Link></span>}
        {v.predicted && v.goal && <div className="row">
          <span className="small muted">Plan for</span>
          <div className="seg" role="group" aria-label="Plan for">
            <Link href="/race" className={`segl${v.by === "goal" ? " on" : ""}`} aria-current={v.by === "goal" ? "page" : undefined}>Goal</Link>
            <Link href="/race?by=predicted" className={`segl${v.by === "predicted" ? " on" : ""}`} aria-current={v.by === "predicted" ? "page" : undefined}>Predicted</Link>
          </div>
          <span className="small muted num">{fmtPace(p.target / v.race.km)}/km on average</span>
        </div>}
      </section>

      <section className="card stack">
        <div className="between"><h2 className="flush">Course</h2><span className="small muted num">{p.hasCourse ? `+${p.gain} m` : "flat"}</span></div>
        <RaceCourse points={v.course?.points ?? []} raceKm={v.race.km} gels={p.gels} blocks={p.blocks}
          hills={p.blocks.flatMap<{ from: number; to: number; big: boolean }>(b => b.kind === "hill" ? [{ from: b.from, to: b.to, big: true }] : b.hills.filter(x => x.dir === "up").map(x => ({ from: x.from, to: x.to, big: false })))} />
        {v.course && <span className="small muted">From {v.course.source === "gpx" || v.course.runId == null ? `the file ${v.course.title}` : `${v.course.title}${v.course.date ? `, ${dateShort(v.course.date)}` : ""}`}</span>}
        {!v.course && <span className="small muted">Flat until you pick a run on this course or a GPX file. <a href="#course-gels">Pick one ›</a></span>}
      </section>

      {/* each block once: what to run, and what to set on the watch for it */}
      <section className="card stack">
        <h2 className="flush">Blocks</h2>
        <ol className="list blocks">
          {p.blocks.map((b, i) => <li key={b.from} className="block">
            <div className="between"><span><span className="bnum">{i + 1}</span> <b>{NAME[b.kind]}</b> <span className="muted">· km {km(b.from)}–{km(b.to)}</span>
              {b.kind === "hill" && <> <span className="tag">{b.rise} m up</span></>}</span>
              <span className="small muted num">{fmtTime(Math.round(b.pace * (b.to - b.from)))}</span></div>
            <div className="row"><span className="pace num">{fmtPace(b.pace)}<span className="small muted">/km</span></span>
              <span className="small muted num">{b.hrCap ? `HR under ${b.hrCap}` : "no HR ceiling"}</span></div>
            <span className="small">{b.note}</span>
            {b.hills.length > 0 && <ul className="hills small muted">{b.hills.map(x => <li key={x.from}>
              km {km(x.from)}–{km(x.to)} · {x.rise} m {x.dir} · <span className="num">{fmtPace(x.pace)}</span>/km{x.dir === "up" ? ", by effort" : ""}</li>)}</ul>}
            <span className="watch-line small num">Watch step: {alarm(b)}</span>
          </li>)}
        </ol>
        <span className="small muted">Pace alerts are the block&apos;s pace ±{RACE_RULES.band} s/km, on lap pace if your watch has it. Ceilings from LTHR {v.lthr}.</span>
      </section>

      {/* the way there in time: splits and gels on one line */}
      <section className="card stack">
        <h2 className="flush">Splits and gels</h2>
        <ul className="list timeline">
          {timeline.map(t => <li key={`${t.gel ? "g" : "s"}${t.km}`} className={`between small${t.gel ? " gel" : ""}`}>
            <span>{t.gel ? <>Gel at km {km(t.km)}{t.moved && <span className="muted"> · before the climb</span>}</> : <b>km {km(t.km)}</b>}</span>
            <span className="num">{fmtTime(t.sec)}</span></li>)}
        </ul>
      </section>

      <details className="card" id="course-gels" open={!v.course}>
        <summary className="small">Course and gels ›</summary>
        <div className="stack mt-3">
          <CourseForm runs={v.candidates} current={v.course?.runId ?? null} />
          <GpxCourseForm />
          <RaceDayForm gelEvery={v.raceDay.gelEvery} />
        </div>
      </details>
    </main>
  );
}
