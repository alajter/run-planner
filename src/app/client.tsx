"use client";
// The interactive bits: sync, ignore, login and settings forms.
import { useActionState, useEffect, useState, useTransition, type ReactNode } from "react";
import { changePassphrase, login, saveHeatAdjust, saveRaceDay, uploadCourse, saveSettings, saveTimeZone, saveToken, setConditions, setCourse, setIgnored, setTreadmill, syncNow, testToken } from "./actions";

export function SyncButton({ small = false }: { small?: boolean }) {
  const [pending, start] = useTransition();
  return <button className={`btn${small ? " sm" : ""}`} disabled={pending} onClick={() => start(() => syncNow())}>{pending ? "Syncing…" : "Sync"}</button>;
}

export function IgnoreButton({ id, ignored }: { id: number; ignored: boolean }) {
  const [pending, start] = useTransition();
  return <button className="btn" disabled={pending} onClick={() => start(() => setIgnored(id, !ignored))}>
    {ignored ? "Count this run again" : "Ignore this run"}</button>;
}

export function TreadmillButton({ id, treadmill }: { id: number; treadmill: boolean }) {
  const [pending, start] = useTransition();
  return <button className="btn" disabled={pending} onClick={() => start(() => setTreadmill(id, !treadmill))}>
    {treadmill ? "Not a treadmill run" : "This was on a treadmill"}</button>;
}

/** The day's conditions for one run: what Runalyze recorded is only the start (and a forecast for the wind), so correct it by hand. */
export function ConditionsForm({ id, temp, recordedTemp, sun, wind, recordedWind }: { id: number; temp: number | null; recordedTemp: number | null; sun: number | null; wind: number | null; recordedWind: number | null }) {
  const [state, action, pending] = useActionState(setConditions, {});
  return (
    <form action={action} className="stack">
      <input type="hidden" name="id" value={id} />
      <div className="row nowrap">
        <label className="grow">Temperature (°C)<input name="temp" type="number" step="1" inputMode="decimal" defaultValue={temp ?? ""} placeholder={recordedTemp != null ? `recorded ${recordedTemp}` : "not recorded"} /></label>
        <label className="grow">Wind (km/h)<input name="wind" type="number" step="1" min={0} inputMode="decimal" defaultValue={wind ?? ""} placeholder={recordedWind != null ? `forecast ${Math.round(recordedWind)}` : "not recorded"} /></label>
      </div>
      <label>Sun<select name="sun" defaultValue={sun == null ? "" : String(sun)}>
        <option value="">Guess from the clock</option><option value="1">Direct sun</option><option value="0">Shade or cloud</option></select></label>
      <span className="small muted">Warm enough, or sunny enough, or windy enough (20 km/h or more), and a few beats over the easy ceiling read as the day, not a mistake. Blank keeps what Runalyze recorded.</span>
      {state?.error && <span className="bad small">{state.error}</span>}
      {state?.ok && <span className="ok small">Saved. The debrief is redone.</span>}
      <button className="btn primary self-start" disabled={pending}>Save conditions</button>
    </form>);
}

export function HeatAdjustForm({ v, today }: { v: { bpm: number; from: string; until: string } | null; today: string }) {
  const [state, action, pending] = useActionState(saveHeatAdjust, {});
  return (
    <form action={action} className="stack">
      <label>Raise the easy ceiling by (bpm, 0 is off)<input name="bpm" type="number" min={0} max={15} step="1" defaultValue={v?.bpm ?? 0} /></label>
      <div className="row nowrap">
        <label className="grow">From<input name="from" type="date" defaultValue={v?.from ?? today} /></label>
        <label className="grow">Until<input name="until" type="date" defaultValue={v?.until ?? ""} /></label>
      </div>
      {state?.error && <span className="bad small">{state.error}</span>}
      {state?.ok && <span className="ok small">Saved. Debriefs for runs in these dates are judged against the raised ceiling.</span>}
      <button className="btn primary self-start" disabled={pending}>Save</button>
    </form>);
}

