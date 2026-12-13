import Link from "next/link";
import { todayView } from "@/lib/views";
import { fmtPace, parseTime } from "@/lib/engine/zones";
import { dateShort, KIND, steps, target, WeekStrip } from "./ui";
import { Fold, SyncButton } from "./client";
import { dow } from "@/lib/dates";
import { Gauge } from "./charts";
import { StatusCard } from "./status";

export const dynamic = "force-dynamic";

const hm = (min: number) => `${Math.floor(min / 60)}h ${String(Math.round(min % 60)).padStart(2, "0")}m`;

/** Today, zooming out from the day: what to run and am I fit to run it, then this week, then the block. Each once. */
export default async function Today() {
  const v = await todayView();
  const s = v.session, rd = v.readiness, a = v.after;
  const tone = rd.verdict === "green" ? "ok" : rd.verdict === "amber" ? "warn" : "bad";
  const sleepIn = rd.parts.some(p => p.key === "sleep");
  const ranToday = v.latest && v.latest.date === v.today ? v.latest : null;
  const next = v.next;
  const nextIn = next ? Math.round((new Date(`${next.date}T12:00:00Z`).getTime() - new Date(`${v.today}T12:00:00Z`).getTime()) / 864e5) : null;
  const nextLine = next ? <>Next: <b>{KIND[next.kind]} {next.km} km</b> · {dow(next.date)} <span className="muted">(in {nextIn} {nextIn === 1 ? "day" : "days"})</span></> : null;
  // after today's run: how did it go, and will I be fresh for the next one (rest days count run end to run start)
  const short = a && a.nextIn != null ? Math.round((a.restDays - a.nextIn) * 10) / 10 : null;
  const recovery = short == null ? null : short <= 0 ? "go" : short <= 0.5 ? "" : "warn";
  const [hrT, paceT] = s ? target(s.kind, v.easyCeiling, v.paces).split(" · ") : [];
  const strides = !!s?.strides && rd.verdict === "green";
  const cw = v.week;
  const bpk = v.metrics.find(m => m.key === "bpk") ?? null;
  const goal = parseTime(v.race.target);
  const weekKm = cw ? Math.round((cw.ranKm - cw.stridesKm) * 10) / 10 : null;
  return (
    <main>
      {/* 1 · the day: what to run, how hard, and am I fit to run it */}
      <section className={`card raised today-card${s ? ` k-${s.kind}` : ""}`}>
        {a ? <div className="stack">
          <div className="row"><span className="day-title">{a.asked ? `${KIND[a.asked.kind]} ${a.asked.km} km` : "Extra run"}</span><span className="tag">done</span></div>
          <span className={`fig-m ${a.debrief.neutral ? "" : a.debrief.ok ? "go" : "warn"}`}>{a.debrief.headline}</span>
          <span className="num">{a.debrief.did.km.toFixed(1)} km at {fmtPace(a.debrief.did.pace)}/km{a.debrief.did.hr ? ` · ${a.debrief.did.hr} bpm` : ""}
            {ranToday?.strides ? ` + ${ranToday.strides.n}× strides` : ""}</span>
          <Link href={`/runs/${v.latest!.id}`} className="small">Debrief ›</Link>
          {a.restDays > 0 && <span className="small">Fresh in <b className="num">{a.restDays}</b> {a.restDays === 1 ? "day" : "days"}.
            {next && recovery != null && <span className={recovery}> {KIND[next.kind]} on {dow(next.date)}: {recovery === "go" ? "you'll be fresh for it." : recovery === "" ? "close to fresh, keep it easy." : "run it easy, by heart rate."}</span>}</span>}
          {(a.restDays <= 0 || recovery == null) && nextLine && <span className="small">{nextLine}</span>}
        </div> : s ? <div className="stack">
          <span className="day-title">{KIND[s.kind]} {s.km} km</span>
          <div className="chips">
            {hrT && <span className="chip num">{hrT}</span>}
            {paceT && <span className="chip num">{paceT}</span>}
            {s.strides && <span className={`chip${strides ? "" : " off"}`}>+ strides</span>}
          </div>
          {steps(s.kind, s.km, strides).map(x => <span key={x} className="small muted">{x}</span>)}
          {s.strides && !strides && <span className="small warn">Strides off today: readiness says go easier.</span>}
        </div> : <div className="stack">
          <span className="day-title">Rest</span>
          {nextLine && <span className="small">{nextLine}</span>}
          {v.overnight.restDays != null && v.overnight.restDays > 0 && <span className="small muted">Fresh in <span className="num">{v.overnight.restDays}</span> rest days.</span>}
        </div>}
        {ranToday && !a && <span className="small">Ran {ranToday.did.km.toFixed(1)} km at {fmtPace(ranToday.did.pace)}/km{ranToday.did.hr ? ` · ${ranToday.did.hr} bpm` : ""}{" "}
          <Link href={`/runs/${ranToday.id}`}>Debrief ›</Link></span>}

        {/* readiness: one line in the day, the parts behind "Why" */}
        {!a && <Fold id="readiness" bare defaultOpen={rd.verdict !== "green"} summary={
          <div className="ready-line">
            {rd.score != null && <Gauge score={rd.score} tone={tone} dim={!sleepIn} small />}
            <span className="stack tight"><span className={`ready-word ${tone === "ok" ? "go" : tone}`}>{!s && rd.verdict === "green" ? "Recovered" : rd.word}</span>
              {s && rd.verdict !== "green" && <span className="small">{rd.advice}</span>}
</span>
            <span className="small muted why">Why</span>
          </div>}>
          {rd.reasons.map(r => <span key={r.key} className={`small ${r.level === "act" ? "warn" : ""}`}>{r.text}</span>)}
          {rd.onlySmallDips && <span className="small muted">Small dips like these come and go. Worth acting on only if they last 2–3 mornings.</span>}
          <ul className="meters">
            {rd.parts.map(p => <li key={p.key}>
              <div className="between small"><span>{p.name} <span className="muted"><span className="sr-only">weight </span>{Math.round(p.weight * 100)} %</span></span>
                <span className={`num ${p.level === "ok" ? "ok" : p.level === "watch" ? "warn" : "bad"}`}><span className="sr-only">score </span>{p.score}</span></div>
              <div className="lbar" aria-hidden="true">
                <span style={{ width: `${p.score}%`, background: p.level === "ok" ? "var(--text-2)" : p.level === "watch" ? "var(--warn)" : "var(--bad)" }} /></div>
              <span className="small muted">{p.detail}</span>
            </li>)}
          </ul>
          {!sleepIn && v.overnight.sleep && <span className="small muted">Sleep {hm(v.overnight.sleep.minutes)}, the night to {v.overnight.sleep.date.slice(5)}: last night isn&apos;t synced yet, so it isn&apos;t scored.</span>}
          {v.acwr != null && v.acwr > 1.3 && <span className="small warn">Runalyze&apos;s load ratio is {v.acwr.toFixed(2)}, above 1.3: keep the easy days easy.</span>}
        </Fold>}
        {!a && !sleepIn && <div className="between"><span className="small muted">Without last night&apos;s sleep (not synced yet)</span><SyncButton small /></div>}
      </section>

      {/* 2 · this week */}
      {cw && v.week && <section className="week-sec stack">
        <div className="between"><h2 className="flush">Week {cw.n} · {cw.phase} {cw.phaseWeek} of {v.block.weeks.filter(w => w.phase === cw.phase).length}{cw.down ? " · down week" : ""}</h2>
          <span className="small muted num">{weekKm} of {cw.km} km</span></div>
        <WeekStrip week={cw.n} start={v.week.start} days={v.week.days} today={v.today} />
      </section>}

      {v.progress.week === 0 && <section className="card stack">
        <h2 className="flush">The plan starts {dateShort(v.settings.blockStart)}</h2>
        <span className="small">{v.progress.weeks} weeks to {v.race.label}, {v.race.days} days away. Runs before then size the first weeks.</span>
        <Link href="/plan" className="small">See the plan ›</Link>
      </section>}

      {/* 3 · the block: on course for race day? */}
      {v.progress.week > 0 && <StatusCard status={v.block.status} pctAsked={v.block.pctAsked} seq={v.block.seq} weeks={v.block.weeks} nextPhase={v.block.nextPhase}
        week={{ n: v.progress.week, weeks: v.progress.weeks }}
        daysIn={v.progress.daysIn} days={v.progress.days} raceDays={v.race.days}
        ranKm={v.progress.ranKm - v.progress.stridesKm} askedKm={v.progress.askedKm}
        bpk={bpk ? { series: bpk.series, before: bpk.before, now: bpk.now } : null}
        race={{ label: v.race.label, target: goal, predicted: v.race.marginS != null && goal != null ? goal - v.race.marginS : null }} />}
    </main>
  );
}
