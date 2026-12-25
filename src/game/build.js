// Hands on the world: digging, placing, touching things, and the slow changes that follow.
// Tile positions are written tx, ty or x, y in tiles. Functions that take a point in world pixels say so.
import { TS } from '../world/world.js';
import { T, TILES, W, WALLS } from '../data/tiles.js';
import { ITEMS } from '../data/items.js';
import { JAR_LOOT } from '../data/loot.js';
import { growTree } from '../world/gen.js';
import { stepLiquids } from '../world/liquid.js';
import { REACH } from '../entities/player.js';
import { overlap, lineClear, cx, cy } from '../entities/physics.js';
import { RNG, clamp } from '../core/rng.js';

const rnd = Math.random, int = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const BLAST_POWER = 58;       // a Blast Jar opens what a Greyiron Pick would
const FADE = 600;             // ticks before a half-dug block forgets it was touched
const HERB_SOIL = { bellroot: ['fernturf', 'loam'], saltbloom: ['salt'], emberleaf: ['emberturf', 'ash'], rimecap: ['rime'], fenbulb: ['fenturf', 'fenmud'] };
const TREE_SOIL = ['fernturf', 'loam', 'salt', 'rime', 'emberturf', 'ash'];
const NEAR = [[0, 0], [0, 1], [0, -1], [1, 0], [-1, 0], [1, 1], [-1, 1], [1, -1], [-1, -1]]; // a fingertip covers more than one tile

const midX = (x) => x * TS + 8;
const tileOf = (v) => Math.floor(v / TS);
const natural = (id) => id === 0 || WALLS[id].natural;

/** Say something at most once every three seconds, since digging repeats many times a second. */
function nag(g, text) {
  const n = g._nag;
  if (n && n.text === text && g.tick - n.tick < 180 && g.tick >= n.tick) return;
  g._nag = { text, tick: g.tick };
  g.say(text);
}
function apart(g, x, y) { return Math.hypot(midX(x) - cx(g.player), midX(y) - cy(g.player)); }
export const reachOk = (g, tx, ty) => g.world.inside(tx, ty) && apart(g, tx, ty) <= REACH + 8;

const emptyChest = (w, x, y) => { const o = w.origin(x, y), s = w.chests.get(w.idx(o.x, o.y)); return !s || s.every((v) => !v); };
/** Would taking this away leave a full chest or a lamp hanging in the air? Looks up through tables and the like. */
function holdsUp(w, x, y) {
  const low = w.origin(x, y);
  for (let i = 0; i < low.d.w; i++) {
    const X = low.x + i, Y = low.y - 1;
    if (!w.inside(X, Y) || !w.floorAt(X, Y + 1)) continue;
    const o = w.origin(X, Y);
    if (o.d.anchor !== 'floor' || o.y + o.d.h !== low.y) continue;
    if (o.d.fixed || (o.d.chest && !emptyChest(w, X, Y)) || (o.d.object && holdsUp(w, X, Y))) return true;
  }
  return false;
}
/** Walls only come down with the hatchet itself in hand, or a pick would eat the house behind you. */
const stripping = (g) => !!g.player.held && !!ITEMS[g.player.held.id].tool?.axe;

// ------------------------------------------------------------ choosing a tile to dig
/** aim is in world pixels. smart follows a ray and clears a tunnel tall enough to walk through. */
/** touchExact: a finger is resting on one tile. If that tile has an open side, it means that tile and nothing nearer. */
export function pickTarget(g, aim, smart, touchExact = false) {
  const w = g.world, p = g.player, ax = tileOf(aim.x), ay = tileOf(aim.y);
  const any = (x, y) => w.tile(x, y) !== 0 && !w.def(x, y).fixed;
  const exact = reachOk(g, ax, ay) && (any(ax, ay) || (stripping(g) && !w.tile(ax, ay) && w.wall(ax, ay))) ? { x: ax, y: ay } : null;
  if (!smart) return exact;
  if (touchExact && exact && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([x, y]) => !w.solid(ax + x, ay + y))) return exact;
  if (exact && any(ax, ay) && lineClear(w, cx(p), cy(p), midX(ax), midX(ay))) return exact;
  const a = Math.atan2(aim.y - cy(p), aim.x - cx(p)), c = Math.cos(a), s = Math.sin(a), side = Math.abs(c) * 10 + Math.abs(s) * 5;
  let best = null, far = Infinity;
  for (const lane of [0, -side, side]) {
    const ox = cx(p) - s * lane, oy = cy(p) + c * lane;
    for (let r = 0; r <= REACH; r += 4) {
      const x = tileOf(ox + c * r), y = tileOf(oy + s * r), d = w.def(x, y);
      if (!w.inside(x, y)) break;
      if (!((d.solid && d.tex) || d.tree)) continue; // furniture and doors only go when pointed at
      if (r < far - 0.1 && reachOk(g, x, y)) { best = { x, y }; far = r; }
      break;
    }
  }
  return best || exact;
}

