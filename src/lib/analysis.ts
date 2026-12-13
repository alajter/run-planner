// One run's own analysis, from its 1 Hz streams: where the easy running ends and the strides begin,
// and the easy part's figures. The strides and their walk-backs are a different effort: inside the
// run's totals they stretch the distance, drag the cadence down and make the second half look slow.

export interface Streams { distance?: number[]; time?: number[]; heart_rate?: (number | null)[]; cadence?: (number | null)[];
  latitude?: (number | null)[]; longitude?: (number | null)[] }

export interface Part { km: number; sec: number; pace: number; hr: number | null; cadence: number | null }
export interface Analysis {
  v: number;
  easy: Part & { halves: [number, number] | null; decoupling: number | null } | null;  // null: no late strides
  strides: { n: number; km: number; sec: number; pace: number | null } | null;
  /** Every 100 m: [km at the end of it, seconds it took, mean HR (0 = none), cadence spm (0 = none)]. */
  series?: [number, number, number, number][];
  /** Where each of those steps ended: [latitude, longitude], 5 decimals (about a metre). Absent without GPS. */
  route?: [number, number][];
}

export const ANALYSIS_VERSION = 6;   // 3: the sync also stores the wind; 4: strides found in sparse streams; 5: the route; 6: the place name
const SMOOTH_S = 5;            // speed smoothed over ±5 s of the clock, not ±5 samples: Runalyze sends at most
                               // 1,000 points a run, so an hour's run comes one point every ~4 s
const BURST = 1.35;            // a stride runs ≥35 % faster than the easy running around it
const BURST_MIN_S = 8, BURST_MAX_S = 45;
const SET_GAP_S = 180;         // bursts closer than this belong to one set
const SET_MIN = 3;             // a set is at least 3 strides
const EASY_MIN_S = 15 * 60;    // the easy run before the set is at least 15 minutes …
const LATE_SHARE = 0.6;        // … and the set starts past 60 % of the recording

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const median = (xs: number[]) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/** Cadence as steps a minute: some sources send one leg's count (~80). */
export function spm(c: number | null): number | null {
  if (c == null) return null;
  return c < 120 ? c * 2 : c;
}

function part(t: number[], d: number[], hr: (number | null)[], cad: (number | null)[], i0: number, i1: number): Part {
  const km = (d[i1] - d[i0]) / (d[d.length - 1] > 100 ? 1000 : 1);
  const sec = t[i1] - t[i0];
  const hrs = hr.slice(i0, i1).filter((x): x is number => x != null && x > 0);
  const cads = cad.slice(i0, i1).filter((x): x is number => x != null && x > 0);
  const c = median(cads);
  return { km: round(km, 2), sec, pace: km > 0 ? Math.round(sec / km) : 0, hr: hrs.length ? Math.round(mean(hrs)!) : null,
           cadence: c != null ? Math.round(spm(c)!) : null };
}

const round = (x: number, n = 0) => Math.round(x * 10 ** n) / 10 ** n;

/** The run in 100 m steps, for the run page's charts and splits. */
export function series(s: Streams): [number, number, number, number][] {
  return steps(s).series;
}

/** The same 100 m steps, with the position each one ended at (undefined when the run has no usable GPS). */
export function steps(s: Streams): { series: [number, number, number, number][]; route?: [number, number][] } {
  const t = s.time ?? [], d = s.distance ?? [], hr = s.heart_rate ?? [], cad = s.cadence ?? [];
  const n = Math.min(t.length, d.length);
  if (n < 2) return { series: [] };
  const lat = s.latitude ?? [], lon = s.longitude ?? [];
  const out0: [number, number][] = [];
  let last: [number, number] | null = null;
  const scale = d[n - 1] > 100 ? 1 : 1000;
  const out: [number, number, number, number][] = [];
  let i0 = 0, next = 100;
  for (let i = 1; i < n; i++) {
    const m = (d[i] - d[0]) * scale;
    if (m < next && i < n - 1) continue;
    const hrs = hr.slice(i0, i + 1).filter((x): x is number => x != null && x > 0);
    const cads = cad.slice(i0, i + 1).filter((x): x is number => x != null && x > 0);
    const c = median(cads);
    // GPS can start late or drop out: hold the last good position, and only a nonzero fix counts
    const la = lat[i], lo = lon[i];
    if (la != null && lo != null && (la !== 0 || lo !== 0)) last = [round(la, 5), round(lo, 5)];
    if (m - (d[i0] - d[0]) * scale >= 20) {   // a last stub under 20 m is dropped
      out.push([round(m / 1000, 2), t[i] - t[i0], hrs.length ? Math.round(mean(hrs)!) : 0, c != null ? Math.round(spm(c)!) : 0]);
      out0.push(last ?? [NaN, NaN]);
    }
    i0 = i; next = Math.floor(m / 100) * 100 + 100;
  }
  // a route needs most of its steps placed
  const placed = out0.filter(p => Number.isFinite(p[0])).length;
  const first = out0.find(p => Number.isFinite(p[0]));
  const route = placed >= out.length * 0.8 && out.length >= 3 && first
    ? out0.map(p => (Number.isFinite(p[0]) ? p : first)) : undefined;
  return { series: out, route };
}

