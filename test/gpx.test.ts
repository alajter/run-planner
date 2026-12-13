import { describe, expect, it } from "vitest";
import { metres, parseGpx } from "../src/lib/engine/gpx";
import { coursePoints } from "../src/lib/engine/race";

// a made-up straight track north along a meridian: 0.009° of latitude is about 1 km
const track = (n: number, ele: (i: number) => number | null, tag = "trkpt") =>
  `<?xml version="1.0"?><gpx><metadata><name><![CDATA[Made-up course]]></name></metadata><trk><trkseg>${
    [...Array(n)].map((_, i) => `<${tag} lat="${(32 + i * 0.0009).toFixed(5)}" lon="34.8">${ele(i) == null ? "" : `<ele>${ele(i)}</ele>`}</${tag}>`).join("")
  }</trkseg></trk></gpx>`;

describe("GPX course", () => {
  it("measures distance along the track", () => {
    expect(metres({ lat: 32, lon: 34.8 }, { lat: 32.009, lon: 34.8 })).toBeCloseTo(1000.8, 0);
    const g = parseGpx(track(101, () => 10));
    expect(g.name).toBe("Made-up course");
    expect(g.dist.at(-1)! / 1000).toBeCloseTo(10, 1);
    expect(g.withEle).toBe(101);
  });
  it("reads a route when there is no track, and points without a height", () => {
    const g = parseGpx(track(20, i => (i % 2 ? null : 5), "rtept"));
    expect(g.dist.length).toBe(20);
    expect(g.withEle).toBe(10);
  });
  it("gives the same kind of profile as a run: a 20 m hill at km 5", () => {
    const g = parseGpx(track(101, i => (i >= 50 && i <= 60 ? 10 + (i - 50) * 2 : i > 60 ? 30 : 10)));
    const pts = coursePoints(g.dist, g.ele);
    expect(pts[0].km).toBe(0);
    const at = (km: number) => pts.reduce((a, b) => (Math.abs(b.km - km) < Math.abs(a.km - km) ? b : a)).ele;
    expect(at(4)).toBeCloseTo(10, 0);
    expect(at(7)).toBeCloseTo(30, 0);
  });
});