// ------------------------------------------------------------ digging
const chips = (g, x, y, d, n = 4) => g.fx.burst(midX(x), midX(y), n, [d.map || '#8a7a80', d.tex?.ramp[1] || '#5a4c5c'], { speed: 1.5, solid: true });
function knock(g, i, by) {
  const w = g.world, hit = w.damage.get(i) || { f: 0, t: 0 };
  hit.f += by; hit.t = g.tick;
  w.damage.set(i, hit);
  return hit.f >= 0.999;
}

/** One swing of the best tools at hand. Returns whether it did anything. */
export function dig(g, tx, ty, { pick = 0, axe = 0 } = {}) {
  const w = g.world;
  if (!reachOk(g, tx, ty)) return false;
  const d = w.def(tx, ty), speed = 1 + g.player.stat('dig');
  if (!d.id) return stripWall(g, tx, ty, axe, speed);
  if (d.fixed) return false;
  if (d.tree && d.tool === 'axe') {
    if (!axe) { nag(g, 'You need a hatchet for that.'); return false; }
    const base = treeBase(w, tx, ty);
    g.sfx('wood'); chips(g, tx, ty, d, 3);
    if (knock(g, w.idx(tx, base), (axe / d.hp) * speed)) breakAt(g, tx, ty);
    return true;
  }
  const force = pick || (d.solid && d.tex ? 0 : axe) || (d.plant || d.jar ? 5 : 0); // bare hands can pick a flower
  if (!force) { nag(g, 'You need a pick for that.'); return false; }
  if (d.power > force) {
    g.sfx('low');
    nag(g, d.key === 'seal' ? 'No pick will move this. The writing on the wall might.' : 'That needs a better pick.');
    return false;
  }
  if (d.chest && !emptyChest(w, tx, ty)) { nag(g, 'It still has things in it.'); return false; }
  if (holdsUp(w, tx, ty)) { g.sfx('low'); nag(g, 'Something is standing on that.'); return false; }
  const o = w.origin(tx, ty);
  g.sfx(d.key.endsWith('_ore') ? 'ore' : d.tex?.style === 'plank' || (d.object && !d.plant && !d.jar) ? 'wood' : d.hp >= 75 ? 'rock' : 'dig');
  chips(g, tx, ty, d, 3);
  if (knock(g, w.idx(o.x, o.y), (force / d.hp) * speed)) breakAt(g, tx, ty);
  return true;
}
function stripWall(g, x, y, axe, speed) {
  const w = g.world, d = WALLS[w.wall(x, y)];
  if (!d.id || !axe || !stripping(g)) return false;
  if (d.power > axe) { g.sfx('low'); nag(g, 'That wall needs a better hatchet.'); return false; }
  g.sfx('wood');
  if (!knock(g, w.idx(x, y), (axe / 60) * speed)) return true;
  w.damage.delete(w.idx(x, y)); w.setWall(x, y, 0);
  if (!d.natural && ITEMS[d.key]) g.drop(d.key, 1, midX(x), midX(y));
  settle(g, x, y);
  return true;
}

