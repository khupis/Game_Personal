// Coloured tile light. One box around the camera is flooded each update: seed, then sweep.
import { TILES, T } from '../data/tiles.js';
import { MAGMA } from './world.js';

// The tile facts this loop needs, laid flat. It runs for every tile on screen, every frame.
let KIND = new Uint8Array(0), LR, LG, LB; // kind: 1 blocks light, 2 gives light
function table() {
  const n = TILES.length; KIND = new Uint8Array(n); LR = new Float64Array(n); LG = new Float64Array(n); LB = new Float64Array(n);
  TILES.forEach((d, i) => { KIND[i] = (d.solid && !d.clear && !d.door ? 1 : 0) | (d.light ? 2 : 0); if (d.light) [LR[i], LG[i], LB[i]] = d.light; });
}

export class Light {
  constructor() { this.x = 0; this.y = 0; this.w = 0; this.h = 0; this.r = this.g = this.b = new Float32Array(0); }
  resize(w, h) {
    this.w = w; this.h = h;
    const n = w * h;
    this.r = new Float32Array(n); this.g = new Float32Array(n); this.b = new Float32Array(n);
    this.k = new Float32Array(n); this.kb = new Float32Array(n);
  }
  /** sky: [r, g, b] daylight. sources: [{ x, y, c: [r, g, b] }] in tiles. */
  update(world, x0, y0, w, h, sky, sources, boost = 0) {
    if (w !== this.w || h !== this.h) this.resize(w, h);
    this.x = x0; this.y = y0;
    const { r, g, b, k, kb } = this, { tiles, walls, liq, liqType, meta } = world, W = world.w, H = world.h, horizon = world.horizon;
    const s0 = Math.max(boost, sky[0]), s1 = Math.max(boost, sky[1]), s2 = Math.max(boost, sky[2]), pine = T.trunk_pine;
    if (KIND.length !== TILES.length) table();
    for (let j = 0, n = 0; j < h; j++) {
      const ty = y0 + j, row = ty * W;
      for (let i = 0; i < w; i++, n++) {
        const tx = x0 + i;
        if (tx < 0 || ty < 0 || tx >= W || ty >= H) {
          const up = ty < 0; r[n] = up ? sky[0] : boost; g[n] = up ? sky[1] : boost; b[n] = up ? sky[2] : boost; k[n] = kb[n] = 0.92; continue;
        }
        const at = row + tx, id = tiles[at], kind = KIND[id];
        let lr = boost, lg = boost, lb = boost, dim = 0.92, dimB = 0.92;
        if (kind & 1) dim = dimB = 0.68;
        else if (!walls[at] && ty < horizon) { lr = s0; lg = s1; lb = s2; }
        if (kind & 2) { if (LR[id] > lr) lr = LR[id]; if (LG[id] > lg) lg = LG[id]; if (LB[id] > lb) lb = LB[id]; }
        else if (id === pine && (meta[at] & 3) === 2) { if (lr < 0.62) lr = 0.62; if (lg < 0.44) lg = 0.44; if (lb < 0.18) lb = 0.18; }
        if (liq[at] > 20) {
          if (liqType[at] === MAGMA) { if (lr < 1.05) lr = 1.05; if (lg < 0.48) lg = 0.48; if (lb < 0.14) lb = 0.14; }
          else { dim = 0.85; dimB = 0.9; }
        }
        r[n] = lr; g[n] = lg; b[n] = lb; k[n] = dim; kb[n] = dimB;
      }
    }
    for (const s of sources) {
      const i = Math.floor(s.x) - x0, j = Math.floor(s.y) - y0;
      if (i < 0 || j < 0 || i >= w || j >= h) continue;
      const n = j * w + i;
      r[n] = Math.max(r[n], s.c[0]); g[n] = Math.max(g[n], s.c[1]); b[n] = Math.max(b[n], s.c[2]);
    }
    for (let pass = 0; pass < 2; pass++) { this.sweep(r, k); this.sweep(g, k); this.sweep(b, kb); }
  }
  sweep(a, k) {
    const { w, h } = this;
    for (let j = 0; j < h; j++) {
      let c = 0, n = j * w;
      for (let i = 0; i < w; i++, n++) { c *= k[n]; if (a[n] > c) c = a[n]; else a[n] = c; }
      c = 0; n = j * w + w - 1;
      for (let i = 0; i < w; i++, n--) { c *= k[n]; if (a[n] > c) c = a[n]; else a[n] = c; }
    }
    for (let i = 0; i < w; i++) {
      let c = 0, n = i;
      for (let j = 0; j < h; j++, n += w) { c *= k[n]; if (a[n] > c) c = a[n]; else a[n] = c; }
      c = 0; n = (h - 1) * w + i;
      for (let j = 0; j < h; j++, n -= w) { c *= k[n]; if (a[n] > c) c = a[n]; else a[n] = c; }
    }
  }
  /** Brightness 0..1 at a tile, or null outside the lit box. */
  at(tx, ty) {
    const i = Math.floor(tx) - this.x, j = Math.floor(ty) - this.y;
    if (i < 0 || j < 0 || i >= this.w || j >= this.h) return null;
    const n = j * this.w + i;
    return Math.min(1, Math.max(this.r[n], this.g[n], this.b[n]));
  }
}
