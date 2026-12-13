// A course from a GPX file: the track's points in order, their distance along the way and their height.
// Only the profile leaves this file: the positions are read to measure distance and then dropped.

export interface GpxTrack { name: string | null; dist: number[]; ele: (number | null)[]; withEle: number }

const R = 6_371_000;   // mean Earth radius, m
const rad = (x: number) => (x * Math.PI) / 180;
/** Great-circle distance in metres (haversine). */
export function metres(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const dLat = rad(b.lat - a.lat), dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

const attr = (tag: string, name: string) => {
  const m = tag.match(new RegExp(`\\b${name}\\s*=\\s*["']([^"']+)["']`));
  return m ? Number(m[1]) : NaN;
};

/** Reads the track points (trkpt), or a route's points (rtept) when there is no track. Distances in metres. */
export function parseGpx(xml: string): GpxTrack {
  const pick = (tag: "trkpt" | "rtept") =>
    [...xml.matchAll(new RegExp(`<${tag}\\b([^>]*?)(?:/>|>([\\s\\S]*?)</${tag}>)`, "g"))];
  let found = pick("trkpt");
  if (!found.length) found = pick("rtept");
  const pts = found.map(m => {
    const e = m[2]?.match(/<ele>\s*([-\d.eE+]+)\s*<\/ele>/);
    return { lat: attr(m[1], "lat"), lon: attr(m[1], "lon"), ele: e ? Number(e[1]) : null };
  }).filter(p => Number.isFinite(p.lat) && Number.isFinite(p.lon));
  const name = xml.match(/<name>\s*(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?\s*<\/name>/)?.[1]?.trim() || null;
  const dist: number[] = [];
  let d = 0;
  pts.forEach((p, i) => { if (i) d += metres(pts[i - 1], p); dist.push(d); });
  const ele = pts.map(p => (p.ele != null && Number.isFinite(p.ele) ? p.ele : null));
  return { name, dist, ele, withEle: ele.filter(x => x != null).length };
}
