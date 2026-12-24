// Seeded randomness and noise. Nothing here touches the DOM, so tests can run it in Node.

export function hashString(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export class RNG {
  constructor(seed) {
    this.s = seed >>> 0 || 1;
  }
  next() {
    let t = (this.s = (this.s + 0x6d2b79f5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  /** Integer in [a, b], both ends included. */
  int(a, b) {
    return a + Math.floor(this.next() * (b - a + 1));
  }
  range(a, b) {
    return a + this.next() * (b - a);
  }
  chance(p) {
    return this.next() < p;
  }
  pick(list) {
    return list[Math.floor(this.next() * list.length)];
  }
  /** entries: [[weight, value], ...] */
  weighted(entries) {
    let total = 0;
    for (const e of entries) total += e[0];
    let r = this.next() * total;
    for (const e of entries) {
      r -= e[0];
      if (r < 0) return e[1];
    }
    return entries[entries.length - 1][1];
  }
  shuffle(list) {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(this.next() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }
}

/** Stable per-coordinate hash in [0, 1). Used for tile variants. */
export function hash2(x, y, s = 0) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(s | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);

export class Noise {
  constructor(seed) {
    const r = new RNG(seed);
    const p = r.shuffle(Array.from({ length: 256 }, (_, i) => i));
    this.p = new Uint8Array(512);
    for (let i = 0; i < 512; i++) this.p[i] = p[i & 255];
  }
  grad(h, x, y) {
    switch (h & 7) {
      case 0: return x + y;
      case 1: return x - y;
      case 2: return -x + y;
      case 3: return -x - y;
      case 4: return 1.414 * x;
      case 5: return -1.414 * x;
      case 6: return 1.414 * y;
      default: return -1.414 * y;
    }
  }
  /** Perlin noise, roughly in [-1, 1]. */
  at(x, y) {
    const xf = Math.floor(x), yf = Math.floor(y);
    const X = xf & 255, Y = yf & 255;
    x -= xf; y -= yf;
    const u = fade(x), v = fade(y), p = this.p;
    const a = p[X] + Y, b = p[X + 1] + Y;
    const x1 = this.grad(p[a], x, y) * (1 - u) + this.grad(p[b], x - 1, y) * u;
    const x2 = this.grad(p[a + 1], x, y - 1) * (1 - u) + this.grad(p[b + 1], x - 1, y - 1) * u;
    return x1 * (1 - v) + x2 * v;
  }
  fbm(x, y, oct = 4) {
    let s = 0, a = 0.5, f = 1;
    for (let i = 0; i < oct; i++) {
      s += this.at(x * f, y * f) * a;
      a *= 0.5; f *= 2;
    }
    return s;
  }
}

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const TAU = Math.PI * 2;
