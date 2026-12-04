// Where the block stands, in one word: from the runs done against those asked, the km, the load and the
// race prediction. Honest by construction: "Ahead" needs the numbers, and too little data says so.

export type StatusKey = "early" | "ontrack" | "ahead" | "behind" | "ease";
export interface StatusInput {
  week: number;                 // of the plan, 1-based
  sessions: number; done: number;
  pctAsked: number | null;      // km run (no strides) over km asked so far, %
  missedRecent: number;         // runs missed in the last 14 days
  missedLongRecent: boolean;    // a long run among them
  marginS: number | null;       // goal minus prediction: positive is faster than the goal
  acwr: number | null;          // Runalyze's acute:chronic load ratio
  down: boolean;                // this is a down week: less km is the plan, not a shortfall
}
export interface Status { key: StatusKey; word: string; advice: string | null }

export const STATUS_RULES = {
  earlyWeeks: 3, earlySessions: 6,
  behindPct: 80, behindMissed: 3,
  easePct: 115, easeAcwr: 1.3,
  aheadPct: 95, aheadMarginS: 60,
};

export function trainingStatus(x: StatusInput): Status {
  const R = STATUS_RULES;
  if (x.acwr != null && x.acwr > R.easeAcwr || x.pctAsked != null && x.pctAsked > R.easePct)
    return { key: "ease", word: "Ease off", advice: x.acwr != null && x.acwr > R.easeAcwr
      ? `Load is rising faster than fitness (ratio ${x.acwr.toFixed(2)}): keep the next runs easy.`
      : "More km than asked: run the next ones as planned, not longer." };
  if (x.week <= R.earlyWeeks || x.sessions < R.earlySessions)
    return { key: "early", word: "Too early to tell", advice: "A few weeks of runs first: the plan sizes itself from them." };
  if (x.pctAsked != null && x.pctAsked < R.behindPct && !x.down || x.missedRecent >= R.behindMissed || x.missedLongRecent)
    return { key: "behind", word: "Behind", advice: `${x.missedRecent ? `${x.missedRecent} ${x.missedRecent === 1 ? "run" : "runs"} missed in the last two weeks. ` : ""}No need to make up the km: run this week as planned.` };
  if (x.pctAsked != null && x.pctAsked >= R.aheadPct && x.marginS != null && x.marginS >= R.aheadMarginS && x.missedRecent === 0)
    return { key: "ahead", word: "Ahead", advice: "Fitter than the plan expects. Keep the easy days easy." };
  return { key: "ontrack", word: "On track", advice: null };
}
