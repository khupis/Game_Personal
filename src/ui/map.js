// The explored map: one pixel per tile, kept up to date around the player, shown small in the HUD and large in a panel.
import { TILES, WALLS } from '../data/tiles.js';
import { MAGMA, TS } from '../world/world.js';
import { hexToRgb, mix } from '../core/px.js';

const tileRGB = TILES.map((t) => (t.id && t.map ? hexToRgb(t.map) : null));
const wallRGB = WALLS.map((w) => (w.id ? hexToRgb(mix(w.ramp[1], '#0d0a16', w.natural ? 0.45 : 0.15)) : null));
const SKY = hexToRgb('#4a4672'), CAVE = hexToRgb('#1a1328'), WATER = hexToRgb('#2a82b0'), LAVA = hexToRgb('#ee5f1c'), NONE = hexToRgb('#0f0914');

export class WorldMap {
  constructor(world) {
    this.world = world;
    this.canvas = document.createElement('canvas'); this.canvas.width = world.w; this.canvas.height = world.h;
    this.g = this.canvas.getContext('2d');
    this.refresh(0, 0, world.w, world.h);
  }
  /** Repaint a set of changed tile indexes: one box when they sit together, tile by tile when they do not. */
  drain(set) {
    const W = this.world.w; let x0 = 1e9, y0 = 1e9, x1 = 0, y1 = 0;
    for (const i of set) { const x = i % W, y = (i / W) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if ((x1 - x0 + 1) * (y1 - y0 + 1) < set.size * 12 + 400) this.refresh(x0, y0, x1 - x0 + 1, y1 - y0 + 1);
    else for (const i of set) this.refresh(i % W, (i / W) | 0, 1, 1);
  }
  refresh(x0, y0, w, h) {
    const k = this.world;
    x0 = Math.max(0, x0 | 0); y0 = Math.max(0, y0 | 0); w = Math.min(k.w - x0, w | 0); h = Math.min(k.h - y0, h | 0);
    if (w <= 0 || h <= 0) return;
    const img = this.g.createImageData(w, h), d = img.data;
    for (let j = 0, q = 0; j < h; j++) for (let i = 0; i < w; i++, q += 4) {
      const x = x0 + i, y = y0 + j, n = y * k.w + x;
      let c = NONE;
      if (k.seen[n]) {
        c = tileRGB[k.tiles[n]];
        if (!c && k.liq[n] > 60) c = k.liqType[n] === MAGMA ? LAVA : WATER;
        if (!c) c = wallRGB[k.walls[n]] || (y < k.horizon ? SKY : CAVE);
      }
      d[q] = c[0]; d[q + 1] = c[1]; d[q + 2] = c[2]; d[q + 3] = 255;
    }
    this.g.putImageData(img, x0, y0);
  }
  /** Small view centred on the player. */
  drawMini(c, W, H, scale, game) {
    const px = (game.player.x + 6) / TS, py = (game.player.y + 14) / TS, w = W / scale, h = H / scale;
    const x0 = Math.round(Math.max(0, Math.min(this.world.w - w, px - w / 2))), y0 = Math.round(Math.max(0, Math.min(this.world.h - h, py - h / 2)));
    c.imageSmoothingEnabled = false; c.fillStyle = '#0f0914'; c.fillRect(0, 0, W, H);
    c.drawImage(this.canvas, x0, y0, w, h, 0, 0, W, H);
    const dot = (x, y, col, r) => { const sx = Math.round((x - x0) * scale), sy = Math.round((y - y0) * scale); if (sx < 0 || sy < 0 || sx > W || sy > H) return false; c.fillStyle = '#0f0914'; c.fillRect(sx - r - 1, sy - r - 1, r * 2 + 2, r * 2 + 2); c.fillStyle = col; c.fillRect(sx - r, sy - r, r * 2, r * 2); return true; };
    for (const m of marks(game)) if (m.small) {
      if (dot(m.x, m.y, m.color, scale > 1 ? 2 : 1.5) || !m.point) continue;
      // off the edge: a nudge in the right direction
      const a = Math.atan2(m.y - py, m.x - px), ex = Math.max(4, Math.min(W - 4, W / 2 + Math.cos(a) * W)), ey = Math.max(4, Math.min(H - 4, H / 2 + Math.sin(a) * H));
      c.fillStyle = m.color; c.fillRect(ex - 2, ey - 2, 4, 4);
    }
    dot(px, py, '#fff6e2', scale > 1 ? 2 : 1.5);
  }
}

/** Everything worth a name on the map, in tiles. */
export function marks(game) {
  const w = game.world, z = w.zones, out = [];
  const seen = (x, y) => w.inside(x | 0, y | 0) && w.seen[w.idx(x | 0, y | 0)];
  out.push({ x: w.lampAt.x + 2.5, y: w.lampAt.y + 3, name: 'The Great Lamp', color: '#ffc24f', small: true, big: true });
  (w.waylamps || []).forEach((l, i) => { if (l.lit || seen(l.x, l.y + 2) || seen(l.x + 1, l.y + 1)) out.push({ x: l.x + 1, y: l.y + 2, name: l.name, color: l.lit ? '#fff0b0' : '#8a86a0', small: true, lamp: i, lit: l.lit }); });
  if (z.jar) { const met = game.flags.metDreg; if (!met || seen(z.jar.x + 1, z.jar.y - 2)) out.push({ x: z.jar.x + 1.5, y: z.jar.y - 1, name: met ? "Dreg's jar" : 'A big clay jar', color: '#cf7a63', small: true, point: !met }); }
  if (z.tower && seen(z.tower.x, z.tower.y - 3)) out.push({ x: z.tower.x, y: z.tower.y - 4, name: 'The Archive tower', color: '#8c8fc0', small: true });
  if (z.furnace && seen(z.furnace.x, z.furnace.y - 3)) out.push({ x: z.furnace.x, y: z.furnace.y - 2, name: 'The Cold Furnace', color: '#ee5f1c', small: true });
  for (const v of w.vaults || []) if (!v.solved && seen(v.ix + 1, v.iy)) out.push({ x: v.ix + 1, y: v.iy, name: 'A sealed vault', color: '#a08cc4' });
  for (const n of game.people || []) if (n.key !== 'dreg') out.push({ x: (n.x + 6) / TS, y: (n.y + 14) / TS, name: '', color: '#4db3a4', small: true });
  return out;
}

/** The big map: drag to move, wheel or pinch to zoom. `pick(i)` is called with a lit Waylamp in travel mode. */
export class MapView {
  constructor(canvas, map, game, { travel = false, pick = null } = {}) {
    this.c = canvas; this.map = map; this.game = game; this.travel = travel; this.pick = pick; this.f = new Map(); this.hits = [];
    this.x = (game.player.x + 6) / TS; this.y = (game.player.y + 14) / TS; this.z = travel ? 1.6 : 2.4;
    canvas.style.touchAction = 'none';
    canvas.onpointerdown = (e) => { this.f.set(e.pointerId, { x: e.clientX, y: e.clientY, far: 0 }); canvas.setPointerCapture?.(e.pointerId); };
    canvas.onpointermove = (e) => {
      const q = this.f.get(e.pointerId); if (!q) return;
      const dx = e.clientX - q.x, dy = e.clientY - q.y;
      if (this.f.size === 1) { this.x -= dx / this.z; this.y -= dy / this.z; }
      else { const o = [...this.f.entries()].find(([k]) => k !== e.pointerId)[1], before = Math.hypot(q.x - o.x, q.y - o.y), now = Math.hypot(e.clientX - o.x, e.clientY - o.y); this.zoom(now / (before || 1)); }
      q.x = e.clientX; q.y = e.clientY; q.far += Math.hypot(dx, dy); this.draw();
    };
    canvas.onpointerup = canvas.onpointercancel = (e) => { const q = this.f.get(e.pointerId); this.f.delete(e.pointerId); if (q && q.far < 8 && e.type === 'pointerup') this.tapped(e); };
    canvas.onwheel = (e) => { e.preventDefault(); this.zoom(e.deltaY < 0 ? 1.2 : 1 / 1.2); this.draw(); };
    this.draw();
  }
  zoom(k) { this.z = Math.max(0.35, Math.min(8, this.z * k)); }
  home() { this.x = (this.game.player.x + 6) / TS; this.y = (this.game.player.y + 14) / TS; this.draw(); }
  look(x, y) { this.x = x; this.y = y; this.draw(); }
  tapped(e) {
    const r = this.c.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    let best = null, bd = 26;
    for (const m of this.hits) { const d = Math.hypot(m.sx - x, m.sy - y); if (d < bd) { bd = d; best = m; } }
    if (best && this.travel && best.lit) this.pick?.(best.lamp);
  }
  draw() {
    const r = this.c.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 3), W = Math.round(r.width * dpr), H = Math.round(r.height * dpr);
    if (!W || !H) return;
    if (this.c.width !== W || this.c.height !== H) { this.c.width = W; this.c.height = H; }
    const g = this.c.getContext('2d'), k = this.map.world, z = this.z;
    this.x = Math.max(0, Math.min(k.w, this.x)); this.y = Math.max(0, Math.min(k.h, this.y));
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.imageSmoothingEnabled = false;
    g.fillStyle = '#0f0914'; g.fillRect(0, 0, r.width, r.height);
    const ox = r.width / 2 - this.x * z, oy = r.height / 2 - this.y * z;
    g.drawImage(this.map.canvas, ox, oy, k.w * z, k.h * z);
    this.hits = []; g.font = '600 13px Pixelify, monospace'; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.lineJoin = 'round';
    const all = marks(this.game), taken = [];
    for (const m of all) {
      const sx = ox + m.x * z, sy = oy + m.y * z, s = m.big ? 5 : 4, dim = this.travel && !m.lit;
      if (sx < -40 || sy < -20 || sx > r.width + 40 || sy > r.height + 20) continue;
      g.globalAlpha = dim ? 0.55 : 1;
      g.fillStyle = '#0f0914'; g.fillRect(sx - s - 1.5, sy - s - 1.5, s * 2 + 3, s * 2 + 3); g.fillStyle = m.color; g.fillRect(sx - s, sy - s, s * 2, s * 2);
      if (m.name) {
        const w = g.measureText(m.name).width, box = [sx - w / 2, sy - 22, w, 14];
        if (!taken.some((t) => box[0] < t[0] + t[2] + 4 && box[0] + w + 4 > t[0] && box[1] < t[1] + t[3] && box[1] + 14 > t[1])) { taken.push(box); g.lineWidth = 4; g.strokeStyle = '#0f0914'; g.strokeText(m.name, sx, sy - 10); g.fillText(m.name, sx, sy - 10); }
      }
      g.globalAlpha = 1;
      if (m.lamp !== undefined) this.hits.push({ ...m, sx, sy });
    }
    const p = this.game.player, sx = ox + ((p.x + 6) / TS) * z, sy = oy + ((p.y + 14) / TS) * z;
    g.fillStyle = '#0f0914'; g.fillRect(sx - 5, sy - 5, 10, 10); g.fillStyle = '#fff6e2'; g.fillRect(sx - 3.5, sy - 3.5, 7, 7);
  }
}
