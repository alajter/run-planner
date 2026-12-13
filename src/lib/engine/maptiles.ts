// Where a route falls on a slippy map: pick the zoom that fits it, list the 256 px tiles that cover the view,
// and project each point onto it. Web Mercator, the scheme OpenStreetMap's tiles use. No fetching here.

const TILE = 256, MAX_Z = 17, MIN_Z = 3;

/** World position in tile units (0..1 across the whole map) for a latitude and longitude. */
const unit = (lat: number, lon: number): [number, number] => {
  const s = Math.sin((Math.max(-85.05, Math.min(85.05, lat)) * Math.PI) / 180);
  return [(lon + 180) / 360, 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)];
};

export interface Tile { x: number; y: number; px: number; py: number }
export interface Fit { z: number; tiles: Tile[]; at: (lat: number, lon: number) => [number, number] }

/** A W×H view that holds every point with `pad` px around it, at the closest zoom that still fits. */
export function fitTiles(pts: [number, number][], W: number, H: number, pad: number): Fit {
  const u = pts.map(p => unit(p[0], p[1]));
  const x0 = Math.min(...u.map(p => p[0])), x1 = Math.max(...u.map(p => p[0]));
  const y0 = Math.min(...u.map(p => p[1])), y1 = Math.max(...u.map(p => p[1]));
  let z = MAX_Z;
  while (z > MIN_Z && ((x1 - x0) * TILE * 2 ** z > W - 2 * pad || (y1 - y0) * TILE * 2 ** z > H - 2 * pad)) z--;
  const n = 2 ** z, size = TILE * n;
  const ox = ((x0 + x1) / 2) * size - W / 2, oy = ((y0 + y1) / 2) * size - H / 2;   // the view's top-left, in world px
  const tiles: Tile[] = [];
  for (let ty = Math.floor(oy / TILE); ty <= Math.floor((oy + H - 1) / TILE); ty++) {
    if (ty < 0 || ty >= n) continue;
    for (let tx = Math.floor(ox / TILE); tx <= Math.floor((ox + W - 1) / TILE); tx++)
      tiles.push({ x: ((tx % n) + n) % n, y: ty, px: tx * TILE - ox, py: ty * TILE - oy });
  }
  return { z, tiles, at: (lat, lon) => { const p = unit(lat, lon); return [p[0] * size - ox, p[1] * size - oy]; } };
}

export const tileUrl = (z: number, t: Tile) => `https://tile.openstreetmap.org/${z}/${t.x}/${t.y}.png`;
