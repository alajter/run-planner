// Where a run was, from what Runalyze knows: the activity's title when it names a place (Runalyze titles a
// run by its city until it is renamed) and its route name (the neighbourhood, e.g. "Copacabana").

/** A title that says what kind of run it was, not where. */
const GENERIC = /^(?:(?:outdoor|indoor|treadmill|trail|morning|lunch|afternoon|evening|night)\s+)?(?:running|run|jog|jogging)$/i;

export function place(title: string | null | undefined, route: string | null | undefined): { city: string | null; area: string | null } {
  const t = title?.trim() ?? "", a = route?.trim() ?? "";
  const city = t && !GENERIC.test(t) ? t : null;
  const area = a && a.toLowerCase() !== city?.toLowerCase() ? a : null;
  return { city, area };
}