function treeBase(w, x, y) { const id = w.tile(x, y); while (w.tile(x, y + 1) === id) y++; return y; }
function fell(g, x, y) {
  const w = g.world, d = w.def(x, y), base = treeBase(w, x, y);
  let top = base, n = 0;
  for (let k = base; w.tile(x, k) === d.id; k--) { top = k; n += 1 + (d.tool === 'axe' && rnd() < 0.5 ? 1 : 0); }
  for (let k = base; k >= top; k--) { w.set(x, k, 0); if (k % 2) chips(g, x, k, d, 2); }
  for (let piles = Math.min(3, n), left = n, k = 0; k < piles; k++) { const m = k === piles - 1 ? left : Math.ceil(n / piles); left -= m; if (m > 0) g.drop(d.drop, m, midX(x), midX(base - Math.floor((k * (base - top)) / 3))); }
  if (d.tree === 'pine') g.drop('glowpod', int(1, 3), midX(x), midX(top));
  g.sfx('break'); g.wires?.touch(x, base);
  settle(g, x, base);
}

function weighted(pool) { let r = rnd() * pool.reduce((a, e) => a + e[0], 0); return pool.find((e) => (r -= e[0]) < 0) || pool[0]; }
/** What a tile leaves behind, as [id, n] pairs. */
function spoils(g, d, x, y, meta) {
  const w = g.world;
  if (d.herb) return meta >= 2 ? [[d.key, 1], ...(rnd() < 0.7 ? [[d.key + '_seed', int(1, 2)]] : [])] : [[d.key + '_seed', 1]];
  if (d.jar) {
    const pool = JAR_LOOT[y > w.zones.kilnY ? 'kiln' : y > w.horizon + 40 ? 'deep' : 'any'], out = [];
    for (let k = rnd() < 0.3 ? 2 : 1; k > 0; k--) { const e = weighted(pool); out.push([e[1], int(e[2], e[3])]); }
    return out;
  }
  if (d.fiber) return rnd() < 0.7 ? [['fiber', 1]] : [];
  return ITEMS[d.drop] ? [[d.drop, 1]] : [];
}

/** Take a tile, object or whole tree out of the world. opts: quiet, spill (0..1 chance that it drops anything). */
export function breakAt(g, x, y, { quiet = false, spill = 1 } = {}) {
  const w = g.world, d = w.def(x, y);
  if (!d.id || !w.inside(x, y) || d.fixed || d.power >= 999) return false;
  if (d.tree) { fell(g, x, y); return true; }
  if (d.chest && !emptyChest(w, x, y)) return false;
  const o = w.origin(x, y), loot = spoils(g, d, x, y, w.meta[w.idx(x, y)]);
  if (d.w * d.h > 1) w.clearObject(x, y); else w.set(x, y, 0);
  if (d.chest) w.chests.delete(w.idx(o.x, o.y));
  if (d.bed && g.player.bed && g.player.bed.x === o.x && g.player.bed.y === o.y) { g.player.bed = null; g.say('Your bed is gone. You will wake at the Great Lamp.'); }
  if (rnd() < spill) for (const [id, n] of loot) g.drop(id, n, (o.x + d.w / 2) * TS, (o.y + d.h / 2) * TS);
  if (!quiet) { g.sfx(d.plant ? 'dig' : 'break'); chips(g, x, y, d, d.plant ? 3 : 7); }
  for (let j = 0; j < d.h; j++) for (let i = 0; i < d.w; i++) { g.wires?.touch(o.x + i, o.y + j); settle(g, o.x + i, o.y + j); }
  return true;
}
/** After a change at (x, y): whatever leaned on it comes down. */
function settle(g, x, y) {
  const w = g.world;
  for (const [i, j] of [[0, 0], [0, -1], [0, 1], [-1, 0], [1, 0]]) {
    const X = x + i, Y = y + j, d = w.def(X, Y);
    if (!d.id || !w.inside(X, Y)) continue;
    if (d.falls) { wakeSand(g, X, Y); continue; }
    if (d.tree) { if (!w.solid(X, treeBase(w, X, Y) + 1)) fell(g, X, Y); continue; }
    if ((d.solid && d.tex) || d.fixed) continue;
    const o = w.origin(X, Y);
    if (!w.supported(o.x, o.y, d.id)) breakAt(g, X, Y, { quiet: true });
  }
}

