// Puts creatures into the world where it is dark, out of sight and nobody has built a town.
import { TS } from '../world/world.js';
import { T, WALLS } from '../data/tiles.js';
import { CREATURES } from '../data/creatures.js';
import { spawn } from '../entities/ai.js';
import { hitsSolid, cx, cy } from '../entities/physics.js';
import { clamp } from '../core/rng.js';

const rnd = Math.random;
const POOL = {};
for (const c of Object.values(CREATURES)) if (c.where) (POOL[c.where.zone] = POOL[c.where.zone] || []).push(c);

//                 cap, mean ticks between tries
const PACE = { surface: [3, 560], night: [6, 260], cave: [7, 140], fen: [8, 120], archive: [8, 120], kiln: [8, 105], sky: [5, 170] };
const LAMPS = new Set(['candle', 'hang_lantern', 'fen_lamp', 'rime_lamp', 'waylamp', 'great_lamp', 'smelter', 'amber_block'].map((k) => T[k]));
const LAMP_X = 9, LAMP_Y = 6;            // tiles a placed light keeps clear
const LAMP_CALM = 14 * TS;               // the Great Lamp keeps more
const TOWN = 40 * TS, TOWN_CALM = 26 * TS;
const SIDE = 48, OVER = 64;              // how far past the edge of the screen a creature must start
const FLOCK = { echobat: [2, 4] };
export const HUSH_CHANCE = 1 / 6;

export const isNight = (g) => (g.sky && g.sky.night !== undefined ? !!g.sky.night : g.time >= 0.66 && g.time < 0.95);
const folk = (g) => g.people.filter((n) => n.key !== 'dreg');

/** The world rectangle on screen, worked out the way the renderer's camera does. viewW and viewH are world pixels. */
export function viewBox(g, viewW = 640, viewH = 360) {
  const p = g.player, w = g.world;
  const x = clamp(cx(p) - viewW / 2 + (g.look?.x || 0), 16, Math.max(16, w.w * TS - viewW - 16));
  const y = clamp(cy(p) - viewH / 2 - 8 + (g.look?.y || 0), -400, w.h * TS - viewH - 8);
  return { x, y, w: viewW, h: viewH };
}

/** Bottom edge in pixels of the first standing room at or below a tile, or null. */
export function groundAt(world, tx, ty, w, h, down = 12) {
  const x = tx * TS + 8 - w / 2;
  for (let y = ty; y < ty + down; y++) {
    if (!world.inside(tx, y + 1)) return null;
    if (!world.floorAt(tx, y + 1)) continue;
    const foot = (y + 1) * TS;
    return hitsSolid(world, x, foot - h, w, h) ? null : foot;
  }
  return null;
}
function ceilingAt(world, tx, ty, w, h) {
  for (let y = ty; y > ty - 14 && y > 1; y--) {
    if (!world.solid(tx, y - 1)) continue;
    return world.solid(tx, y) || hitsSolid(world, tx * TS + 8 - w / 2, y * TS, w, h) ? null : y * TS + h;
  }
  return null;
}

/** Is there a lamp somebody lit close by? Looks at a small window of tiles only. */
export function lampNear(g, tx, ty) {
  const w = g.world;
  for (let y = Math.max(0, ty - LAMP_Y); y <= Math.min(w.h - 1, ty + LAMP_Y); y++) {
    for (let x = Math.max(0, tx - LAMP_X), i = y * w.w + x; x <= Math.min(w.w - 1, tx + LAMP_X); x++, i++) {
      const id = w.tiles[i];
      if (LAMPS.has(id) || (id === T.arc_lamp && g.wires && g.wires.level(x, y) > 0.3)) return true;
    }
  }
  return false;
}

/** Nothing walks out of thin air this close to the lamp, or between the houses once two people live there. */
export function inTown(g, x, y) {
  const l = g.world.lampAt;
  if (Math.hypot(x - (l.x * TS + 40), y - (l.y * TS + 56)) < LAMP_CALM) return true;
  const near = folk(g).filter((n) => Math.hypot(cx(n) - x, cy(n) - y) < TOWN);
  return near.length >= 2 && near.some((n) => Math.hypot(cx(n) - x, cy(n) - y) < TOWN_CALM);
}

