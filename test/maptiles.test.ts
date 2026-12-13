import { describe, expect, it } from "vitest";
import { fitTiles, tileUrl } from "../src/lib/engine/maptiles";
import { place } from "../src/lib/engine/place";

// a made-up 1 km stretch of a street grid (Central Park's south edge)
const walk: [number, number][] = [[40.7646, -73.9731], [40.7650, -73.9720], [40.7655, -73.9709], [40.7660, -73.9698]];

describe("fitTiles", () => {
  const W = 360, H = 270, f = fitTiles(walk, W, H, 28);
  it("zooms in as far as the route fits, with a margin", () => {
    expect(f.z).toBeGreaterThanOrEqual(15);
    for (const p of walk) {
      const [x, y] = f.at(p[0], p[1]);
      expect(x).toBeGreaterThanOrEqual(28 - 1); expect(x).toBeLessThanOrEqual(W - 28 + 1);
      expect(y).toBeGreaterThanOrEqual(28 - 1); expect(y).toBeLessThanOrEqual(H - 28 + 1);
    }
    expect(fitTiles(walk, W, H, 28).z).toBe(f.z);
  });
  it("covers the whole view with tiles", () => {
    const xs = f.tiles.map(t => t.px), ys = f.tiles.map(t => t.py);
    expect(Math.min(...xs)).toBeLessThanOrEqual(0); expect(Math.max(...xs) + 256).toBeGreaterThanOrEqual(W);
    expect(Math.min(...ys)).toBeLessThanOrEqual(0); expect(Math.max(...ys) + 256).toBeGreaterThanOrEqual(H);
  });
  it("names tiles the way OpenStreetMap does", () => expect(tileUrl(f.z, f.tiles[0])).toMatch(/^https:\/\/tile\.openstreetmap\.org\/\d+\/\d+\/\d+\.png$/));
  it("a one-point route still gets a map, at the closest zoom", () => expect(fitTiles([walk[0], walk[0]], W, H, 28).z).toBe(17));
  it("a long route zooms out", () => expect(fitTiles([[40.7, -74], [41.5, -73]], W, H, 28).z).toBeLessThan(11));
});

describe("place", () => {
  it("a city title is the city, the route name the area", () =>
    expect(place("Rio de Janeiro", "Copacabana")).toEqual({ city: "Rio de Janeiro", area: "Copacabana" }));
  it("a generic title gives no city", () =>
    expect(place("Outdoor Running", "Lev Tel Aviv")).toEqual({ city: null, area: "Lev Tel Aviv" }));
  it("the same name twice is said once", () => expect(place("Tel Aviv-Yafo", "tel aviv-yafo")).toEqual({ city: "Tel Aviv-Yafo", area: null }));
  it("nothing known", () => expect(place("Indoor Running", null)).toEqual({ city: null, area: null }));
});