// ------------------------------------------------------------ loose salt
function wakeSand(g, x, y) { (g._loose ||= new Set()).add(g.world.idx(x, y)); }
function stepSand(g) {
  const w = g.world, loose = g._loose;
  if (!loose || !loose.size) return;
  const list = [...loose].sort((a, b) => b - a);
  loose.clear();
  for (const i of list) {
    const x = i % w.w, y = Math.floor(i / w.w), id = w.tiles[i];
    if (!TILES[id].falls || y >= w.h - 2 || w.solid(x, y + 1) || holdsUp(w, x, y)) continue;
    const under = w.def(x, y + 1);
    if (under.platform || under.tree || under.fixed) continue; // these hold it up
    if (under.id && !under.soft) { breakAt(g, x, y, { quiet: true }); continue; } // no room, so it spills
    w.set(x, y, 0); w.set(x, y + 1, id);
    wakeSand(g, x, y + 1);
    settle(g, x, y);
  }
}

// ------------------------------------------------------------ placing
const plantOf = (it) => (it.plant ? it.plant : it.type === 'seed' ? it.place : null);
function soilOk(w, x, y, key) {
  const soil = w.soilKey(x, y);
  return key === 'sapling' ? TREE_SOIL.includes(soil) : soil === 'planter' || HERB_SOIL[key].includes(soil);
}
function bodyIn(g, x, y, d) {
  const box = { x: x * TS, y: y * TS, w: d.w * TS, h: d.h * TS };
  if (overlap(box, g.player, -0.5)) return true;
  return g.people.some((n) => overlap(box, n, -0.5)) || g.enemies.some((e) => !e.d?.ghost && !e.dead && overlap(box, e, -0.5));
}
function fits(g, x, y, d, key) {
  const w = g.world;
  if (!w.canPlace(x, y, d.id)) return false;
  if (d.plant && !soilOk(w, x, y, key)) return false;
  return !(d.solid && bodyIn(g, x, y, d));
}
function wallFits(w, x, y, id) {
  const now = w.wall(x, y), d = w.def(x, y);
  if (now === id || !natural(now) || (d.solid && d.tex) || WALLS[now].power) return false;
  if (now) return true;
  return NEAR.slice(1, 5).some(([i, j]) => w.wall(x + i, y + j) || w.tile(x + i, y + j)) || !!d.id;
}
/** Where the held item would go. null when it is not something you place. aim is in world pixels. */
export function placeSpot(g, slot, aim, smart) {
  const it = slot && ITEMS[slot.id];
  if (!it) return null;
  const w = g.world, p = g.player, ax = tileOf(aim.x), ay = tileOf(aim.y);
  let test, d = { w: 1, h: 1 };
  if (it.type === 'wire') test = (x, y) => !g.wires.has(x, y);
  else if (it.placeWall) test = (x, y) => wallFits(w, x, y, W[it.placeWall]);
  else {
    const key = plantOf(it) || it.place;
    if (!key || T[key] === undefined) return null;
    d = TILES[T[key]];
    test = (x, y) => fits(g, x, y, d, key);
  }
  // the cursor marks the middle of the bottom row, or the top row for things that hang
  const from = (tx, ty) => ({ x: tx - ((d.w - 1) >> 1), y: d.anchor === 'ceil' ? ty : ty - d.h + 1, w: d.w, h: d.h, ok: false });
  const near = (s) => apart(g, s.x + (d.w - 1) / 2, s.y + (d.h - 1) / 2) <= REACH + 8 + d.h * 4;
  const slide = d.object || d.plant ? (d.anchor === 'ceil' ? [0, -1, -2, 1] : d.anchor === 'floor' ? [0, 1, 2, -1, -2] : [0]) : [0];
  const attempt = (tx, ty, moves) => { for (const m of moves) { const s = from(tx, ty + m); if (w.inside(s.x, s.y) && near(s) && test(s.x, s.y)) { s.ok = true; return s; } } return null; };
  const hit = attempt(ax, ay, slide);
  if (hit || !smart || it.type === 'wire') return hit || from(ax, ay);
  // work back from the thumb toward the player until something fits
  const dx = aim.x - cx(p), dy = aim.y - cy(p), len = Math.hypot(dx, dy) || 1;
  for (let r = Math.min(len, REACH); r > 4; r -= 6) { const s = attempt(tileOf(cx(p) + (dx / len) * r), tileOf(cy(p) + (dy / len) * r), slide); if (s) return s; }
  return from(ax, ay);
}
function spend(g, slot) {
  const p = g.player, i = p.slots.indexOf(slot);
  if (i < 0) { p.take(slot.id, 1); return; }
  if (--slot.n <= 0) p.slots[i] = null;
}
export function placeItem(g, slot, aim, smart) {
  const s = placeSpot(g, slot, aim, smart);
  if (!s || !s.ok) return false;
  const w = g.world, it = ITEMS[slot.id];
  if (it.type === 'wire') { if (!g.wires.add(s.x, s.y)) return false; g.sfx('tick'); }
  else if (it.placeWall) { w.damage.delete(w.idx(s.x, s.y)); w.setWall(s.x, s.y, W[it.placeWall]); g.sfx('place'); }
  else {
    const key = plantOf(it) || it.place, d = TILES[T[key]];
    if (d.w * d.h > 1) w.putObject(s.x, s.y, d.id); else w.set(s.x, s.y, d.id, 0);
    if (d.chest) w.chests.set(w.idx(s.x, s.y), new Array(d.chest).fill(null));
    if (d.falls) wakeSand(g, s.x, s.y);
    for (let j = 0; j < d.h; j++) for (let i = 0; i < d.w; i++) g.wires?.touch(s.x + i, s.y + j);
    g.sfx(d.light ? 'light' : 'place');
  }
  spend(g, slot);
  return true;
}

