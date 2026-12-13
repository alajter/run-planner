import { settings } from "@/lib/views";
import { dbTarget } from "@/lib/db";
import { lastSync } from "@/lib/sync";
import { passphraseSource, runalyzeToken, timeZone, type Source } from "@/lib/secrets";
import { HeatAdjustForm, PassphraseForm, SettingsForm, TimeZoneForm, TokenForm } from "../client";
import { logout } from "../actions";
import { dateShort } from "../ui";
import { today } from "@/lib/dates";
import { hrZones } from "@/lib/engine/zones";

export const dynamic = "force-dynamic";

const FROM: Record<Source, string> = { settings: "saved here", environment: "from the server environment", missing: "not set" };

export default async function Settings() {
  const { plan, profile } = await settings();
  const last = await lastSync();
  const tok = await runalyzeToken();
  const pass = await passphraseSource();
  const tz = await timeZone();
  const { url: db } = dbTarget();
  const set = (v?: string, min = 1) => ((v ?? "").length >= min ? "set" : "missing");
  const lastLabel = last ? new Date(last).toLocaleString("en-GB", { timeZone: tz.tz, day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "never";
  return (
    <main>
      {/* four groups, each a one-line summary until opened: race and training first, diagnostics last */}
      <details className="card group" open>
        <summary><b>Race and training</b><span className="small muted">{plan.race.label} · {dateShort(plan.race.date)} · {plan.race.target} · LTHR {profile.lthr}{plan.rules === "conservative" ? " · conservative" : ""}</span></summary>
        <div className="mt-3"><SettingsForm v={{ label: plan.race.label, date: plan.race.date, km: plan.race.km, target: plan.race.target,
          longMaxKm: plan.longMaxKm, volumeHoldKm: plan.volumeHoldKm, lthr: profile.lthr,
          blockStart: plan.blockStart, weekStartDow: plan.weekStartDow, longRunDow: plan.longRunDow ?? plan.weekStartDow, rules: plan.rules ?? "generic" }} />
          <div className="stack mt-3">
            <h2 className="flush">Heat adjustment{profile.heatAdjust ? ` · +${profile.heatAdjust.bpm} bpm until ${dateShort(profile.heatAdjust.until)}` : ""}</h2>
            <span className="small muted">Adapting to a hotter place takes a week or two. Raise the easy ceiling (now {hrZones(profile.lthr).easyCeiling} bpm) for runs in these dates, so
              the debrief doesn&apos;t call heat-lifted heart rate a mistake. Yours to pick: there is no published figure.</span>
            <HeatAdjustForm v={profile.heatAdjust ?? null} today={today()} />
          </div></div>
      </details>

      <details className="card group">
        <summary><b>Connections</b><span className="small muted">Runalyze {tok.token ? "connected" : "not connected"} · last sync {lastLabel} · {tz.tz}</span></summary>
        <div className="stack mt-3">
          <h2 className="flush">Runalyze</h2>
          <TokenForm status={tok.token ? `Token ${FROM[tok.source]}, ending …${tok.token.slice(-4)}.${tok.source === "settings" ? " Stored encrypted." : " Paste it here to keep it in the app instead."}` : "No token yet."} />
          <span className="small muted">A sync runs every evening; the header&apos;s sync button runs one now.</span>
          <h2 className="flush mt-3">Time zone</h2>
          <span className="small muted">Decides what &ldquo;today&rdquo; is. Now {FROM[tz.source]}.</span>
          <TimeZoneForm tz={tz.tz} zones={Intl.supportedValuesOf("timeZone")} />
        </div>
      </details>

      <details className="card group">
        <summary><b>Account</b><span className="small muted">Passphrase {FROM[pass]}</span></summary>
        <div className="stack mt-3">
          <PassphraseForm status={`Passphrase ${FROM[pass]}. Saved here as a hash, never in clear; once saved here it replaces the environment one.`} />
          <form action={logout}><button className="btn">Sign out</button></form>
        </div>
      </details>

      <details className="card group small">
        <summary><b>Diagnostics</b><span className="muted">The server&apos;s own settings, set in Vercel</span></summary>
        <div className="stack mt-3">
          <dl className="reads">
            <div><dt>Database</dt><dd>{db.startsWith("file:") ? "local file (development)" : `Turso · ${new URL(db.replace(/^libsql:/, "https:")).host}`}</dd></div>
            <div><dt>Session secret</dt><dd>{set(process.env.SESSION_SECRET, 32)}</dd></div>
            <div><dt>Cron secret</dt><dd>{set(process.env.CRON_SECRET, 16)}</dd></div>
          </dl>
          <span className="muted">Read before the app can open its database or check a sign-in, so they live in the server&apos;s environment.
            Changing the session secret signs you out and makes a token saved here unreadable (it falls back to the environment one).</span>
        </div>
      </details>
    </main>
  );
}
