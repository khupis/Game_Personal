// Draws the world at native pixel size into small canvases, lights it, then scales up whole pixels.
import { TS, MAGMA } from '../world/world.js';
import { TILES, WALLS, T } from '../data/tiles.js';
import { R } from '../data/palette.js';
import { ITEMS, RARITY } from '../data/items.js';
import { PEOPLE } from '../data/people.js';
import { tileAtlas, wallAtlas, turfs, shade } from './tileart.js';
import { objectArt, treeArt } from './objectart.js';
import { creatureArt, lamplingSheet, armSprite } from './creatureart.js';
import { icons } from './icons.js';
import { Sky } from './sky.js';
import { hash2, clamp } from '../core/rng.js';

const mk = () => { const c = document.createElement('canvas'); return [c, c.getContext('2d', { willReadFrequently: false })]; };
// light falls off by halves; the eye does not, so lift the middle
const CURVE = Float32Array.from({ length: 256 }, (_, i) => Math.min(1, Math.pow(i / 200, 0.72)));
const LOOK = { lamp: 'storm', coat: 'cloth', scarf: 'teal' };

export class Renderer {
  constructor(canvas) {
    this.screen = canvas; this.sx = canvas.getContext('2d');
    [this.view, this.g] = mk(); [this.layer, this.l] = mk(); [this.mask, this.mg] = mk(); [this.lit, this.lg] = mk();
    this.zoom = 3; this.userZoom = 0; this.sheets = new Map(); this.glows = new Map(); this.arms = new Map(); this.shake = 0;
    this.cave = null;
  }
  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 3), W = Math.round(innerWidth * dpr), H = Math.round(innerHeight * dpr);
    if (this.screen.width !== W || this.screen.height !== H) { this.screen.width = W; this.screen.height = H; }
    this.dpr = dpr;
    const auto = Math.max(1, Math.round(Math.min(H / 330, W / 420)));
    this.zoom = Math.max(1, auto + this.userZoom);
    const w = Math.ceil(W / this.zoom) + 2, h = Math.ceil(H / this.zoom) + 2;
    if (this.view.width !== w || this.view.height !== h) for (const c of [this.view, this.layer, this.mask]) { c.width = w; c.height = h; }
    this.w = w; this.h = h;
  }
  setWorld(world) { this.sky = new Sky(world.seed); this.tick = 0; this.sheets.clear(); }
  toWorld(px, py) { return { x: (px * this.dpr) / this.zoom + this.camX, y: (py * this.dpr) / this.zoom + this.camY }; }

  glow(color, r) {
    const key = color + r;
    let c = this.glows.get(key);
    if (!c) {
      c = document.createElement('canvas'); c.width = c.height = r * 2;
      const g = c.getContext('2d'), q = g.createRadialGradient(r, r, 0, r, r, r);
      q.addColorStop(0, color); q.addColorStop(0.35, color + '66'); q.addColorStop(1, color + '00');
      g.fillStyle = q; g.fillRect(0, 0, r * 2, r * 2);
      this.glows.set(key, c);
    }
    return c;
  }
  sheet(key, look, gear) {
    let s = this.sheets.get(key);
    if (!s) { s = lamplingSheet(look, gear); this.sheets.set(key, s); }
    return s;
  }

  /** Called before the light pass so both agree on the camera. */
  camera(game) {
    const p = game.player, w = this.w, h = this.h;
    let tx = p.x + p.w / 2 - w / 2 + (game.look?.x || 0), ty = p.y + p.h / 2 - h / 2 - 8 + (game.look?.y || 0) + (p.stepLag || 0);
    if (this.cx === undefined || Math.abs(tx - this.cx) > 600 || Math.abs(ty - this.cy) > 500) { this.cx = tx; this.cy = ty; }
    this.cx += (tx - this.cx) * 0.18; this.cy += (ty - this.cy) * 0.18;
    this.shake *= 0.88;
    const sh = game.settings.shake ? this.shake : 0;
    this.camX = clamp(this.cx + (Math.random() - 0.5) * sh, 16, game.world.w * TS - w - 16);
    this.camY = clamp(this.cy + (Math.random() - 0.5) * sh, -400, game.world.h * TS - h - 8);
  }

  draw(game) {
    this.tick++;
    const { g, l, w: W, h: H } = this, world = game.world;
    const cx = Math.floor(this.camX), cy = Math.floor(this.camY), cam = { x: cx, y: cy };
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.imageSmoothingEnabled = false;
    this.sky.draw(g, W, H, cam, game);
    l.globalCompositeOperation = 'source-over'; l.globalAlpha = 1; l.imageSmoothingEnabled = false;
    l.clearRect(0, 0, W, H);
    const x0 = Math.floor(cx / TS), y0 = Math.floor(cy / TS), x1 = Math.ceil((cx + W) / TS), y1 = Math.ceil((cy + H) / TS);
    this.drawCave(l, game, cx, cy, W, H);
    this.drawWalls(l, world, x0, y0, x1, y1, cx, cy);
    this.drawBack(l, game, x0, y0, x1, y1, cx, cy);
    if (game.drawUnder) game.drawUnder(l, cx, cy);
    this.drawTiles(l, world, x0, y0, x1, y1, cx, cy);
    if (game.drawWires) game.drawWires(l, x0, y0, x1, y1, cx, cy);
    this.drawEntities(l, game, cx, cy);
    this.drawLiquid(l, world, x0, y0, x1, y1, cx, cy);
    this.drawDamage(l, world, cx, cy);
    for (const p of game.fx.list) if (!p.glow) { l.globalAlpha = Math.min(1, (p.life - p.t) / 12); l.fillStyle = p.color; l.fillRect((p.x - cx) | 0, (p.y - cy) | 0, p.size, p.size); }
    l.globalAlpha = 1;
    this.applyLight(game, cx, cy);
    g.drawImage(this.layer, 0, 0);
    this.drawGlow(g, game, x0, y0, x1, y1, cx, cy);
    if (game.drawOver) game.drawOver(g, cx, cy);
    this.present(game, cx, cy);
  }

  drawCave(l, game, cx, cy, W, H) {
    const world = game.world, top = world.horizon * TS - cy;
    if (top > H) return;
    if (!this.cave) this.cave = this.makeCave();
    const par = 0.5, c = this.cave[cy / TS + H / 32 > world.zones.kilnY ? 1 : 0], s = c.width, ox = -(((cx * par) % s) + s) % s, oy = -(((cy * par) % s) + s) % s, y = Math.max(0, top);
    l.save(); l.beginPath(); l.rect(0, y, W, H - y); l.clip();
    for (let yy = oy; yy < H; yy += s) for (let xx = ox; xx < W; xx += s) l.drawImage(c, xx, yy);
    l.restore();
  }
  makeCave() {
    return [['#14152a', '#1c1f3a', '#0d0c1c'], ['#22101c', '#351722', '#140810']].map(([a, b, d], k) => {
      const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
      g.fillStyle = a; g.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 60; i++) {
        const x = hash2(i, 1, k) * 256, y = hash2(i, 2, k) * 256, r = 10 + hash2(i, 3, k) * 26;
        g.fillStyle = i % 2 ? b : d;
        for (const dx of [-256, 0, 256]) for (const dy of [-256, 0, 256]) { g.beginPath(); g.ellipse((x + dx) | 0, (y + dy) | 0, r, r * 0.62, 0, 0, 7); g.fill(); }
      }
      return c;
    });
  }
  drawWalls(l, world, x0, y0, x1, y1, cx, cy) {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const w = world.wall(x, y);
      if (!w) continue;
      const d = world.def(x, y);
      if (d.solid && d.tex && !d.clear && world.solid(x, y)) continue;
      const m = (world.wall(x, y - 1) || world.solid(x, y - 1) ? 0 : 1) | (world.wall(x + 1, y) || world.solid(x + 1, y) ? 0 : 2) | (world.wall(x, y + 1) || world.solid(x, y + 1) ? 0 : 4) | (world.wall(x - 1, y) || world.solid(x - 1, y) ? 0 : 8);
      const px = x * TS - cx, py = y * TS - cy;
      l.drawImage(wallAtlas[w], m * 16, ((y & 3) * 4 + (x & 3)) * 16, 16, 16, px, py, 16, 16);
      if (world.solid(x, y - 1)) l.drawImage(shade[0], px, py);
      if (world.solid(x + 1, y)) l.drawImage(shade[1], px, py);
      if (world.solid(x, y + 1)) l.drawImage(shade[2], px, py);
      if (world.solid(x - 1, y)) l.drawImage(shade[3], px, py);
    }
  }
  drawBack(l, game, x0, y0, x1, y1, cx, cy) {
    const world = game.world, crowns = [];
    for (let y = y0 - 1; y <= y1 + 6; y++) for (let x = x0 - 3; x <= x1 + 3; x++) {
      if (!world.inside(x, y)) continue;
      const i = world.idx(x, y), id = world.tiles[i];
      if (!id) continue;
      const d = TILES[id], m = world.meta[i], px = x * TS - cx, py = y * TS - cy;
      if (d.tree) {
        const a = treeArt[d.tree];
        l.drawImage(m & 1 ? a.base : a.trunk[(x * 7 + y) & 3], px, py);
        if (m & 2) crowns.push([a.crowns[(m >> 2) & 3], px, py]);
        continue;
      }
      if (!d.object && !d.plant && !d.anchor) continue;
      if (d.solid && d.tex) continue;
      const art = objectArt[id];
      if (!art) continue;
      if (Array.isArray(art)) {
        const s = art[m % art.length], sway = d.plant && !d.anchor?.startsWith('c') && !['pebbles'].includes(d.key) ? Math.round(Math.sin(this.tick * 0.03 + x * 0.9) * 0.8) : 0;
        l.drawImage(s, px + sway, py + 16 - s.height + (d.anchor === 'ceil' ? s.height - 16 : 0));
      } else {
        const o = m & 63, ox = o % d.w, oy = (o / d.w) | 0;
        l.drawImage(art, 1 * 0 + ox * 16, oy * 16, 16, 16, px, py, 16, 16);
      }
    }
    for (const [c, px, py] of crowns) l.drawImage(c, px + 8 - (c.width >> 1), py + 14 - c.height + (c.width < 50 ? 2 : 10));
  }
  drawTiles(l, world, x0, y0, x1, y1, cx, cy) {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      if (!world.inside(x, y)) continue;
      const id = world.tiles[world.idx(x, y)], a = tileAtlas[id];
      if (!a) continue;
      const n = world.solid(x, y - 1), e = world.solid(x + 1, y), s = world.solid(x, y + 1), w = world.solid(x - 1, y);
      const m = (n ? 0 : 1) | (e ? 0 : 2) | (s ? 0 : 4) | (w ? 0 : 8), px = x * TS - cx, py = y * TS - cy;
      l.drawImage(a, m * 16, ((y & 3) * 4 + (x & 3)) * 16, 16, 16, px, py, 16, 16);
      const t = turfs[id];
      if (t && m) {
        const v = (hash2(x, y, 3) * 4) | 0;
        if (!e) l.drawImage(t, 16, v * 22, 16, 22, px, py - 6, 16, 22);
        if (!w) l.drawImage(t, 48, v * 22, 16, 22, px, py - 6, 16, 22);
        if (!s) l.drawImage(t, 32, v * 22, 16, 22, px, py - 6, 16, 22);
        if (!n) l.drawImage(t, 0, v * 22, 16, 22, px, py - 6, 16, 22);
      }
    }
  }
  drawLiquid(l, world, x0, y0, x1, y1, cx, cy) {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const a = world.liquid(x, y);
      if (a < 6 || world.solid(x, y)) continue;
      const mg = world.liqType[world.idx(x, y)] === MAGMA, full = world.liquid(x, y - 1) > 6 && !world.solid(x, y - 1);
      const h = full ? 16 : Math.max(2, Math.round((a / 255) * 16)), px = x * TS - cx, py = y * TS - cy + 16 - h;
      l.globalAlpha = mg ? 0.94 : 0.56;
      l.fillStyle = mg ? R.magma[2] : R.water[1]; l.fillRect(px, py, 16, h);
      if (!full) {
        l.fillStyle = mg ? R.magma[4] : R.water[4]; l.globalAlpha = mg ? 1 : 0.75;
        const wv = Math.sin(this.tick * 0.05 + x * 0.8) > 0 ? 1 : 0;
        l.fillRect(px, py + wv * (h > 3 ? 1 : 0), 8, 1); l.fillRect(px + 8, py + (1 - wv) * (h > 3 ? 1 : 0), 8, 1);
      } else if (mg && hash2(x, y, (this.tick / 40) | 0) > 0.86) { l.fillStyle = R.magma[3]; l.fillRect(px + hash2(x, y, 1) * 12, py + 5, 4, 2); }
    }
    l.globalAlpha = 1;
  }
  drawDamage(l, world, cx, cy) {
    l.strokeStyle = '#0d0a16'; l.lineWidth = 1;
    for (const [i, d] of world.damage) {
      const x = (i % world.w) * TS - cx, y = ((i / world.w) | 0) * TS - cy, n = Math.ceil(d.f * 5);
      l.globalAlpha = 0.75; l.fillStyle = '#0d0a16';
      for (let k = 0; k < n * 3; k++) { const a = hash2(k, i, 1) * 6.28, r = hash2(k, i, 2) * 7; for (let q = 0; q < 4; q++) l.fillRect((x + 8 + Math.cos(a) * (r + q)) | 0, (y + 8 + Math.sin(a) * (r + q)) | 0, 1, 1); }
      l.globalAlpha = 1;
    }
  }

  drawEntities(l, game, cx, cy) {
    for (const n of game.people) this.drawPerson(l, n, cx, cy);
    for (const d of game.drops) {
      const ic = icons[d.id], s = Math.min(1, 14 / Math.max(ic.width, ic.height)), w = ic.width * s, bob = Math.sin((this.tick + d.seed) * 0.06) * 1.5;
      l.drawImage(ic, (d.x + d.w / 2 - w / 2 - cx) | 0, (d.y + d.h - ic.height * s - 1 + bob - cy) | 0, w, ic.height * s);
    }
    for (const m of game.minions) this.drawCreature(l, m, m.key, cx, cy);
    for (const e of game.enemies) this.drawCreature(l, e, e.key, cx, cy);
    if (!game.player.dead) this.drawPlayer(l, game, cx, cy);
    for (const p of game.shots) if (!p.glowOnly) this.drawShot(l, p, cx, cy);
    if (game.player.hook) this.drawHook(l, game.player, cx, cy);
  }
  drawCreature(l, e, key, cx, cy) {
    const a = creatureArt[key];
    if (!a || e.hidden) return;
    const f = a.frames[(e.frame || 0) % a.frames.length], x = Math.round(e.x + a.ox - cx), y = Math.round(e.y + a.oy - cy);
    if (x > this.w + 80 || y > this.h + 80 || x < -a.w - 80 || y < -a.h - 80) return;
    l.save();
    if (e.alpha !== undefined) l.globalAlpha = e.alpha;
    l.translate(x + a.w / 2, y + a.h / 2);
    if (e.rot) l.rotate(e.rot);
    l.scale((e.dir || 1) * (e.scale || 1), (e.scale || 1) * (e.flipY ? -1 : 1));
    l.drawImage(f, -a.w / 2, -a.h / 2);
    if (e.flash > 0 || e.tell > 0) {
      l.globalCompositeOperation = 'lighter'; l.globalAlpha = e.flash > 0 ? 0.75 : 0.25 + 0.3 * Math.abs(Math.sin(this.tick * 0.35));
      l.drawImage(f, -a.w / 2, -a.h / 2); l.globalCompositeOperation = 'source-over';
    }
    l.restore();
    if (e.boss || e.hp >= e.hpMax || e.hpMax === undefined) return;
    const w = Math.max(16, e.w), bx = Math.round(e.x + e.w / 2 - w / 2 - cx), by = Math.round(e.y + e.h + 4 - cy);
    l.fillStyle = '#120c1a'; l.fillRect(bx - 1, by - 1, w + 2, 4); l.fillStyle = '#7a1531'; l.fillRect(bx, by, w, 2); l.fillStyle = '#ffc24f'; l.fillRect(bx, by, Math.ceil(w * e.hp / e.hpMax), 2);
  }
  pose(p) {
    if (!p.onGround) return p.vy < 0.5 ? 7 : 8;
    if (Math.abs(p.vx) > 0.3) return 1 + (Math.floor(p.walk) % 6);
    return 0;
  }
  drawPerson(l, n, cx, cy) {
    const s = this.sheet('npc:' + n.key, PEOPLE[n.key].look, {}), f = s[this.pose(n)], x = Math.round(n.x + n.w / 2 - cx), y = Math.round(n.y + n.h - 43 + (n.stepLag || 0) - cy);
    l.save(); l.translate(x, y); l.scale(n.dir, 1); l.drawImage(f, -16, 0); l.restore();
  }
  drawPlayer(l, game, cx, cy) {
    const p = game.player, ar = p.armor, ramp = (s) => (ar[s] ? ITEMS[ar[s].id].icon[1] : null);
    if (p.inv > 0 && p.hurtFlash && (this.tick >> 2) & 1) return;
    const key = 'me:' + ['head', 'body', 'feet'].map((s) => ar[s]?.id || '').join(), s = this.sheet(key, LOOK, { head: ramp('head'), body: ramp('body'), feet: ramp('feet') });
    const x = Math.round(p.x + p.w / 2 - cx), y = Math.round(p.y + p.h - 43 + (p.stepLag || 0) - cy);
    l.save(); l.translate(x, y); l.scale(p.dir, 1);
    if (p.lean) l.transform(1, 0, p.lean, 1, 0, 0);
    if (p.charm('wings') || p.charm('glide')) {
      const c = p.charm('wings') ? R.paper : R.violane, up = p.onGround ? 0 : Math.sin(this.tick * 0.35) * 5;
      l.fillStyle = c[2]; l.beginPath(); l.moveTo(-4, 21); l.lineTo(-19, 14 - up); l.lineTo(-15, 27 - up * 0.4); l.lineTo(-5, 31); l.fill(); l.fillStyle = c[4]; l.fillRect(-18, 14 - (up | 0), 3, 2);
    }
    l.drawImage(s[this.pose(p)], -16, 0);
    l.restore();
    // front arm and whatever is in hand
    const use = p.swing, it = p.held && ITEMS[p.held.id], ang = use ? use.ang : p.dir > 0 ? 0.35 + Math.sin(p.walk) * 0.25 : Math.PI - 0.35 - Math.sin(p.walk) * 0.25;
    const ax = x + p.dir * 1, ay = y + 23, armKey = ar.body?.id || 'x';
    if (!this.arms.has(armKey)) this.arms.set(armKey, armSprite(ramp('body') || R.cloth));
    if (it && (use || it.type === 'tool' || it.type === 'weapon' || it.holdLight)) {
      const ic = icons[p.held.id], held = !use, big = it.weapon && ['swing', 'thrust'].includes(it.weapon.kind), reach = use?.reach || 0, k = big ? 1.15 + reach * 0.004 : 0.8;
      l.save(); l.translate(ax + Math.cos(ang) * (9 + (use?.push || 0)), ay + Math.sin(ang) * (9 + (use?.push || 0)));
      l.rotate(ang + (big || it.type === 'tool' ? Math.PI / 4 : 0)); if (Math.cos(ang) < 0 && !big && it.type !== 'tool') l.scale(1, -1);
      if (held) l.globalAlpha = 0.96;
      if (big || it.type === 'tool') l.drawImage(ic, -3, -ic.height * k + 3, ic.width * k, ic.height * k); else l.drawImage(ic, -4, -ic.height * k / 2, ic.width * k, ic.height * k);
      l.restore();
    }
    l.save(); l.translate(ax, ay); l.rotate(ang - Math.PI / 2); l.drawImage(this.arms.get(armKey), -3, -2); l.restore();
  }
  drawHook(l, p, cx, cy) {
    const h = p.hook, x0 = p.x + p.w / 2 - cx, y0 = p.y + 12 - cy, x1 = h.x - cx, y1 = h.y - cy, n = Math.hypot(x1 - x0, y1 - y0) / 4;
    for (let i = 0; i < n; i++) { l.fillStyle = i % 2 ? '#c08a5e' : '#6b4340'; l.fillRect((x0 + (x1 - x0) * i / n) | 0, (y0 + (y1 - y0) * i / n) | 0, 2, 2); }
    l.fillStyle = '#dfe9ec'; l.fillRect(x1 - 2, y1 - 2, 5, 5);
  }
  drawShot(l, p, cx, cy) {
    const x = p.x - cx, y = p.y - cy;
    if (p.icon) { const ic = icons[p.icon]; l.save(); l.translate(x, y); l.rotate((p.spin ? p.t * p.spin : Math.atan2(p.vy, p.vx)) + (p.tilt || 0)); const k = p.size || 0.7; l.drawImage(ic, -ic.width * k / 2, -ic.height * k / 2, ic.width * k, ic.height * k); l.restore(); return; }
    const r = p.r || 3; l.fillStyle = p.c1 || '#fff'; l.fillRect((x - r) | 0, (y - r + 1) | 0, r * 2, r * 2 - 2); l.fillRect((x - r + 1) | 0, (y - r) | 0, r * 2 - 2, r * 2); l.fillStyle = p.c2 || '#fff'; l.fillRect((x - r / 2) | 0, (y - r / 2) | 0, r, r);
  }

  applyLight(game, cx, cy) {
    const L = game.light, { l, mg, lg } = this;
    if (this.lit.width !== L.w || this.lit.height !== L.h) { this.lit.width = L.w; this.lit.height = L.h; this.img = lg.createImageData(L.w, L.h); }
    const d = this.img.data, n = L.w * L.h, floor = game.nightEye, curve = CURVE;
    for (let i = 0, q = 0; i < n; i++, q += 4) {
      const r = curve[Math.min(255, L.r[i] * 200) | 0], gg = curve[Math.min(255, L.g[i] * 200) | 0], b = curve[Math.min(255, L.b[i] * 200) | 0];
      d[q] = 255 * Math.min(1, Math.max(floor, r)); d[q + 1] = 255 * Math.min(1, Math.max(floor, gg)); d[q + 2] = 255 * Math.min(1, Math.max(floor * 1.15, b)); d[q + 3] = 255;
    }
    lg.putImageData(this.img, 0, 0);
    mg.globalCompositeOperation = 'copy'; mg.drawImage(this.layer, 0, 0);
    l.globalCompositeOperation = 'multiply'; l.imageSmoothingEnabled = true;
    l.drawImage(this.lit, 0, 0, L.w, L.h, L.x * TS - cx, L.y * TS - cy, L.w * TS, L.h * TS);
    l.globalCompositeOperation = 'destination-in'; l.imageSmoothingEnabled = false; l.drawImage(this.mask, 0, 0);
    l.globalCompositeOperation = 'source-over';
  }

  drawGlow(g, game, x0, y0, x1, y1, cx, cy) {
    const world = game.world;
    g.globalCompositeOperation = 'lighter';
    const put = (c, r, x, y, a) => { g.globalAlpha = a; g.drawImage(this.glow(c, r), (x - r - cx) | 0, (y - r - cy) | 0); };
    for (let y = y0 - 2; y <= y1 + 2; y++) for (let x = x0 - 2; x <= x1 + 2; x++) {
      if (!world.inside(x, y)) continue;
      const i = world.idx(x, y), id = world.tiles[i];
      if (!id) continue;
      const m = world.meta[i], fl = 0.85 + 0.15 * Math.sin(this.tick * 0.21 + x * 3.1 + y);
      if (id === T.candle) put('#ffb45a', 26, x * TS + 8, y * TS + 3, 0.34 * fl);
      else if (id === T.hang_lantern) put('#ffc777', 32, x * TS + 8, y * TS + 8, 0.32);
      else if (id === T.fen_lamp || id === T.fenreed) put('#5ff0d0', 18, x * TS + 8, y * TS + 4, 0.26 * fl);
      else if (id === T.rime_lamp) put('#9fdcff', 26, x * TS + 8, y * TS + 6, 0.3);
      else if (id === T.waylamp && m === 0) put('#ffe3a0', 60, x * TS + 16, y * TS + 16, 0.5 * fl);
      else if (id === T.smelter && m === 4) put('#ff8a3a', 34, x * TS + 8, y * TS + 6, 0.36 * fl);
      else if (id === T.amber_block) put('#ffb347', 20, x * TS + 8, y * TS + 8, 0.16);
      else if (id === T.great_lamp && m === 0) this.greatLamp(g, game, x * TS - cx, y * TS - cy, put, x * TS, y * TS);
      else if (id === T.trunk_pine && (m & 2)) { const c = treeArt.pine.crowns[(m >> 2) & 3], ox = x * TS + 8 - (c.width >> 1), oy = y * TS + 24 - c.height; for (const [px, py] of c.pods) put('#ffa53a', 9, ox + px, oy + py + 2, 0.42 * fl); }
    }
    const p = game.player;
    if (!p.dead) put('#ffd08a', 30, p.x + p.w / 2, p.y + 5, 0.3 + 0.05 * Math.sin(this.tick * 0.17));
    for (const n of game.people) put('#ffd08a', 24, n.x + n.w / 2, n.y + 5, 0.24);
    for (const s of game.shots) if (s.glow) put(s.glow, s.glowR || 16, s.x, s.y, 0.6);
    for (const e of game.enemies) if (e.glow) put(e.glow, e.glowR || 24, e.x + e.w / 2, e.y + e.h / 2, 0.4);
    g.globalAlpha = 1;
    for (const q of game.fx.list) if (q.glow) { g.globalAlpha = Math.min(1, (q.life - q.t) / 14); g.fillStyle = q.color; g.fillRect((q.x - cx) | 0, (q.y - cy) | 0, q.size, q.size); }
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  }
  greatLamp(g, game, sx, sy, put, wx, wy) {
    const n = game.shards(), cols = ['#f0803c', '#b97ee0', '#6cebc4', '#ffdf74'];
    if (n) put('#ffd98a', 60 + n * 18, wx + 40, wy + 58, 0.25 + n * 0.14);
    g.globalAlpha = 1;
    for (let i = 0; i < 4; i++) {
      g.fillStyle = cols[i];
      if (!game.flags['socket' + i]) continue;
      const a = this.tick * 0.012 + i * Math.PI / 2, x = sx + 40 + Math.cos(a) * 7, y = sy + 58 + Math.sin(a) * 11 + Math.sin(this.tick * 0.03) * 2;
      g.beginPath(); g.moveTo(x, y - 9); g.lineTo(x + 5, y); g.lineTo(x, y + 9); g.lineTo(x - 5, y); g.fill(); g.fillStyle = '#fff'; g.fillRect(x - 1, y - 4, 2, 5);
    }
  }

  present(game, cx, cy) {
    const s = this.sx, z = this.zoom;
    s.imageSmoothingEnabled = false; s.globalAlpha = 1;
    const ox = -Math.round((this.camX - cx) * z), oy = -Math.round((this.camY - cy) * z);
    s.drawImage(this.view, 0, 0, this.w, this.h, ox, oy, this.w * z, this.h * z);
    s.textAlign = 'center'; s.textBaseline = 'middle';
    for (const t of game.fx.texts) {
      const x = (t.x - this.camX) * z, y = (t.y - this.camY) * z, k = (t.big ? 9 : 6.6) * z * (t.t < 6 ? 0.7 + t.t * 0.07 : 1);
      s.font = `600 ${k | 0}px Pixelify, monospace`; s.globalAlpha = Math.min(1, (52 - t.t) / 14);
      s.lineWidth = z * 1.4; s.strokeStyle = '#120c1a'; s.lineJoin = 'round'; s.strokeText(t.s, x, y); s.fillStyle = t.color; s.fillText(t.s, x, y);
    }
    s.globalAlpha = 1;
    if (game.vignette > 0) { const v = s.createRadialGradient(s.canvas.width / 2, s.canvas.height / 2, s.canvas.height * 0.3, s.canvas.width / 2, s.canvas.height / 2, s.canvas.height * 0.8); v.addColorStop(0, 'rgba(122,21,49,0)'); v.addColorStop(1, `rgba(122,21,49,${Math.min(0.6, game.vignette)})`); s.fillStyle = v; s.fillRect(0, 0, s.canvas.width, s.canvas.height); }
    if (game.drawScreen) game.drawScreen(s, z);
  }
}
