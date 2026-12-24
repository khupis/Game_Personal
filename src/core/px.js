// A tiny pixel-art toolkit. Sprites are painted into a Uint32 buffer, shaded, outlined, then
// turned into canvases. Colours are '#rrggbb' strings or null for transparent.
const cache = new Map();
export function rgba(c, a = 255) {
  if (!c) return 0;
  const k = c + a;
  let v = cache.get(k);
  if (v === undefined) {
    const n = parseInt(c.slice(1), 16);
    v = ((a << 24) | ((n & 255) << 16) | (((n >> 8) & 255) << 8) | (n >> 16)) >>> 0;
    cache.set(k, v);
  }
  return v;
}
export const hexToRgb = (c) => { const n = parseInt(c.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
export function mix(a, b, t) {
  const A = hexToRgb(a), B = hexToRgb(b);
  return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join('');
}

export class Px {
  constructor(w, h) {
    this.w = w; this.h = h;
    this.d = new Uint32Array(w * h);
  }
  set(x, y, c, a = 255) {
    x |= 0; y |= 0;
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return this;
    this.d[y * this.w + x] = c === null ? 0 : rgba(c, a);
    return this;
  }
  get(x, y) { return x < 0 || y < 0 || x >= this.w || y >= this.h ? 0 : this.d[y * this.w + x]; }
  rect(x, y, w, h, c, a) {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c, a);
    return this;
  }
  line(x0, y0, x1, y1, c, t = 1) {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1), o = (t - 1) / 2;
    for (let i = 0; i <= n; i++) {
      const x = Math.round(x0 + ((x1 - x0) * i) / n - o), y = Math.round(y0 + ((y1 - y0) * i) / n - o);
      for (let a = 0; a < t; a++) for (let b = 0; b < t; b++) this.set(x + a, y + b, c);
    }
    return this;
  }
  /** Filled ellipse. With a ramp, shades it as a ball lit from the upper left. */
  ball(cx, cy, rx, ry, ramp, lift = 0) {
    for (let y = Math.floor(cy - ry); y <= cy + ry; y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
      const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry;
      if (dx * dx + dy * dy > 1) continue;
      if (ramp === null || typeof ramp === 'string') { this.set(x, y, ramp); continue; }
      const l = 0.55 - dx * 0.35 - dy * 0.55 + lift + ((x + y) & 1 ? 0.04 : -0.04);
      this.set(x, y, ramp[Math.max(0, Math.min(4, Math.floor(l * 4 + 0.4)))]);
    }
    return this;
  }
  /** Filled polygon. */
  poly(pts, c) {
    let y0 = 1e9, y1 = -1e9;
    for (const p of pts) { y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
    for (let y = Math.floor(y0); y <= y1; y++) {
      const xs = [], Y = y + 0.5;
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i], b = pts[(i + 1) % pts.length];
        if ((a[1] <= Y && b[1] > Y) || (b[1] <= Y && a[1] > Y)) xs.push(a[0] + ((Y - a[1]) / (b[1] - a[1])) * (b[0] - a[0]));
      }
      xs.sort((p, q) => p - q);
      for (let i = 0; i + 1 < xs.length; i += 2) for (let x = Math.round(xs[i]); x < Math.round(xs[i + 1]); x++) {
        this.set(x, y, typeof c === 'function' ? c(x, y) : c);
      }
    }
    return this;
  }
  /** Repaint opaque pixels. fn(x, y) returns a colour or undefined to keep. */
  tint(fn) {
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      if (!this.get(x, y)) continue;
      const c = fn(x, y);
      if (c !== undefined) this.set(x, y, c);
    }
    return this;
  }
  /** One-pixel outline around everything drawn so far. */
  outline(c = '#120c1a', a = 255) {
    const src = this.d.slice(), at = (x, y) => (x < 0 || y < 0 || x >= this.w || y >= this.h ? 0 : src[y * this.w + x]);
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      if (at(x, y)) continue;
      if (at(x - 1, y) || at(x + 1, y) || at(x, y - 1) || at(x, y + 1)) this.set(x, y, c, a);
    }
    return this;
  }
  /** Copy another sprite in. */
  stamp(o, dx, dy, flip = false) {
    for (let y = 0; y < o.h; y++) for (let x = 0; x < o.w; x++) {
      const v = o.get(flip ? o.w - 1 - x : x, y);
      if (v && dx + x >= 0 && dy + y >= 0 && dx + x < this.w && dy + y < this.h) this.d[(dy + y) * this.w + dx + x] = v;
    }
    return this;
  }
  /** Rows of characters mapped through a legend. Space and '.' are transparent. */
  art(x, y, rows, legend) {
    rows.forEach((row, j) => { for (let i = 0; i < row.length; i++) if (legend[row[i]]) this.set(x + i, y + j, legend[row[i]]); });
    return this;
  }
  flip() {
    const o = new Px(this.w, this.h);
    return o.stamp(this, 0, 0, true);
  }
  canvas() {
    const c = document.createElement('canvas');
    c.width = this.w; c.height = this.h;
    this.blit(c.getContext('2d'), 0, 0);
    return c;
  }
  blit(ctx, x, y) {
    ctx.putImageData(new ImageData(new Uint8ClampedArray(this.d.buffer.slice(0)), this.w, this.h), x, y);
  }
}