function fits(g, c, tx, ty, zone, night) {
  const q = c.where, w = g.world;
  if (q.biome && w.biomeAt(tx).key !== q.biome) return false;
  if (zone === 'surface' && q.time && q.time !== 'any' && (q.time === 'night') !== night) return false;
  if (q.deep && (ty - w.surface[tx]) / Math.max(1, w.zones.kilnY - w.surface[tx]) < q.deep) return false;
  const wet = w.liquid(tx, ty) > 150 && w.liqType[w.idx(tx, ty)] === 0;
  return q.water ? wet : !wet || !!c.fly;
}
function pick(list) {
  let r = rnd() * list.reduce((s, c) => s + c.where.weight, 0);
  for (const c of list) if ((r -= c.where.weight) < 0) return c;
  return list[list.length - 1];
}

/** One random place beyond the edge of the screen. Returns the creatures made, or null. */
export function trySpawn(g, viewW, viewH) {
  const w = g.world, v = viewBox(g, viewW, viewH), p = g.player, here = w.zoneAt(cx(p) / TS, cy(p) / TS), night = isNight(g);
  let x, y;
  if (here === 'surface' || rnd() < 0.8) {
    x = rnd() < 0.5 ? v.x - SIDE - 16 - rnd() * 230 : v.x + v.w + SIDE + 16 + rnd() * 230;
    y = v.y + rnd() * v.h;
  } else { x = v.x + rnd() * v.w; y = rnd() < 0.5 ? v.y - OVER - 24 - rnd() * 110 : v.y + v.h + OVER + 24 + rnd() * 110; }
  const tx = Math.floor(x / TS); let ty = Math.floor(y / TS);
  if (tx < 4 || tx > w.w - 5) return null;
  if (here === 'surface') ty = w.surface[tx] - 7;
  ty = clamp(ty, 3, w.h - 6);
  if (w.solid(tx, ty)) return null;

  const zone = w.zoneAt(tx, ty);
  if (zone !== here && (here === 'surface' || zone === 'surface')) return null;
  const list = (POOL[zone] || []).filter((c) => fits(g, c, tx, ty, zone, night));
  if (!list.length) return null;
  const c = pick(list);

  let foot;
  if (c.fly || c.swim) foot = ty * TS + 8 + c.h / 2;
  else if (c.ai === 'dropper') foot = ceilingAt(w, tx, ty, c.w, c.h);
  else foot = groundAt(w, tx, ty, c.w, c.h, here === 'surface' ? 22 : 12);
  if (foot === null) return null;

  const px = tx * TS + 8, box = { x: px - c.w / 2, y: foot - c.h, w: c.w, h: c.h }, by = Math.floor((foot - c.h / 2) / TS);
  if (hitsSolid(w, box.x, box.y, box.w, box.h)) return null;
  if (box.x < v.x + v.w + SIDE && box.x + box.w > v.x - SIDE && box.y < v.y + v.h + OVER && box.y + box.h > v.y - OVER) return null;
  if (w.zoneAt(tx, by) !== zone) return null;                    // the floor turned out to be somewhere else
  const wall = WALLS[w.wall(tx, by)];
  if (wall.id && !wall.natural) return null;                     // somebody's room
  if (!c.fly && !c.swim && w.liquid(tx, by) > 40 && w.liqType[w.idx(tx, by)] === 1) return null;
  if (inTown(g, px, foot)) return null;
  if ((zone !== 'surface' || night) && lampNear(g, tx, by)) return null;
  if (zone === 'cave' || zone === 'archive') { const l = g.light?.at(tx, by); if (l !== null && l > 0.5) return null; }

  const made = [spawn(g, c.key, px, foot)], flock = FLOCK[c.key];
  if (flock) for (let n = flock[0] - 1 + Math.floor(rnd() * (flock[1] - flock[0] + 1)); n > 0; n--) {
    const ox = px + (px < cx(p) ? -1 : 1) * (14 + rnd() * 26) * n, oy = foot + (rnd() - 0.5) * 30;
    if (ox > 32 && ox < w.w * TS - 32 && !hitsSolid(w, ox - c.w / 2, oy - c.h, c.w, c.h)) made.push(spawn(g, c.key, ox, oy));
  }
  return made;
}

