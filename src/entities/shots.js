// Everything that flies. Friendly shots look for creatures, hostile ones look for the player.
import { TS } from '../world/world.js';
import { overlap, cx, cy } from './physics.js';

const S = {
  // friendly
  glowpod: { g: 0.2, life: 1500, icon: 'glowpod', spin: 0.15, stick: true, light: [0.85, 0.6, 0.28], glow: '#ffa53a', r: 4, pierce: 99, soft: true },
  spark: { g: 0.09, life: 100, bounce: 2, c1: '#ffb45a', c2: '#fff3c4', glow: '#ffb45a', light: [0.7, 0.5, 0.25], r: 3 },
  arrow: { g: 0.09, life: 260, icon: 'pine_arrow', keep: 0.4 },
  barbed_arrow: { g: 0.09, life: 260, icon: 'barbed_arrow', dot: ['thorned', 240] },
  ember_arrow: { g: 0.09, life: 260, icon: 'ember_arrow', dot: ['burning', 240], light: [0.7, 0.4, 0.15], glow: '#ff8a3a' },
  rime_arrow: { g: 0.09, life: 260, icon: 'rime_arrow', dot: ['chilled', 200], glow: '#9fdcff' },
  sun_arrow: { g: 0.03, life: 260, icon: 'sun_arrow', home: 0.05, light: [0.8, 0.65, 0.3], glow: '#ffdf74' },
  coal_shot: { g: 0.06, life: 200, c1: '#ee5f1c', c2: '#ffdf74', glow: '#ff8a3a', light: [0.8, 0.4, 0.12], dot: ['burning', 200], splash: 26, r: 4 },
  salt_shot: { g: 0.14, life: 160, c1: '#f0c9d6', c2: '#fff', r: 2.5 },
  dart: { g: 0.05, life: 200, icon: 'thorn_dart', dot: ['thorned', 120] },
  page_wave: { life: 40, c1: '#eee0c0', c2: '#fff', r: 5, pierce: 4, trail: '#eee0c0' },
  sun_arc: { life: 46, c1: '#ffdf74', c2: '#fff', r: 7, pierce: 6, ghost: true, light: [1, 0.8, 0.4], glow: '#ffdf74', glowR: 30, trail: '#ffdf74' },
  rime_shard: { life: 70, c1: '#a7e2ea', c2: '#fff', r: 2.5, dot: ['chilled', 160], glow: '#9fdcff', light: [0.3, 0.5, 0.6] },
  moth: { life: 220, home: 0.16, c1: '#d79af0', c2: '#fff', r: 3, glow: '#b97ee0', light: [0.5, 0.3, 0.6], ghost: true, wobble: true },
  ink_blot: { g: 0.05, life: 120, c1: '#575a94', c2: '#8c8fc0', r: 4, splash: 34, trail: '#575a94' },
  blast_jar: { g: 0.24, life: 110, icon: 'blast_jar', spin: 0.12, bounce: 9, fuse: true, r: 5, soft: true },
  arc: { life: 40, c1: '#ffe9a8', c2: '#fff', r: 2.5, home: 0.2, glow: '#ffdf74', light: [0.6, 0.5, 0.3] },
  quill_pal: { g: 0.04, life: 120, icon: 'thorn_barb' },
  // hostile
  snow_lob: { g: 0.16, life: 200, c1: '#cfeef4', c2: '#fff', r: 4, dot: ['chilled', 150], bad: true },
  coal_lob: { g: 0.16, life: 200, c1: '#ee5f1c', c2: '#ffdf74', r: 5, dot: ['burning', 150], bad: true, light: [0.8, 0.4, 0.12], glow: '#ff8a3a' },
  ember_spit: { life: 160, c1: '#ee5f1c', c2: '#ffdf74', r: 3, dot: ['burning', 90], bad: true, light: [0.6, 0.3, 0.1], glow: '#ff8a3a' },
  fen_spit: { life: 160, c1: '#2fb59a', c2: '#c8ffe8', r: 3, dot: ['thorned', 120], bad: true, light: [0.1, 0.6, 0.5], glow: '#5ff0d0' },
  page_dart: { life: 170, icon: 'page_scrap', bad: true, size: 0.55, r: 4 },
  rain_dart: { g: 0.05, life: 170, c1: '#5fb8cf', c2: '#fff', r: 2.5, bad: true },
  quill: { g: 0.07, life: 200, icon: 'thorn_barb', bad: true, r: 3, dot: ['thorned', 120] },
  shock: { life: 70, c1: '#8d8a9c', c2: '#d9d4e2', r: 6, bad: true, floor: true, pierce: 9 },
  dark_bolt: { life: 200, c1: '#3a2a5c', c2: '#b97ee0', r: 4, home: 0.018, bad: true, glow: '#7a4ab0' },
  sunfire: { life: 240, c1: '#ee5f1c', c2: '#fff3c4', r: 5, bad: true, glow: '#ffb45a', light: [0.9, 0.5, 0.2], dot: ['burning', 120] },
};