// ------------------------------------------------------------ touching things
/** Use whatever is at or right beside this tile. Returns whether anything answered. */
export function interact(g, tx, ty) {
  const w = g.world, p = g.player, b = g.ball;
  if (b && Math.abs(cx(b) - midX(tx)) < 18 && Math.abs(cy(b) - midX(ty)) < 18 && Math.hypot(cx(b) - cx(p), cy(b) - cy(p)) < REACH) { g.ball = null; g.gain('cork_ball', 1); g.sfx('pick'); return true; }
  const holding = p.held && ITEMS[p.held.id].type === 'wire';
  const near = NEAR.map(([i, j]) => [tx + i, ty + j]).filter(([x, y]) => w.inside(x, y) && apart(g, x, y) <= REACH + 26);
  if (holding) {
    for (const [x, y] of near) if (w.def(x, y).key === 'gate') return touch(g, x, y);
    for (const [x, y] of near) if (g.wires.has(x, y)) return pluck(g, x, y);
  }
  for (const [x, y] of near) if (touch(g, x, y)) return true;
  return false;
}
function pluck(g, x, y) {
  const at = g.wires.probe(x, y);
  if (at === 'liar') { g.wires.mend(x, y); g.sfx('zap'); g.fx.burst(midX(x), midX(y), 18, ['#ffdf74', '#d9c8ff'], { glow: true, speed: 2.4 }); g.say('Mended. The current runs stronger for a while.'); g.flags.mended = true; return true; }
  if (at === 'near') { g.sfx('zap'); nag(g, 'It crackles here. The lie is close by.'); return true; }
  g.wires.remove(x, y); g.gain('filament', 1); g.sfx('tick');
  return true;
}
function touch(g, x, y) {
  const w = g.world, d = w.def(x, y), o = w.origin(x, y);
  if (!d.id) return false;
  if (d.chest) { g.openPanel('chest', { i: w.idx(o.x, o.y), x: o.x, y: o.y, name: d.name, slots: chestAt(w, o) }); g.sfx('click'); return true; }
  if (d.door) return swing(g, o, d);
  if (d.bed) return rest(g, o);
  if (d.station) { g.openPanel('bag', { craft: true, station: d.station }); g.sfx('click'); return true; }
  if (d.waylamp) return waylamp(g, o, d);
  if (d.greatlamp) return greatLamp(g);
  if (d.lectern) return rite(g, o, 'overdue_notice', 'index', 'The lectern has a slot for an Overdue Notice.');
  if (d.furnace) return rite(g, o, 'kindling_key', 'kilnheart', 'Cold. There is a keyhole, and it is warm.');
  if (d.cipher) { g.say('The writing turns as the lights in the room change.'); return true; }
  if (d.key === 'dreg_jar') { const n = g.people.find((q) => q.key === 'dreg'); if (n) { g.openPanel('talk', n); g.talking = n; } return !!n; }
  if (d.key === 'gate') { g.say('This gate now says ' + g.wires.cycleGate(x, y) + '.'); g.sfx('tick'); return true; }
  if (d.id === T.candle_out) { w.set(x, y, T.candle); g.sfx('light'); return true; }
  if (d.jar) return breakAt(g, x, y);
  if (d.herb && w.meta[w.idx(x, y)] >= 2) return harvest(g, x, y, d);
  return false;
}
function chestAt(w, o) {
  const i = w.idx(o.x, o.y);
  if (!w.chests.has(i)) w.chests.set(i, new Array(40).fill(null));
  return w.chests.get(i);
}
function harvest(g, x, y, d) {
  const w = g.world;
  if (w.soilKey(x, y) !== 'planter') return breakAt(g, x, y);
  g.drop(d.key, 1, midX(x), midX(y));
  if (rnd() < 0.4) g.drop(d.key + '_seed', 1, midX(x), midX(y));
  w.set(x, y, d.id, 0); g.sfx('dig'); // a planter keeps the root
  return true;
}
function swing(g, o, d) {
  const w = g.world, closing = d.id === T.door_open, to = closing ? T.door : T.door_open;
  if (closing && bodyIn(g, o.x, o.y, TILES[T.door])) { nag(g, 'Somebody is in the doorway.'); return true; }
  for (let j = 0; j < 3; j++) w.set(o.x, o.y + j, to, j);
  g.sfx('wood');
  return true;
}
function rest(g, o) {
  const p = g.player;
  p.bed = { x: o.x, y: o.y };
  const night = g.time > 0.6 && g.time < 0.97;
  if (!night) { g.say('You will wake here after you melt.'); return true; }
  const loud = g.boss || g.enemies.some((e) => !e.dead && Math.hypot(cx(e) - cx(p), cy(e) - cy(p)) < 420);
  if (loud) { g.say('You cannot sleep with that out there. You will still wake here.'); return true; }
  g.time = 0.985; p.rest = Math.max(p.rest, 600);
  g.sfx('bell'); g.say('You sleep through the worst of it.');
  return true;
}
function waylamp(g, o, d) {
  const w = g.world, i = w.waylamps.findIndex((l) => l.x === o.x && l.y === o.y);
  if (d.id === T.waylamp) { g.openPanel('map', { travel: true, from: i }); g.sfx('click'); return true; }
  w.putObject(o.x, o.y, T.waylamp);
  if (i >= 0) w.waylamps[i].lit = true;
  g.wires?.touch(o.x, o.y); g.wires?.touch(o.x + 1, o.y + 3);
  g.sfx('light'); g.sfx('bell'); g.fx.burst((o.x + 1) * TS, (o.y + 1) * TS, 30, ['#fff0b0', '#ffc24f'], { glow: true, speed: 2.6, g: 0.02 });
  g.say((i >= 0 ? w.waylamps[i].name : 'The Waylamp') + ' is lit. Touch a lit lamp to step to another.');
  return true;
}
function greatLamp(g) {
  if (g.setShard?.()) return true;
  const home = g.shards();
  if (g.countLit()) { g.openPanel('map', { travel: true, from: -1 }); g.sfx('click'); }
  else g.say(home ? `${home} of its 4 shards are home.` : 'It is built to hold four shards of the sun. It is holding none.');
  return true;
}
function rite(g, o, id, boss, hint) {
  if (g.boss) return true;
  if (!g.player.count(id)) { g.say(hint); return true; }
  g.player.take(id, 1);
  g.spawnBoss(boss, (o.x + 1.5) * TS, (o.y - 7) * TS);
  return true;
}

