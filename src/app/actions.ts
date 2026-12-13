"use server";
// Everything the app writes: login, settings, a manual sync, ignoring a run, marking a treadmill run, a run's conditions.
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { one, run, setSetting } from "@/lib/db";
import { addDays } from "@/lib/dates";
import { sync } from "@/lib/sync";
import { COOKIE, sign } from "@/lib/session";
import { checkPassphrase, runalyzeToken, setPassphrase, setRunalyzeToken } from "@/lib/secrets";
import { Runalyze, type RDetail } from "@/lib/runalyze";
import { coursePoints, type Course } from "@/lib/engine/race";
import { parseGpx } from "@/lib/engine/gpx";
import { settings } from "@/lib/views";
import { parseTime } from "@/lib/engine/zones";

export async function login(_: unknown, form: FormData): Promise<{ error: string } | void> {
  if (!(await checkPassphrase(String(form.get("passphrase") ?? "")))) return { error: "That passphrase doesn't match." };
  const s = await sign();
  // https-only in production, except under run.sh, which serves plain http on the Wi-Fi
  const secure = process.env.NODE_ENV === "production" && process.env.COOKIE_INSECURE !== "1";
  (await cookies()).set(COOKIE, s.value, { httpOnly: true, secure, sameSite: "lax", maxAge: s.maxAge, path: "/" });
  redirect("/");
}

export async function logout() {
  (await cookies()).delete(COOKIE);
  redirect("/login");
}

export async function syncNow() {
  if (process.env.DEMO !== "1") await sync();   // the demo has no Runalyze account to sync from
  revalidatePath("/", "layout");
}

/** Mark a run as on a treadmill (or not), over the sync's guess. */
export async function setTreadmill(id: number, treadmill: boolean) {
  await run("UPDATE runs SET treadmill_set=? WHERE id=?", [treadmill ? 1 : 0, id]);
  revalidatePath("/", "layout");
}

