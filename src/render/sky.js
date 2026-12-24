// Sky, broken sun, stars and parallax hills. The sun visibly mends as shards are returned.
import { hash2, Noise, lerp, clamp } from '../core/rng.js';
import { mix } from '../core/px.js';

// Each palette: [top, middle, horizon]. Index by how many shards are home, so the world brightens as you win.
const DAY = [['#3d3a68', '#8b6f98', '#e2a894'], ['#3e4a80', '#8f86b4', '#f0b89a'], ['#3f6196', '#8fa6c8', '#f6cba6'], ['#3f7db0', '#93c4d8', '#fbe0b4'], ['#3b95c8', '#8fdaea', '#fff0c4']];
const DUSK = ['#2c2350', '#8a4468', '#f08a5a'], NIGHT = ['#0b0a1e', '#17173a', '#2b2850'], HUSH = ['#070510', '#160d26', '#33203f'];
const blend = (a, b, t) => a.map((c, i) => mix(c, b[i], t));

/** t: 0..1 through the day, 0 = dawn, 0.62 = nightfall. */
export function skyState(t, shards, hush = 0) {
  const day = DAY[shards];
  let pal, light;
  const full = 0.66 + shards * 0.1;
  if (t < 0.06) { pal = blend(DUSK, day, t / 0.06); light = lerp(0.42, full, t / 0.06); }
  else if (t < 0.54) { pal = day; light = full; }
  else if (t < 0.62) { const k = (t - 0.54) / 0.08; pal = blend(day, DUSK, k); light = lerp(full, 0.42, k); }
  else if (t < 0.68) { const k = (t - 0.62) / 0.06; pal = blend(DUSK, NIGHT, k); light = lerp(0.42, 0.12, k); }
  else if (t < 0.94) { pal = NIGHT; light = 0.12; }
  else { const k = (t - 0.94) / 0.06; pal = blend(NIGHT, DUSK, k); light = lerp(0.12, 0.42, k); }
  if (hush) { pal = blend(pal, HUSH, 0.8 * hush); light *= 1 - 0.55 * hush; }
  const night = t >= 0.66 && t < 0.95;
  const warm = t < 0.1 || (t > 0.5 && t < 0.66);
  const c = night ? [light * 0.72, light * 0.8, light * 1.35] : warm ? [light * 1.08, light * 0.88, light * 0.82] : [light, light * 0.97, light * 0.96];
  return { pal, light: c, level: light, night };
}

const HILLS = {
  fern: [['#5f5b86', '#4a4c74', '#2f4a5c'], 1], salt: [['#a98aa4', '#c39aa6', '#d6b2b0'], 0.55],
  rime: [['#7f94b4', '#6b84a6', '#567294'], 1.3], ember: [['#6a4a5e', '#523a48', '#382a34'], 1.1],
};

export class Sky {
  constructor(seed) { this.n = new Noise(seed + 77); this.tint = {}; this.cache = new Map(); }