export function shoot(g, key, x, y, ang, speed, o = {}) {
  const d = S[key], s = { key, r: 3, pierce: 1, size: 0.75, ...d, x, y, vx: Math.cos(ang) * speed, vy: Math.sin(ang) * speed, t: 0, dmg: 1, kb: 2, crit: 0, cls: 'none', hits: new Set(), ...o };
  if (d.icon && !d.spin) s.tilt = Math.PI / 4;
  if (g.shots.length > 160) g.shots.shift();
  g.shots.push(s);
  return s;
}
const box = (s) => ({ x: s.x - s.r, y: s.y - s.r, w: s.r * 2, h: s.r * 2 });

export function stepShots(g) {
  const w = g.world, keep = [];
  for (const s of g.shots) {
    s.t++;
    if (s.stuck) { if (s.t < s.life && w.solid(s.sx, s.sy)) keep.push(s); continue; }
    if (s.t > s.life) { end(g, s, true); continue; }
    if (s.g) s.vy += s.g;
    if (s.home) steer(g, s);
    if (s.wobble) s.y += Math.sin(s.t * 0.3) * 0.8;
    if (s.trail && s.t % 2 === 0) g.fx.add(s.x, s.y, 0, 0, 14, s.trail, { size: 2, g: 0, glow: true });
    if (s.floor) { if (!crawl(g, s)) { g.fx.burst(s.x, s.y, 4, ['#8d8a9c']); continue; } }
    const n = s.floor ? 1 : Math.max(1, Math.ceil(Math.hypot(s.vx, s.vy) / 7));
    let alive = true;
    for (let k = 0; k < n && alive; k++) {
      if (!s.floor) {
        const ox = s.x, oy = s.y;
        s.x += s.vx / n; s.y += s.vy / n;
        const tx = Math.floor(s.x / TS), ty = Math.floor(s.y / TS);
        if (!s.ghost && w.solid(tx, ty)) {
          if (s.bounce > 0) {
            if (!s.fuse) s.bounce--;
            const sideways = w.solid(Math.floor(s.x / TS), Math.floor(oy / TS));
            if (sideways) s.vx *= -0.6; else { s.vy *= -0.5; s.vx *= 0.8; }
            s.x = ox; s.y = oy;
          } else if (s.stick) { s.x = ox; s.y = oy; s.sx = tx; s.sy = ty; s.stuck = true; break; }
          else { end(g, s, false); alive = false; break; }
        }
      }
      if (s.soft) continue;
      alive = s.bad ? versusPlayer(g, s) : versusCreatures(g, s);
    }
    if (alive) keep.push(s);
  }
  g.shots = keep;
}
function steer(g, s) {
  const t = s.bad ? g.player : g.nearestEnemy(s.x, s.y, 190);
  if (!t || (s.bad && t.dead)) return;
  const v = Math.hypot(s.vx, s.vy), a = Math.atan2(cy(t) - s.y, cx(t) - s.x), c = Math.atan2(s.vy, s.vx);
  let d = a - c; d = Math.atan2(Math.sin(d), Math.cos(d));
  const n = c + Math.max(-s.home, Math.min(s.home, d));
  s.vx = Math.cos(n) * v; s.vy = Math.sin(n) * v;
}
/** A ripple that follows the floor and stops at walls and drops. */
function crawl(g, s) {
  const w = g.world; s.x += s.vx;
  const tx = Math.floor(s.x / TS); let ty = Math.floor((s.y + 4) / TS);
  if (w.solid(tx, ty)) { if (w.solid(tx, ty - 1)) return false; ty--; }
  let n = 0; while (!w.floorAt(tx, ty + 1) && n++ < 2) ty++;
  if (n > 2) return false;
  s.y = (ty + 1) * TS - 7;
  if (s.t % 3 === 0) g.fx.add(s.x, s.y + 6, 0, -1.4, 18, '#b8b3c6', { size: 2 });
  return true;
}
function versusCreatures(g, s) {
  const b = box(s);
  for (const e of g.enemies) {
    if (e.dead || e.hidden || s.hits.has(e) || !overlap(b, e)) continue;
    s.hits.add(e);
    g.strike(e, s.dmg, { kb: s.kb, dir: Math.sign(s.vx) || 1, crit: s.crit, cls: s.cls, mult: s.mult, dot: s.dot });
    if (s.splash) { splash(g, s, e); return false; }
    if (--s.pierce <= 0) { end(g, s, false, true); return false; }
  }
  return true;
}
function versusPlayer(g, s) {
  const p = g.player;
  if (g.moteBody && g.moteBody.bait > 0 && overlap(box(s), { x: g.moteBody.x, y: g.moteBody.y, w: 12, h: 12 })) { end(g, s, false); return false; }
  if (p.dead || s.hits.has(p) || !overlap(box(s), p)) return true;
  const took = g.hitPlayer({ dmg: s.dmg, dir: Math.sign(s.vx) || 1, src: s.from, proj: s, dot: s.dot });
  if (!took) return true; // already dodging something
  s.hits.add(p);
  return !!s.floor; // a rolled shot is thrown back by reflect once the guard has judged it
}
export function reflect(g, s, dir) {
  s.bad = false; s.from = null; s.t = 0; s.hits = new Set(); s.vx = Math.abs(s.vx || 4) * 1.3 * dir; s.vy = -Math.abs(s.vy) * 0.6; s.dmg *= 2.5; s.cls = 'melee'; s.crit = 10; s.home = Math.max(s.home || 0, 0.08); s.floor = false; s.g = (s.g || 0) * 0.5;
  s.x = cx(g.player) + dir * 10; s.y = cy(g.player);
  if (!g.shots.includes(s)) g.shots.push(s);
}
function splash(g, s, first) {
  const R = s.splash;
  g.fx.burst(s.x, s.y, 14, [s.c1, s.c2], { speed: 2.6, glow: true });
  for (const e of g.enemies) if (e !== first && !e.dead && Math.hypot(cx(e) - s.x, cy(e) - s.y) < R + e.w / 2) g.strike(e, s.dmg * 0.6, { kb: s.kb, dir: Math.sign(cx(e) - s.x) || 1, crit: 0, cls: s.cls, dot: s.dot });
}
function end(g, s, aged, hit) {
  if (s.fuse) { g.explode(s.x, s.y, 4.3, s.dmg * (s.mult || 1)); return; }
  if (s.splash && !hit && !aged) { splash(g, s, null); return; }
  if (s.keep && !aged && Math.random() < s.keep) { g.drop(s.key === 'arrow' ? 'pine_arrow' : s.key, 1, s.x, s.y - 4); return; }
  g.fx.burst(s.x, s.y, 4, [s.c1 || '#c08a5e', s.c2 || '#8a5a3e'], { speed: 1.2, glow: !!s.glow });
}
