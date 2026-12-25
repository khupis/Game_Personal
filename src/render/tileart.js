// Builds the tile atlases: seamless ground textures, sixteen edge shapes per block, walls and turf.
import { Px, rgba, mix } from '../core/px.js';
import { hash2, clamp } from '../core/rng.js';
import { TILES, WALLS } from '../data/tiles.js';
import { R } from '../data/palette.js';

const N = 64; // texture period in pixels, four tiles
const wrap = (v) => ((v % N) + N) % N;

function cells(seed, count) {
  const pts = [];
  for (let i = 0; i < count; i++) pts.push([hash2(i, 1, seed) * N, hash2(i, 2, seed) * N, hash2(i, 3, seed)]);
  return (x, y, sx = 1, sy = 1) => {
    let a = 1e9, b = 1e9, id = 0;
    for (let i = 0; i < pts.length; i++) {
      let dx = Math.abs(x - pts[i][0]), dy = Math.abs(y - pts[i][1]);
      if (dx > N / 2) dx = N - dx;
      if (dy > N / 2) dy = N - dy;
      const d = Math.hypot(dx * sx, dy * sy);
      if (d < a) { b = a; a = d; id = i; } else if (d < b) b = d;
    }
    return [a, b - a, pts[id][2], x - pts[id][0], y - pts[id][1]];
  };
}
function smooth(seed, step) {
  const n = N / step;
  return (x, y) => {
    const gx = x / step, gy = y / step, x0 = Math.floor(gx), y0 = Math.floor(gy);
    let fx = gx - x0, fy = gy - y0;
    fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    const v = (i, j) => hash2(((x0 + i) % n + n) % n, ((y0 + j) % n + n) % n, seed);
    return (v(0, 0) * (1 - fx) + v(1, 0) * fx) * (1 - fy) + (v(0, 1) * (1 - fx) + v(1, 1) * fx) * fy;
  };
}

/** Returns a N x N array of ramp indices (0..4), fractional values dithered. */
function texture(style, seed) {
  const out = new Uint8Array(N * N);
  const s8 = smooth(seed, 8), s16 = smooth(seed + 9, 16), s4 = smooth(seed + 5, 4);
  const vor = cells(seed, 44), big = cells(seed + 3, 20);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let v = 2;
    const h = hash2(x, y, seed), dith = ((x + y) & 1) * 0.22 - 0.11;
    if (style === 'soil') {
      v = 1.45 + s8(x, y) * 1.1 + s16(x, y) * 0.5 + dith;
      const [a, , r] = vor(x, y);
      if (r > 0.66 && a < 1.9) v = a < 1.1 ? 3.2 : 2.6;
      if (h > 0.972) v = 0.9;
    } else if (style === 'rock') {
      const [, e, r, dx, dy] = big(x, y, 0.8, 1.15);
      v = 1.95 + r * 0.32 - clamp((dx + dy * 1.4) * 0.05, -0.55, 0.55) + s4(x, y) * 0.5 + dith * 0.8;
      if (e < 1.15) v = 0.75;
      else if (e < 2.4 && dy < 0) v += 0.6;
    } else if (style === 'strata') {
      const wob = Math.sin((x / N) * Math.PI * 2) * 2 + s8(x, y) * 3;
      const band = wrap(Math.floor(y + wob)) % 9;
      v = band === 0 ? 0.9 : band < 3 ? 2.9 : 2.1 + dith + (h > 0.95 ? 0.8 : 0);
    } else if (style === 'grain') {
      v = 2.5 + s8(x, y) * 1.1 + dith + (h > 0.93 ? 0.9 : h < 0.05 ? -1 : 0);
    } else if (style === 'ice') {
      const d = wrap(x + y * 2 + Math.floor(s8(x, y) * 6)) % 21;
      v = 2 + s16(x, y) * 0.9 + (d < 2 ? 1.6 : d === 9 ? 0.9 : 0) + dith * 0.6;
      if (big(x, y)[1] < 0.8) v = 3.3;
    } else if (style === 'cloud') {
      const [a, e, r] = vor(x, y);
      v = 3.6 - a * 0.22 + r * 0.4 + dith - (e < 1 ? 0.5 : 0);
    } else if (style === 'plank') {
      const row = y >> 3, off = (row * 13) % 32, seam = wrap(x + off) % 32;
      v = 2 + hash2(row, (wrap(x + off) / 32) | 0, seed) * 0.8 + (hash2((x / 5) | 0, y, seed) > 0.7 ? -0.55 : 0);
      if (y % 8 === 7) v = 0.8; else if (y % 8 === 0) v += 0.7;
      if (seam === 0) v = 0.8;
      if ((seam === 2 || seam === 30) && y % 8 === 3) v = 0.6;
    } else if (style === 'brick') {
      const row = y >> 3, bx = wrap(x + (row & 1 ? 8 : 0));
      v = 1.9 + hash2(row, bx >> 4, seed) * 0.9 + (h > 0.92 ? -0.5 : 0);
      if (y % 8 === 7 || bx % 16 === 15) v = 0.7;
      else if (y % 8 === 0 || bx % 16 === 0) v += 0.8;
    } else if (style === 'glass') {
      v = (x + y) % 16 < 2 ? 4 : (x + y) % 16 === 5 ? 3.4 : 2.4;
    }
    out[y * N + x] = Math.max(0, Math.min(4, Math.floor(v + 0.1)));
  }
  return out;
}

const NUGGETS = [
  ['..##....', '.#oo#...', '#oOo#.##', '#ooo##o#', '.###.#o#', '.....##.'],
  ['...##...', '..#oo#..', '.#oOOo#.', '.#oooo#.', '..####..', '........'],
  ['.##.....', '#oO#.##.', '#oo##oO#', '.##.#oo#', '.....##.', '........'],
];

