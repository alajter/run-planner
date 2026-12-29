// Change one day of the plan by hand: `npm run plan-edit -- 2026-12-30 tempo 9 "note" [strides]`,
// `-- 2026-12-31 rest` takes the day's session off, `-- 2026-12-30 clear` gives the day back to the engine.
// `-- no-down 2027-01-03` skips that week's down week.
import { one, run, getSetting, setSetting } from "../src/lib/db";
import { DEFAULT_SETTINGS, type PlanSettings } from "../src/lib/engine/plan";
const KINDS = ["long", "easy", "interval", "tempo", "race", "rest"];
(async () => {
  const [a, b, c, d, e] = process.argv.slice(2);
  if (a === "no-down") {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(b ?? "")) throw new Error("usage: no-down YYYY-MM-DD (the week's first day)");
    const plan = await getSetting<PlanSettings>("plan", DEFAULT_SETTINGS);
    await setSetting("plan", { ...plan, noDown: [...new Set([...(plan.noDown ?? []), b])].sort() });
    console.log("down week skipped for the week of", b);
    return;
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(a ?? "") || !b) throw new Error("usage: <date> <kind|rest|clear> [km] [note] [strides]");
  if (b === "clear") await run("DELETE FROM plan_edit WHERE date=?", [a]);
  else {
    if (!KINDS.includes(b)) throw new Error(`kind is one of ${KINDS.join(", ")} or clear`);
    const km = b === "rest" ? 0 : Number(c);
    if (!Number.isFinite(km) || km < 0 || km > 60) throw new Error("km must be between 0 and 60");
    await run("INSERT OR REPLACE INTO plan_edit (date, kind, km, strides, note) VALUES (?,?,?,?,?)", [a, b, km, e === "strides" ? 1 : 0, d || null]);
  }
  console.log(await one("SELECT * FROM plan_edit WHERE date=?", [a]) ?? "cleared", a);
})();
