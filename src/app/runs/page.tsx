import Link from "next/link";
import { runsByWeek } from "@/lib/views";
import { fmtPace } from "@/lib/engine/zones";
import { dow, KIND, RunsNav } from "../ui";
import { SyncButton } from "../client";

export const dynamic = "force-dynamic";

type Row = Awaited<ReturnType<typeof runsByWeek>>["earlier"][number];

function RunRow({ r }: { r: Row }) {
  return (
    <li className={r.asked ? `k-${r.asked.kind}` : undefined}>
      <Link href={`/runs/${r.id}`} className="run-row plain">
        <span className="kind-chip" aria-hidden="true" />
        <span className="stack tight grow">
          <span><span className="muted small">{dow(r.date)} {Number(r.date.slice(8))}</span>{" "}
            <b className="num">{r.km.toFixed(1)} km</b>{r.where ? <span className="muted small"> · {r.where}</span> : null}{r.strides ? <span className="muted small"> · {r.did.km.toFixed(1)} + {r.strides}× strides</span> : null}</span>
          <span className="small muted num">{fmtPace(r.did.pace)}/km{r.did.hr ? ` · ${r.did.hr} bpm` : ""}{r.bpk ? ` · ${r.bpk} b/km` : ""}
            {r.bpk && r.bpkMedian && r.bpk > r.bpkMedian ? <span className="warn"> · above median {r.bpkMedian}</span> : null}</span>
        </span>
        <span className="stack tight end-col small">
          <span className={r.ok ? "verdict" : "verdict warn"}>{r.verdict}</span>
          {r.asked && <span className="muted num">asked {KIND[r.asked.kind].replace(" run", "").toLowerCase()} {r.asked.km}</span>}
        </span>
      </Link>
    </li>);
}

/** What happened: runs grouped by the plan week they belong to, each with what it was asked and whether it did it. */
export default async function Runs({ searchParams }: { searchParams: Promise<{ all?: string }> }) {
  const { all } = await searchParams;
  const v = await runsByWeek(all === "1");
  return (
    <main>
      <RunsNav on="runs" />
      {v.weeks.map(w => <section key={w.n} className="stack tight">
        <div className="between"><h2 className="flush">Week {w.n} · {w.phase} {w.phaseWeek}{w.down ? " · down" : ""}</h2>
          <span className="small muted num">{w.ranKm} of {w.km} km</span></div>
        {w.runs.length ? <ul className="list card runs">{w.runs.map(r => <RunRow key={r.id} r={r} />)}</ul>
          : <span className="small muted">No runs yet this week.</span>}
      </section>)}
      {v.earlier.length > 0 && <section className="stack tight">
        <h2 className="flush">Before the block</h2>
        <ul className="list card runs">{v.earlier.map(r => <RunRow key={r.id} r={r} />)}</ul>
        {v.earlierMore && <Link href="/runs?all=1" className="small">All earlier runs ›</Link>}
      </section>}
      {!v.weeks.length && !v.earlier.length && <div className="empty"><span className="muted">No runs yet. Sync to bring them in from Runalyze.</span><SyncButton /></div>}
    </main>
  );
}