// ------------------------------------------------------------ swings, light and blasts
/** Grass, vines and jars inside a swing. (x, y) is the shoulder in world pixels. Returns how many were cut. */
export function cutArc(g, x, y, ang, reach) {
  const w = g.world, R = reach + 8;
  let n = 0;
  for (let ty = tileOf(y - R); ty <= tileOf(y + R); ty++) for (let tx = tileOf(x - R); tx <= tileOf(x + R); tx++) {
    const d = w.def(tx, ty);
    if (!((d.fiber && d.soft) || d.jar || d.key === 'stalactite')) continue;
    const dx = midX(tx) - x, dy = midX(ty) - y;
    if (Math.hypot(dx, dy) > R) continue;
    const turn = Math.atan2(dy, dx) - ang;
    if (Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn))) < 1.15 && breakAt(g, tx, ty)) n++;
  }
  return n;
}
/** Put a candle out. (x, y) in tiles. */
export function snuff(g, x, y, quiet) {
  if (g.world.tile(x, y) !== T.candle) return false;
  g.world.set(x, y, T.candle_out);
  g.fx.burst(midX(x), y * TS + 3, 5, ['#8a86a0', '#5a5870'], { speed: 0.6, up: 0.8, g: -0.03 });
  if (!quiet) g.sfx('snuff');
  return true;
}
/** Relight snuffed candles within r of (x0, y0), all in tiles. Returns how many caught. */
export function relight(g, x0, y0, r) {
  const w = g.world, q = Math.ceil(r);
  let n = 0;
  for (let ty = y0 - q; ty <= y0 + q; ty++) for (let tx = x0 - q; tx <= x0 + q; tx++) {
    if (w.tile(tx, ty) !== T.candle_out || Math.hypot(tx - x0, ty - y0) > r) continue;
    w.set(tx, ty, T.candle); n++;
    g.fx.burst(midX(tx), ty * TS + 3, 5, ['#ffb45a', '#fff3c4'], { glow: true, speed: 1 });
  }
  if (n) g.sfx('light');
  return n;
}
/** (x, y) in world pixels, r in tiles. */
export function explode(g, x, y, r, dmg) {
  const w = g.world, x0 = tileOf(x), y0 = tileOf(y), q = Math.ceil(r), R = r * TS;
  for (let ty = y0 - q; ty <= y0 + q; ty++) for (let tx = x0 - q; tx <= x0 + q; tx++) {
    if (Math.hypot(tx - x0, ty - y0) > r) continue;
    const d = w.def(tx, ty);
    if (!d.id || d.power > BLAST_POWER || d.chest || holdsUp(w, tx, ty)) continue;
    breakAt(g, tx, ty, { quiet: true, spill: 0.8 });
  }
  for (const e of [...g.enemies]) {
    const d = Math.hypot(cx(e) - x, cy(e) - y) - e.w / 2;
    if (!e.dead && d < R) g.strike(e, dmg * (1 - 0.4 * clamp(d / R, 0, 1)), { kb: 8, dir: Math.sign(cx(e) - x) || 1, cls: 'none' });
  }
  const p = g.player, away = Math.hypot(cx(p) - x, cy(p) - y);
  if (!p.dead && away < R) { g.wound(Math.round(34 * (1 - 0.5 * (away / R))), 'the blast'); p.vx += (Math.sign(cx(p) - x) || 1) * 4; p.vy -= 4; }
  if (g.ball && Math.hypot(cx(g.ball) - x, cy(g.ball) - y) < R * 1.4) g.ball.kick(Math.atan2(cy(g.ball) - y - 10, cx(g.ball) - x), 13);
  g.sfx('boom'); g.shake(9);
  g.fx.burst(x, y, 44, ['#ffdf74', '#ee5f1c', '#5a4c5c'], { speed: 5, glow: true, life: 40, size: 2 });
}

