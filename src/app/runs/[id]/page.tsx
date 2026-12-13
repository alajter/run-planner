import Link from "next/link";
import { notFound } from "next/navigation";
import { runView } from "@/lib/views";
import { fmtPace, fmtTime } from "@/lib/engine/zones";
import { dateShort, dow, KIND } from "../../ui";
import { ConditionsForm, IgnoreButton, TreadmillButton } from "../../client";
import { Route, Trace } from "../../charts";

export const dynamic = "force-dynamic";

export default async function Run({ params }: { params: Promise<{ id: string }> }) {
  const v = await runView(Number((await params).id));
  if (!v) notFound();
  const { run: r, debrief: d } = v;
  const st = r.analysis?.strides;
  const lines = [...d.notes.map(x => ({ t: x.text, k: "note" })), ...d.keep.map(x => ({ t: x.text, k: "keep" })), ...d.change.map(x => ({ t: x.text, k: "change" }))];
  const stats: [string, string][] = [
    ["km", d.did.km.toFixed(2)], ["time", fmtTime(d.did.sec)], ["pace", `${fmtPace(d.did.pace)}/km`],
    ["heart rate", d.did.hr ? `${d.did.hr} bpm` : "—"], ["cadence", d.did.cadence ? `${d.did.cadence} spm` : "—"],
    ["beats per km", d.bpk ? `${d.bpk}${d.bpkMedian ? ` · median ${d.bpkMedian}` : ""}` : "—"],
  ];
  const easy = v.asked && (v.asked.kind === "easy" || v.asked.kind === "long");
  return (
    <main>
      <div className="top"><Link href="/runs" className="small muted">‹ Runs</Link></div>
      <h2 className="flush run-title">{dow(r.date)} {dateShort(r.date)} · {r.title} {r.km.toFixed(1)} km</h2>
      {v.where && <span className="small muted">{v.where}</span>}

      {/* the verdict and what to take from it, first */}
      <section className="card raised stack">
        <span className="small muted">{v.asked ? `Asked: ${KIND[v.asked.kind]} ${v.asked.km} km${v.asked.strides ? " + strides" : ""}` : "Not in the plan"}</span>
        <div className={`day-title ${d.neutral ? "" : d.ok ? "" : "warn"}`}>{d.headline}</div>
        {d.checks.length > 0 && <dl className="reads">
          {d.checks.map(c => <div key={c.label}><dt>{c.label}</dt><dd><span className="num">{c.did}</span> · <span className={c.ok ? "ok" : "warn"}>{c.word}</span> <span className="muted">(asked {c.asked})</span></dd></div>)}
        </dl>}
        {lines.length > 0 && <ul className="takeaways">{lines.map(x => <li key={x.t} className={x.k}>
          <span className="small muted">{x.k === "keep" ? "Keep" : x.k === "change" ? "Change" : "Note"}</span><span>{x.t}</span></li>)}</ul>}
      </section>

      {/* the run in six figures */}
      <section className="card stack">
        <div className="between"><h2 className="flush">{d.did.easyPart ? "The easy part" : "The run"}</h2>{v.treadmill && <span className="tag">treadmill{v.treadmillAuto ? " · no GPS" : ""}</span>}</div>
        <dl className="stat-grid">{stats.map(([k, x]) => <div key={k}><dt>{k}</dt><dd className="num">{x}</dd></div>)}</dl>
        {st && <span className="small muted num">{st.n}× strides: {st.km.toFixed(2)} km, {fmtTime(st.sec)} with the walk-backs{st.pace ? `, at ${fmtPace(st.pace)}/km` : ""} · whole run {r.km.toFixed(2)} km, {fmtTime(r.sec)}</span>}
        {(r.vo2 || (!v.treadmill && d.did.decoupling != null)) && <span className="small muted num">{r.vo2 ? `VO₂max ${r.vo2.toFixed(1)}` : ""}{r.vo2 && !v.treadmill && d.did.decoupling != null ? " · " : ""}{!v.treadmill && d.did.decoupling != null ? `HR drift ${d.did.decoupling} %` : ""}</span>}
      </section>

      {r.analysis?.route && !v.treadmill && <section className="card stack">
        <div className="between"><h2 className="flush">Route</h2><span className="small muted">● start · ○ finish</span></div>
        <Route pts={r.analysis.route} />
      </section>}

      {v.trace.length >= 3 && <section className="card stack">
        <div className="between"><h2 className="flush">Over the run</h2>{v.cut != null && <span className="small muted">shaded: strides</span>}</div>
        <Trace label="Pace /km" pts={v.trace.map(p => ({ x: p.x, y: p.pace }))} cut={v.cut} fmt={fmtPace} invert minSpan={90} />
        <Trace label="Heart rate" pts={v.trace.map(p => ({ x: p.x, y: p.hr }))} cut={v.cut} fmt={x => `${Math.round(x)} bpm`} colour="var(--text-2)" minSpan={30}
          refY={easy ? v.easyCeiling : null} refLabel={easy ? `ceiling ${v.easyCeiling}` : undefined} />
        <Trace label="Beats per km" pts={v.trace.map(p => ({ x: p.x, y: p.bpk }))} cut={v.cut} fmt={x => String(Math.round(x))} minSpan={80} />
        <div className="between small muted"><span>0 km</span><span>{v.trace.at(-1)!.x.toFixed(1)} km</span></div>
      </section>}

      {v.splits.length > 1 && <details className="card">
        <summary className="small">All splits ›</summary>
        <table className="splits num small mt-3">
          <thead><tr><th>km</th><th>Pace</th><th>HR</th><th>b/km</th><th>spm</th></tr></thead>
          <tbody>{v.splits.map(x => <tr key={x.km} className={x.strides ? "muted" : undefined}>
            <td>{x.dist < 0.95 ? x.dist.toFixed(2) : x.km}{x.strides ? " ·st" : ""}</td><td>{fmtPace(x.pace)}</td>
            <td>{x.hr ?? "—"}</td><td>{x.bpk ?? "—"}</td><td>{x.cadence ?? "—"}</td></tr>)}</tbody>
        </table>
        {v.cut != null && <span className="small muted">·st: the km holds strides, so its pace and beats aren&apos;t easy running.</span>}
      </details>}

      {!v.treadmill && <details className="card">
        <summary className="small">Conditions: temperature, sun, wind ›</summary>
        <div className="mt-3">
          <ConditionsForm key={`${r.id}:${v.conditions.temp}:${v.conditions.sun}:${v.conditions.wind}`} id={r.id} temp={v.conditions.temp} recordedTemp={v.recordedTemp}
            sun={v.conditions.sun} wind={v.conditions.wind} recordedWind={v.recordedWind ?? null} />
        </div>
      </details>}

      <div className="row quiet-actions"><TreadmillButton id={r.id} treadmill={v.treadmill} /><IgnoreButton id={r.id} ignored={v.ignored} /></div>
    </main>
  );
}