export function LoginForm() {
  const [state, action, pending] = useActionState(login, undefined);
  return (
    <form action={action} className="card raised stack">
      <label>Passphrase<input name="passphrase" type="password" autoComplete="current-password" required autoFocus /></label>
      {state?.error && <span className="bad small">{state.error}</span>}
      <button className="btn primary" disabled={pending}>Sign in</button>
    </form>);
}

export interface SettingsValues { label: string; date: string; km: number; target: string; longMaxKm: number; volumeHoldKm: number; lthr: number;
  blockStart: string; weekStartDow: number; longRunDow: number; rules: "generic" | "conservative" }

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export function SettingsForm({ v }: { v: SettingsValues }) {
  const [state, action, pending] = useActionState(saveSettings, {});
  return (
    <form action={action} className="stack">
      <h2>Race</h2>
      <label>Name<input name="label" defaultValue={v.label} /></label>
      <div className="row nowrap">
        <label className="grow">Date<input name="date" type="date" defaultValue={v.date} /></label>
        <label className="grow">Distance (km)<input name="km" type="number" step="0.1" defaultValue={v.km} /></label>
      </div>
      <label>Goal time<input name="target" defaultValue={v.target} placeholder="1:59" /></label>
      <h2 className="mt-3">Weeks</h2>
      <div className="row nowrap">
        <label className="grow">First day of the week<select name="weekStartDow" defaultValue={v.weekStartDow}>
          {DAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}</select></label>
        <label className="grow">Long run on<select name="longRunDow" defaultValue={v.longRunDow}>
          {DAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}</select></label>
      </div>
      <label>Block starts (moved back to the first day of its week)<input name="blockStart" type="date" defaultValue={v.blockStart} /></label>
      <span className="small muted">The other runs fall every second day after the long run. Days already asked keep their sessions.</span>
      <h2 className="mt-3">Limits</h2>
      <label>Plan rules<select name="rules" defaultValue={v.rules}>
        <option value="generic">Generic</option>
        <option value="conservative">Conservative</option></select></label>
      <span className="small muted">Generic: weeks grow up to 10 %, easy runs trimmed over a load ratio of 1.3, a two-week taper.
        Conservative, for coming back from an injury: the long run gets a bigger share of the week and shrinks when the week is capped,
        easy runs trimmed over 1.25, a three-week taper on a block of 16 weeks or more. Days already asked keep their sessions.</span>
      <div className="row nowrap">
        <label className="grow">Longest long run (km)<input name="longMaxKm" type="number" step="0.5" defaultValue={v.longMaxKm} /></label>
        <label className="grow">Weekly km cap (until 3 of 4 weeks reach it)<input name="volumeHoldKm" type="number" step="1" defaultValue={v.volumeHoldKm} /></label>
      </div>
      <label>Lactate-threshold HR (sets the easy ceiling at 85 %)<input name="lthr" type="number" defaultValue={v.lthr} /></label>
      {state?.error && <span className="bad small">{state.error}</span>}
      {state?.ok && <span className="ok small">Saved. The plan is rebuilt.</span>}
      <button className="btn primary" disabled={pending}>Save</button>
    </form>);
}

const Msg = ({ s }: { s?: { error?: string; ok?: string } | null }) =>
  s?.error ? <span className="bad small">{s.error}</span> : s?.ok ? <span className="ok small">{s.ok}</span> : null;

export function TokenForm({ status }: { status: string }) {
  const [state, action, pending] = useActionState(saveToken, null);
  const [test, setTest] = useState<{ error?: string; ok?: string } | null>(null);
  const [testing, start] = useTransition();
  return (
    <form action={action} className="stack">
      <span className="small">{status}</span>
      <label>New token (Runalyze → Settings → Personal API)<input name="token" type="password" autoComplete="off" placeholder="paste to replace" /></label>
      <Msg s={state} /><Msg s={test} />
      <div className="row">
        <button className="btn primary" disabled={pending}>{pending ? "Testing…" : "Save"}</button>
        <button type="button" className="btn" disabled={testing} onClick={() => start(async () => setTest(await testToken()))}>
          {testing ? "Testing…" : "Test connection"}</button>
      </div>
    </form>);
}