/** The day's conditions for a run, set by hand: temperature, sun, wind. Blank temperature or wind goes back to Runalyze's, blank sun to the clock's guess. */
export async function setConditions(_: unknown, form: FormData): Promise<{ error?: string; ok?: boolean }> {
  const id = Number(form.get("id"));
  if (!Number.isInteger(id)) return { error: "Unknown run." };
  const t = String(form.get("temp") ?? "").trim();
  const temp = t === "" ? null : Number(t);
  if (temp != null && (!Number.isFinite(temp) || temp < -30 || temp > 55)) return { error: "Temperature must be between -30 and 55 °C." };
  const w = String(form.get("wind") ?? "").trim();
  const wind = w === "" ? null : Number(w);
  if (wind != null && (!Number.isFinite(wind) || wind < 0 || wind > 150)) return { error: "Wind must be between 0 and 150 km/h." };
  const sunRaw = String(form.get("sun") ?? "");
  const sun = sunRaw === "1" ? 1 : sunRaw === "0" ? 0 : null;
  await run("UPDATE runs SET temp_set=?, sun_set=?, wind_set=? WHERE id=?", [temp, sun, wind, id]);
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function setIgnored(id: number, ignored: boolean) {
  await run("UPDATE runs SET ignored=? WHERE id=?", [ignored ? 1 : 0, id]);
  revalidatePath("/", "layout");
}

export async function saveSettings(_: unknown, form: FormData): Promise<{ error?: string; ok?: boolean }> {
  const { plan, profile } = await settings();
  const num = (k: string, lo: number, hi: number) => {
    const v = Number(form.get(k));
    if (!Number.isFinite(v) || v < lo || v > hi) throw new Error(`${k} must be between ${lo} and ${hi}`);
    return v;
  };
  try {
    const target = String(form.get("target") ?? "").trim();
    if (!parseTime(target)) throw new Error("Target time reads like 1:59 or 1:58:30");
    const date = String(form.get("date") ?? "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error("Race date is missing");
    const weekStartDow = num("weekStartDow", 0, 6), longRunDow = num("longRunDow", 0, 6);
    const from = String(form.get("blockStart") ?? plan.blockStart);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(from)) throw new Error("Block start is missing");
    // week 1 starts on the chosen first day of the week, on or before the given date
    const back = (new Date(`${from}T12:00:00Z`).getUTCDay() - weekStartDow + 7) % 7;
    const blockStart = addDays(from, -back);
    if (blockStart >= date) throw new Error("The block has to start before the race");
    await setSetting("plan", { ...plan,
      race: { label: String(form.get("label") ?? plan.race.label).slice(0, 60), date, km: num("km", 3, 50), target },
      blockStart, weekStartDow, longRunDow,
      longMaxKm: num("longMaxKm", 8, 35), volumeHoldKm: num("volumeHoldKm", 10, 120),
      rules: form.get("rules") === "conservative" ? "conservative" : "generic" });
    await setSetting("profile", { ...profile, lthr: num("lthr", 100, 220) });
  } catch (e) {
    return { error: (e as Error).message };
  }
  revalidatePath("/", "layout");
  return { ok: true };
}

/** A temporary raise of the easy ceiling for runs between two dates, while adapting to the heat. 0 bpm switches it off. */
export async function saveHeatAdjust(_: unknown, form: FormData): Promise<{ error?: string; ok?: boolean }> {
  const { profile } = await settings();
  const bpm = Number(form.get("bpm"));
  if (!Number.isFinite(bpm) || bpm < 0 || bpm > 15) return { error: "Raise by 0 to 15 bpm (0 switches it off)." };
  const from = String(form.get("from") ?? ""), until = String(form.get("until") ?? "");
  const iso = /^\d{4}-\d{2}-\d{2}$/;
  if (bpm > 0 && (!iso.test(from) || !iso.test(until))) return { error: "Give both dates." };
  if (bpm > 0 && until < from) return { error: "It has to end on or after the day it starts." };
  await setSetting("profile", { ...profile, heatAdjust: bpm > 0 ? { bpm: Math.round(bpm), from, until } : null });
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function setTheme(theme: "auto" | "light" | "dark") {
  const c = await cookies();
  if (theme === "auto") c.delete("theme");
  else c.set("theme", theme, { maxAge: 365 * 86_400, path: "/", sameSite: "lax" });
  revalidatePath("/", "layout");
}

export async function saveToken(_: unknown, form: FormData): Promise<{ error?: string; ok?: string }> {
  const token = String(form.get("token") ?? "").trim();
  if (token.length < 16) return { error: "That doesn't look like a Runalyze token." };
  try {
    await new Runalyze(token).call("get_calculations");      // test before saving
  } catch (e) {
    return { error: `Runalyze refused it: ${(e as Error).message}` };
  }
  await setRunalyzeToken(token);
  revalidatePath("/settings");
  return { ok: "Saved and tested: Runalyze answered." };
}

export async function testToken(): Promise<{ error?: string; ok?: string }> {
  try {
    const c = await new Runalyze((await runalyzeToken()).token).call<{ effectiveVO2max: number }>("get_calculations");
    return { ok: `Connected: Runalyze answered (VO₂max ${c.effectiveVO2max.toFixed(1)}).` };
  } catch (e) {
    return { error: (e as Error).message };
  }
}

export async function changePassphrase(_: unknown, form: FormData): Promise<{ error?: string; ok?: string }> {
  const current = String(form.get("current") ?? ""), next = String(form.get("next") ?? ""), again = String(form.get("again") ?? "");
  if (!(await checkPassphrase(current))) return { error: "The current passphrase doesn't match." };
  if (next.length < 12) return { error: "Use at least 12 characters." };
  if (next !== again) return { error: "The two new passphrases differ." };
  await setPassphrase(next);
  return { ok: "Changed. Use the new passphrase next time you sign in." };
}

export async function saveTimeZone(form: FormData) {
  const tz = String(form.get("tz") ?? "");
  try { new Intl.DateTimeFormat("en", { timeZone: tz }); } catch { return; }
  await setSetting("tz", tz);
  revalidatePath("/", "layout");
}

/** Take the race course from a run: its elevation, from Runalyze, one height every 100 m. */
export async function setCourse(_: unknown, form: FormData): Promise<{ error?: string; ok?: string }> {
  const id = Number(form.get("run"));
  if (!id) {
    await run("DELETE FROM settings WHERE key='course'");
    revalidatePath("/race");
    return { ok: "Course removed: the plan assumes a flat course." };
  }
  if (process.env.DEMO === "1") return { error: "The demo has no Runalyze account to read a course from." };
  const r = await one<{ id: number; date: string; title: string | null }>("SELECT id, date, title FROM runs WHERE id=?", [id]);
  if (!r) return { error: "That run isn't in the database." };
  try {
    const det = await new Runalyze((await runalyzeToken()).token).call<{ activity?: RDetail } & RDetail>("get_activity_details", {
      activity_id: id, include_streams: true, stream_fields: ["distance", "elevation_original"], max_stream_points: 20000 });
    const a = det.activity ?? det;
    const st = a.streams;
    const points = st?.distance && st.elevation_original ? coursePoints(st.distance, st.elevation_original) : [];
    if (points.length < 10) return { error: "Runalyze has no elevation for that run." };
    const course: Course = { runId: id, title: r.title ?? "Run", date: r.date, points, source: "run" };
    await setSetting("course", course);
  } catch (e) {
    return { error: (e as Error).message };
  }
  revalidatePath("/race");
  return { ok: "Course saved." };
}

/** A course from a GPX file (the official route, say): only its profile is kept, the positions are dropped. */
export async function uploadCourse(_: unknown, form: FormData): Promise<{ error?: string; ok?: string }> {
  const f = form.get("gpx");
  if (!(f instanceof File) || f.size === 0) return { error: "Pick a GPX file first." };
  if (f.size > 900_000) return { error: "That file is over 900 KB: a course GPX is usually far smaller. Simplify it (fewer points) and try again." };
  const g = parseGpx(await f.text());
  if (g.dist.length < 10) return { error: "No track or route points in that file." };
  if (g.withEle < g.dist.length * 0.8) return { error: "That file has no heights for most of its points, so it can't give a profile." };
  const km = g.dist[g.dist.length - 1] / 1000;
  if (km < 1 || km > 60) return { error: `That track is ${km.toFixed(1)} km: not a race course.` };
  const points = coursePoints(g.dist, g.ele);
  const course: Course = { runId: null, title: (g.name ?? f.name.replace(/\.gpx$/i, "")).slice(0, 80), date: null, points, source: "gpx", km: Math.round(km * 100) / 100 };
  await setSetting("course", course);
  revalidatePath("/race");
  return { ok: `Course saved from the file: ${km.toFixed(2)} km, stretched to the race distance.` };
}

export async function saveRaceDay(_: unknown, form: FormData): Promise<{ error?: string; ok?: string }> {
  const gelEvery = Number(form.get("gelEvery"));
  if (!Number.isFinite(gelEvery) || gelEvery < 10 || gelEvery > 90) return { error: "A gel every 10 to 90 minutes" };
  await setSetting("raceday", { gelEvery: Math.round(gelEvery) });
  revalidatePath("/race");
  return { ok: "Saved." };
}