/** viewW and viewH are the size of the screen in world pixels. */
const GRACE = 1.2; // minutes of play
export function stepSpawner(g, viewW, viewH) {
  stepHush(g);
  const p = g.player;
  if (p.dead || g.finale || g.boss || g.enemies.some((e) => e.boss)) return;
  const night = isNight(g), here = g.world.zoneAt(cx(p) / TS, cy(p) / TS);
  if (g.minutes < GRACE && here === 'surface' && !night) return; // time to look around first
  const [cap0, gap0] = PACE[here === 'surface' && night ? 'night' : here];
  const loud = here === 'surface' && night && g.hush > 0.5;
  const live = folk(g).filter((n) => Math.hypot(cx(n) - cx(p), cy(n) - cy(p)) < TOWN).length;
  let cap = cap0, gap = gap0;
  if (night && (g.day || 0) < 2 && here === 'surface') cap = 5;  // the first nights teach, they do not punish
  if (loud) { cap = Math.round(cap * 1.6); gap /= 2; }
  if (live >= 2) { gap *= 1 + live * 0.8; cap = Math.max(2, cap - live); }
  if (rnd() * gap >= 1) return;
  if (g.enemies.reduce((n, e) => n + (e.d.where ? 1 : 0), 0) >= cap) return;
  for (let k = 0; k < 4; k++) if (trySpawn(g, viewW, viewH)) return;
}

// ------------------------------------------------------------ the Hush
/** Some nights, once Thornback is gone, the Dark leans in. One roll each nightfall. */
function stepHush(g) {
  const night = isNight(g);
  if (night && g.hushDay !== g.day) {
    g.hushDay = g.day;
    g.hushNight = !!g.flags.thornback && !g.finale && rnd() < HUSH_CHANCE;
    if (g.hushNight) { g.say('The Hush. Everything out there has stopped to listen.'); g.sfx('low'); }
  }
  if (!night && g.hushNight) { g.hushNight = false; g.say('The Hush lifts.'); }
  const want = (g.hushNight && night) || g.enemies.some((e) => e.key === 'snuffmother' && !e.leaving) ? 1 : 0;
  g.hush = g.hush || 0;
  g.hush += clamp(want - g.hush, -0.006, 0.006);
}

// ------------------------------------------------------------ swarms
const SWARM = { echobat: 1, snuffling: 1 };
const SEE = 96, CROWD = 24, NUDGE = 0.14, TOP = 3.1;
/** Boids. Runs before the creatures think, and only leans on those that are not mid-attack. */
export function swarm(g) {
  if (g.offering?.frozen(g.tick)) return;
  const flock = g.enemies.filter((e) => SWARM[e.key] && !e.dead);
  if (flock.length < 2) return;
  const push = flock.map((e) => {
    if (e.state !== 'idle' || e.wind || e.stun > 0) return null;
    let n = 0, ax = 0, ay = 0, mx = 0, my = 0, sx = 0, sy = 0;
    for (const o of flock) {
      if (o === e || o.key !== e.key) continue;
      const dx = cx(o) - cx(e), dy = cy(o) - cy(e), d = Math.hypot(dx, dy);
      if (d > SEE) continue;
      n++; mx += dx; my += dy; ax += o.vx; ay += o.vy;
      if (d < CROWD) { const f = 1 - d / CROWD, a = d > 0.01 ? Math.atan2(dy, dx) : e.id; sx -= Math.cos(a) * f; sy -= Math.sin(a) * f; }
    }
    if (!n) return null;
    let fx = (mx / n) * 0.0012 + (ax / n - e.vx) * 0.045 + sx * 0.32, fy = (my / n) * 0.0012 + (ay / n - e.vy) * 0.045 + sy * 0.32;
    const f = Math.hypot(fx, fy); if (f > NUDGE) { fx *= NUDGE / f; fy *= NUDGE / f; }
    return [fx, fy];
  });
  flock.forEach((e, i) => {
    if (!push[i]) return;
    const vx = e.vx + push[i][0], vy = e.vy + push[i][1], before = Math.hypot(e.vx, e.vy), v = Math.hypot(vx, vy), k = v > TOP && v > before ? Math.max(TOP, before) / v : 1;
    e.vx = vx * k; e.vy = vy * k;
  });
}
