// Coloured tile light. One box around the camera is flooded each update: seed, then sweep.
import { TILES, T } from '../data/tiles.js';
import { MAGMA } from './world.js';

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
    const { r, g, b, k, kb } = this;
    const { tiles, walls, liq, liqType, meta } = world, W = world.w, H = world.h;
    for (let j = 0; j < h; j++) {
      const ty = y0 + j;
      for (let i = 0; i < w; i++) {
        const tx = x0 + i, n = j * w + i;
        let lr = boost, lg = boost, lb = boost, dim = 0.92, dimB = 0.92;
        if (tx < 0 || ty < 0 || tx >= W || ty >= H) {
          if (ty < 0) { lr = sky[0]; lg = sky[1]; lb = sky[2]; }
          r[n] = lr; g[n] = lg; b[n] = lb; k[n] = kb[n] = dim; continue;
        }
        const at = ty * W + tx, d = TILES[tiles[at]];
        if (d.solid && !d.clear && !d.door) { dim = dimB = 0.68; }
        else if (!walls[at] && ty < world.horizon) { lr = Math.max(lr, sky[0]); lg = Math.max(lg, sky[1]); lb = Math.max(lb, sky[2]); }
        if (d.light) { lr = Math.max(lr, d.light[0]); lg = Math.max(lg, d.light[1]); lb = Math.max(lb, d.light[2]); }
        else if (d.id === T.trunk_pine && (meta[at] & 3) === 2) { lr = Math.max(lr, 0.62); lg = Math.max(lg, 0.44); lb = Math.max(lb, 0.18); }
        if (liq[at] > 20) {
          if (liqType[at] === MAGMA) { lr = Math.max(lr, 1.05); lg = Math.max(lg, 0.48); lb = Math.max(lb, 0.14); }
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