const CELL = 16;
/** Atlas: 16 edge masks across, 16 texture positions down. Mask bits N1 E2 S4 W8 mean "exposed". */
function blockAtlas(tex, ramp, { ore = null, clear = false, dim = 0, soft = true, seed = 1 } = {}) {
  const px = new Px(CELL * 16, CELL * 16);
  const pal = ramp.map((c) => (dim ? mix(c, '#0f0a18', dim) : c));
  const line = mix(pal[0], '#0a0712', 0.55);
  const orePal = ore && ore.map((c) => c);
  for (let m = 0; m < 16; m++) for (let p = 0; p < 16; p++) {
    const ox = m * CELL, oy = p * CELL, tx = (p & 3) * 16, ty = (p >> 2) * 16;
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      let v = tex[(ty + y) * N + tx + x];
      const dn = m & 1 ? y : 99, de = m & 2 ? 15 - x : 99, ds = m & 4 ? 15 - y : 99, dw = m & 8 ? x : 99;
      // rounded corners
      const cut = Math.min(dn + dw, dn + de, ds + dw, ds + de);
      if (soft && cut < 2) continue;
      const edge = Math.min(dn, de, ds, dw);
      let c;
      if (edge === 0 || (soft && cut === 2)) c = line;
      else {
        if (edge === 1) v = dn === 1 || dw === 1 ? Math.min(4, v + 1) : Math.max(0, v - 1);
        else if (edge === 2 && (ds === 2 || de === 2)) v = Math.max(0, v - 1);
        c = pal[v];
      }
      const a = clear && edge > 1 ? (v >= 4 ? 150 : 60) : 255;
      px.set(ox + x, oy + y, c, a);
    }
    if (ore) {
      const art = NUGGETS[p % 3], sx = 1 + Math.floor(hash2(p, 1, seed) * 6), sy = 2 + Math.floor(hash2(p, 2, seed) * 6);
      px.art(ox + sx, oy + sy, art, { '#': orePal[0], o: orePal[2], O: orePal[4] });
      const s2x = (sx + 8) % 12, s2y = (sy + 7) % 12;
      px.art(ox + s2x, oy + s2y, ['.##.', '#oO#', '#oo#', '.##.'], { '#': orePal[0], o: orePal[3], O: orePal[4] });
    }
  }
  return px.canvas();
}

/** Turf: four sides, four variants. 16 wide by 22 tall so blades can poke out of the top. */
function turfAtlas(ramp, seed) {
  const px = new Px(CELL * 4, 22 * 4);
  for (let v = 0; v < 4; v++) {
    for (let x = 0; x < 16; x++) {
      const n = hash2(x + v * 16, 1, seed), depth = 3 + Math.floor(n * 3) + (x % 5 === v ? 2 : 0);
      const blade = n > 0.72 ? 2 : n > 0.4 ? 1 : 0;
      for (let y = -blade; y < depth; y++) {
        const k = y < 0 ? 3 : y === 0 ? 4 : y === 1 ? 3 : y === depth - 1 ? 0 : y > 3 ? 1 : 2;
        px.set(x, v * 22 + 6 + y, ramp[k]);
      }
      px.set(x, v * 22 + 6 + depth, ramp[0], 120);
      // underside fringe
      const hang = 2 + Math.floor(hash2(x, v, seed + 5) * 3);
      for (let y = 0; y < hang; y++) px.set(32 + x, v * 22 + 6 + 15 - y, ramp[y === hang - 1 ? 2 : 1]);
    }
    for (let y = 0; y < 16; y++) {
      const depth = 2 + Math.floor(hash2(y, v, seed + 2) * 3);
      for (let x = 0; x < depth; x++) {
        px.set(16 + 15 - x, v * 22 + 6 + y, ramp[x === 0 ? 3 : x === depth - 1 ? 1 : 2]);
        px.set(48 + x, v * 22 + 6 + y, ramp[x === 0 ? 3 : x === depth - 1 ? 1 : 2]);
      }
    }
  }
  return px.canvas();
}

export const tileAtlas = [];
export const wallAtlas = [];
export const turfs = [];
export const shade = [];       // soft shadow cast on walls by neighbouring blocks: N E S W

export function buildTileArt() {
  const tex = {};
  const get = (style, seed) => (tex[style + seed] ??= texture(style, seed));
  for (const t of TILES) {
    if (!t.tex) continue;
    const isOre = t.tex.style === 'ore';
    const baseStyle = isOre ? (t.tex.ramp === R.loam ? 'soil' : 'rock') : t.tex.style;
    const soft = !['brick', 'plank', 'glass'].includes(baseStyle);
    tileAtlas[t.id] = blockAtlas(get(baseStyle, 7), t.tex.ramp, { ore: isOre ? t.tex.ore : null, clear: t.clear, soft, seed: t.id });
    if (t.turf) turfs[t.id] = turfAtlas(t.turf, t.id);
  }
  for (const w of WALLS) {
    if (w.id) wallAtlas[w.id] = blockAtlas(get(w.style, 7), w.ramp, { dim: w.natural ? 0.62 : 0.46, clear: w.clear, soft: w.natural, seed: 3 });
  }
  for (let d = 0; d < 4; d++) {
    const p = new Px(16, 16);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const k = [y, 15 - x, 15 - y, x][d];
      if (k < 7) p.set(x, y, '#08050f', Math.round(130 * (1 - k / 7) ** 1.3));
    }
    shade.push(p.canvas());
  }
}