  draw(g, W, H, cam, game) {
    const s = game.sky, k = game.world, horizonY = (k.surface[clamp((cam.x + W / 2) >> 4, 0, k.w - 1)] * 16 - cam.y);
    const grd = g.createLinearGradient(0, 0, 0, H);
    grd.addColorStop(0, s.pal[0]); grd.addColorStop(0.55, s.pal[1]); grd.addColorStop(1, s.pal[2]);
    g.fillStyle = grd; g.fillRect(0, 0, W, H);
    const t = game.time;
    if (s.night || t > 0.62 || t < 0.04) {
      const a = clamp(t > 0.9 ? (1 - t) * 10 : (t - 0.6) * 12, 0, 1) * (1 - game.hush * 0.8);
      for (let i = 0; i < 90; i++) {
        const x = (hash2(i, 1, 5) * W * 1.4 - cam.x * 0.01) % W, y = hash2(i, 2, 5) * H * 0.75, tw = 0.45 + 0.55 * Math.sin(game.tick * 0.03 + i * 2.1);
        g.globalAlpha = a * tw * (0.4 + hash2(i, 3, 5) * 0.6);
        g.fillStyle = i % 7 ? '#cfd6ff' : '#ffdca8';
        g.fillRect((x + W) % W | 0, y | 0, i % 11 ? 1 : 2, i % 11 ? 1 : 2);
      }
      g.globalAlpha = 1;
    }
    this.sun(g, W, H, game);
    // three ridges, coloured by the biome in view
    const biome = k.biomeAt((cam.x + W / 2) / 16).key, [cols, rough] = HILLS[biome];
    for (let l = 0; l < 3; l++) {
      const par = 0.08 + l * 0.12, off = cam.x * par, base = clamp(horizonY * (0.25 + l * 0.13) + H * (0.36 + l * 0.08), H * 0.3, H * 1.5);
      if (base > H + 60) continue;
      const key = biome + l;
      this.tint[key] = mix(cols[l], s.pal[l === 0 ? 1 : 0], clamp(1 - s.level * (1.05 - l * 0.05), 0.12, 0.92));
      g.fillStyle = this.tint[key];
      g.beginPath(); g.moveTo(0, H);
      for (let x = 0; x <= W + 4; x += 4) {
        const wx = x + off, y = base - (this.n.at(wx * 0.006 + l * 31, l * 7) * 62 + this.n.at(wx * 0.025, l * 9 + 3) * 16) * rough * (1 - l * 0.14);
        g.lineTo(x, y | 0);
      }
      g.lineTo(W, H); g.fill();
      if (l > 0) this.trees(g, W, off, base, l, rough, biome);
    }
  }
  trees(g, W, off, base, l, rough, biome) {
    const gap = l === 1 ? 17 : 27;
    for (let i = Math.floor(off / gap) - 1; i <= (off + W) / gap + 1; i++) {
      const h = hash2(i, l, 12);
      if (h < 0.35) continue;
      const wx = i * gap + h * 9, y = (base - (this.n.at(wx * 0.006 + l * 31, l * 7) * 62 + this.n.at(wx * 0.025, l * 9 + 3) * 16) * rough * (1 - l * 0.14)) | 0, x = (wx - off) | 0, s = (l === 1 ? 9 : 17) * (0.6 + h * 0.7);
      if (biome === 'fern') for (let q = 0; q < 3; q++) { g.beginPath(); g.moveTo(x, y - s + q * s * 0.22); g.lineTo(x + s * (0.2 + q * 0.09), y - s * 0.55 + q * s * 0.25); g.lineTo(x - s * (0.2 + q * 0.09), y - s * 0.55 + q * s * 0.25); g.fill(); }
      else if (biome === 'rime') { g.beginPath(); g.arc(x, y - s * 0.7, s * 0.34, 0, 7); g.fill(); g.fillRect(x, y - s * 0.6, 1, s * 0.7); }
      else if (biome === 'ember') { g.fillRect(x, y - s * 0.7, 1 + (l > 1 ? 1 : 0), s); g.fillRect(x - s * 0.25, y - s * 0.75, s * 0.5, 1); g.fillRect(x - s * 0.3, y - s * 0.95, 1, s * 0.2); g.fillRect(x + s * 0.25, y - s, 1, s * 0.26); }
      else { g.beginPath(); g.moveTo(x - s * 0.16, y + 2); g.lineTo(x, y - s); g.lineTo(x + s * 0.18, y + 2); g.fill(); }
    }
  }
  sun(g, W, H, game) {
    const t = game.time, shards = game.shards();
    if (t < 0.66) {
      const k = t / 0.64, x = W * (0.08 + 0.84 * k), y = H * (0.5 - Math.sin(k * Math.PI) * 0.36), r = 19;
      const glow = g.createRadialGradient(x, y, 4, x, y, 70 + shards * 34);
      glow.addColorStop(0, `rgba(255,232,170,${0.32 + shards * 0.12})`); glow.addColorStop(1, 'rgba(255,200,130,0)');
      g.fillStyle = glow; g.fillRect(x - 220, y - 220, 440, 440);
      // four quarters: home ones sit tight and bright, missing ones are dark husks drifting apart
      for (let q = 0; q < 4; q++) {
        const a0 = q * Math.PI / 2 + 0.35, home = q < shards, d = home ? 0.6 : 6 + Math.sin(game.tick * 0.008 + q * 1.7) * 1.6;
        g.fillStyle = home ? '#fff1bd' : '#c77f63';
        g.globalAlpha = home ? 1 : 0.62;
        g.beginPath(); g.moveTo(x + Math.cos(a0 + 0.785) * d, y + Math.sin(a0 + 0.785) * d);
        g.arc(x + Math.cos(a0 + 0.785) * d, y + Math.sin(a0 + 0.785) * d, r, a0 + (home ? 0 : 0.06), a0 + Math.PI / 2 - (home ? 0 : 0.06)); g.fill();
        if (!home) { g.fillStyle = '#ffd59a'; for (let c = 0; c < 3; c++) g.fillRect(x + Math.cos(a0 + 0.3 + c * 0.45) * (d + r + 4 + c * 3), y + Math.sin(a0 + 0.3 + c * 0.45) * (d + r + 4 + c * 2), 2, 2); }
      }
      g.globalAlpha = 1;
    }
    if (t > 0.6) {
      const k = (t - 0.6) / 0.4, x = W * (0.1 + 0.8 * k), y = H * (0.42 - Math.sin(k * Math.PI) * 0.28);
      g.fillStyle = game.hush > 0.3 ? '#8a5a86' : '#dfe4ff'; g.beginPath(); g.arc(x, y, 11, 0, 7); g.fill();
      g.fillStyle = game.sky.pal[0]; g.beginPath(); g.arc(x + 5, y - 3, 10, 0, 7); g.fill();
      g.fillStyle = '#a9b2e0'; g.fillRect(x + 22, y + 9, 3, 3);
    }
  }
}