export function PassphraseForm({ status }: { status: string }) {
  const [state, action, pending] = useActionState(changePassphrase, null);
  return (
    <form action={action} className="stack">
      <span className="small">{status}</span>
      <label>Current passphrase<input name="current" type="password" autoComplete="current-password" required /></label>
      <label>New passphrase (12+ characters)<input name="next" type="password" autoComplete="new-password" required minLength={12} /></label>
      <label>New passphrase again<input name="again" type="password" autoComplete="new-password" required minLength={12} /></label>
      <Msg s={state} />
      <button className="btn primary self-start" disabled={pending}>Change passphrase</button>
    </form>);
}

export function TimeZoneForm({ tz, zones }: { tz: string; zones: string[] }) {
  const [pending, start] = useTransition();
  return (
    <form action={f => start(() => saveTimeZone(f))} className="row nowrap">
      <select name="tz" defaultValue={tz} aria-label="Time zone">{zones.map(z => <option key={z}>{z}</option>)}</select>
      <button className="btn" disabled={pending}>Save</button>
    </form>);
}

/** A card that folds to its summary (the first glance); open or closed is remembered on this device. */
export function Fold({ id, summary, children, defaultOpen = false, bare = false }: { id: string; summary: ReactNode; children: ReactNode; defaultOpen?: boolean; bare?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  useEffect(() => {
    try { const v = localStorage.getItem(`fold:${id}`); if (v !== null) setOpen(v === "1"); } catch { /* private mode: keep the default */ }
  }, [id]);
  return (
    <details className={bare ? "fold bare" : "card fold"} open={open} onToggle={e => {
      const o = (e.currentTarget as HTMLDetailsElement).open;
      if (o === open) return;
      setOpen(o);
      try { localStorage.setItem(`fold:${id}`, o ? "1" : "0"); } catch { /* not remembered */ }
    }}>
      <summary>{summary}</summary>
      <div className="stack fold-body">{children}</div>
    </details>);
}

/** Race day: which run lends its hills to the plan. */
export function CourseForm({ runs, current }: { runs: { id: number; date: string; title: string | null; km: number }[]; current: number | null }) {
  const [state, action, pending] = useActionState(setCourse, null);
  return (
    <form action={action} className="stack">
      <label>Course from a run (its elevation, read from Runalyze)
        <select name="run" defaultValue={current ?? ""}>
          <option value="">None: a flat course</option>
          {runs.map(r => <option key={r.id} value={r.id}>{r.date} · {r.title ?? "Run"} · {r.km.toFixed(1)} km</option>)}
        </select></label>
      <Msg s={state} />
      <button className="btn self-start" disabled={pending}>{pending ? "Reading the course…" : "Use this course"}</button>
    </form>);
}

export function GpxCourseForm() {
  const [state, action, pending] = useActionState(uploadCourse, null);
  return (
    <form action={action} className="stack">
      <label>Or from a GPX file (the official route, say)
        <input name="gpx" type="file" accept=".gpx,application/gpx+xml" /></label>
      <span className="small muted">Only the profile is kept: distance and height. A file&apos;s heights often come from a map and smooth out short climbs; a run recorded with a barometer reads them better.</span>
      <Msg s={state} />
      <button className="btn self-start" disabled={pending}>{pending ? "Reading the file…" : "Use this file"}</button>
    </form>);
}

export function RaceDayForm({ gelEvery }: { gelEvery: number }) {
  const [state, action, pending] = useActionState(saveRaceDay, null);
  return (
    <form action={action} className="stack">
      <div className="row nowrap end">
        <label className="grow">A gel every (minutes)<input name="gelEvery" type="number" inputMode="numeric" min={10} max={90} defaultValue={gelEvery} /></label>
        <button className="btn" disabled={pending}>Save</button>
      </div>
      <Msg s={state} />
    </form>);
}