// ------------------------------------------------------------ the world on its own time
export function stepWorld(g) {
  const w = g.world;
  if (!w.onWash) w.onWash = (x, y) => g.drop('candle', 1, midX(x), midX(y));
  if (!w.onFuse) w.onFuse = (x, y) => { if (reachOk(g, x, y) || apart(g, x, y) < 400) { g.sfx('snuff'); g.fx.burst(midX(x), midX(y), 5, ['#cfd6ff', '#8a86a0'], { speed: 1, up: 1, g: -0.03 }); } settle(g, x, y); };
  if (g.tick % 2 === 0) stepLiquids(w, g.tick >> 1, 4000);
  if (g.tick % 3 === 0) stepSand(g);
  if (g.tick % 60 === 0) for (const [i, d] of w.damage) if (g.tick - (d.t || 0) > FADE || d.t > g.tick) w.damage.delete(i);
  for (let k = Math.ceil((w.w * w.h) / 7000); k > 0; k--) grow(g, Math.floor(rnd() * w.tiles.length));
}
const GROWN = { fernturf: ['fernblade', 'bellroot'], emberturf: ['emberblade', 'emberleaf'], rime: ['rimeblade', 'rimecap'], salt: [null, 'saltbloom'], fenturf: ['fenreed', 'fenbulb'] };
/** One cell gets a moment to change. Each is visited about once every two minutes. */
export function grow(g, i) {
  const w = g.world, d = TILES[w.tiles[i]];
  if (!d.id) return;
  const x = i % w.w, y = Math.floor(i / w.w);
  if (d.herb) { if (w.meta[i] < 2 && rnd() < (w.soilKey(x, y) === 'planter' ? 0.9 : 0.5)) { w.meta[i]++; w.onChange?.(x, y); } return; }
  if (d.key === 'sapling') { if (rnd() < 0.6) growTree(w, x, y, new RNG((rnd() * 1e9) | 0)); return; }
  if (d.turf) {
    const open = !w.solid(x, y - 1) || !w.solid(x + 1, y) || !w.solid(x - 1, y) || !w.solid(x, y + 1);
    if (!open) { w.set(x, y, T[d.base]); return; }
  } else if ((d.key === 'loam' || d.key === 'ash' || d.key === 'fenmud') && (d.key === 'fenmud' || y < w.horizon)) {
    const turf = { loam: 'fernturf', ash: 'emberturf', fenmud: 'fenturf' }[d.key];
    if (!w.solid(x, y - 1) && NEAR.slice(1).some(([a, b]) => w.tile(x + a, y + b) === T[turf])) w.set(x, y, T[turf]);
    return;
  }
  const kinds = GROWN[d.key];
  if (!kinds || y < 2 || w.tile(x, y - 1) || w.liquid(x, y - 1) || (d.key !== 'fenturf' && (y > w.horizon || w.wall(x, y - 1)))) return;
  const r = rnd(), away = apart(g, x, y) > 640 && Math.abs(x - w.spawn.x) > 24;
  if (r < 0.02) w.set(x, y - 1, T[kinds[1]], 0);
  else if (r < 0.06 && away && d.key !== 'fenturf') growTree(w, x, y - 1, new RNG((rnd() * 1e9) | 0));
  else if (r < 0.35 && kinds[0]) w.set(x, y - 1, T[kinds[0]], int(0, 7));
}
/** Solace crystallises in deep shale once the Index is gone. Returns how many blocks turned. */
export function seedSolace(g) {
  const w = g.world, area = (w.w * w.h) / 414000, top = Math.floor(w.h * 0.6), low = w.zones.kilnY - 2;
  let n = 0;
  for (let k = 0; k < 2600 * area && n < 760 * area; k++) {
    let x = int(4, w.w - 6), y = int(top, low);
    if (w.tile(x, y) !== T.shale) continue;
    for (let s = int(4, 8); s > 0; s--) {
      for (const [a, b] of [[0, 0], [1, 0], [0, 1]]) if (w.tile(x + a, y + b) === T.shale) { w.set(x + a, y + b, T.solace_ore); n++; }
      x += int(-1, 1); y += int(-1, 1);
    }
  }
  return n;
}