export function analyze(s: Streams): Analysis {
  const { series, route } = steps(s);
  return { ...detect(s), series, ...(route ? { route } : {}) };
}

function detect(s: Streams): Analysis {
  const t = s.time ?? [], d = s.distance ?? [], hr = s.heart_rate ?? [], cad = s.cadence ?? [];
  const n = Math.min(t.length, d.length);
  const none: Analysis = { v: ANALYSIS_VERSION, easy: null, strides: null };
  if (n < 300 || t[n - 1] - t[0] < EASY_MIN_S) return none;
  // speed (m/s) per sample, smoothed
  const scale = d[n - 1] > 100 ? 1 : 1000;
  const sp: number[] = new Array(n).fill(0);
  let a = 0, b = 0;
  for (let i = 0; i < n; i++) {
    while (t[a] < t[i] - SMOOTH_S) a++;
    if (b < i) b = i;
    while (b < n - 1 && t[b + 1] <= t[i] + SMOOTH_S) b++;
    // sparse points: at least the neighbours on each side
    const lo = Math.min(a, Math.max(0, i - 1)), hi = Math.max(b, Math.min(n - 1, i + 1));
    const dt = t[hi] - t[lo];
    sp[i] = dt > 0 ? ((d[hi] - d[lo]) * scale) / dt : 0;
  }
  // the easy running's speed: the median of the moving samples in the run's middle stretch
  const base = median(sp.slice(Math.floor(n * 0.1), Math.floor(n * 0.6)).filter(v => v > 1.2));
  if (!base) return none;
  // bursts: stretches clearly faster than the easy speed
  const bursts: [number, number][] = [];
  let start = -1;
  for (let i = 0; i < n; i++) {
    const fast = sp[i] >= base * BURST;
    if (fast && start < 0) start = i;
    if (!fast && start >= 0) {
      const len = t[i - 1] - t[start];
      if (len >= BURST_MIN_S && len <= BURST_MAX_S) bursts.push([start, i - 1]);
      start = -1;
    }
  }
  if (bursts.length < SET_MIN) return none;
  // the last set: walk back from the final burst while the gaps stay short
  let k = bursts.length - 1;
  while (k > 0 && t[bursts[k][0]] - t[bursts[k - 1][1]] <= SET_GAP_S) k--;
  const set = bursts.slice(k);
  if (set.length < SET_MIN) return none;
  // the cut: a few seconds before the first stride's run-up
  let cut = set[0][0];
  while (cut > 0 && t[set[0][0]] - t[cut] < 5) cut--;
  if (t[cut] - t[0] < EASY_MIN_S || cut < n * LATE_SHARE) return none;
  const easy = part(t, d, hr, cad, 0, cut);
  // halves of the easy part by distance: pace and heart rate in each, for fade and drift
  const half = (d[cut] - d[0]) / 2 + d[0];
  let mid = 0;
  while (mid < cut && d[mid] < half) mid++;
  const h1 = part(t, d, hr, cad, 0, mid), h2 = part(t, d, hr, cad, mid, cut);
  let decoupling: number | null = null;
  if (h1.hr && h2.hr && h1.pace && h2.pace) {
    const ef1 = 1 / h1.pace / h1.hr, ef2 = 1 / h2.pace / h2.hr;   // speed per beat
    decoupling = round((100 * (ef1 - ef2)) / ef1, 1);
  }
  const rest = part(t, d, hr, cad, cut, n - 1);
  const fastSec = set.reduce((a, [i, j]) => a + (t[j] - t[i]), 0);
  const fastKm = set.reduce((a, [i, j]) => a + (d[j] - d[i]) / (scale === 1 ? 1000 : 1), 0);
  return {
    v: ANALYSIS_VERSION,
    easy: { ...easy, halves: h1.pace && h2.pace ? [h1.pace, h2.pace] : null, decoupling },
    strides: { n: set.length, km: rest.km, sec: rest.sec, pace: fastKm > 0 ? Math.round(fastSec / fastKm) : null },
  };
}
