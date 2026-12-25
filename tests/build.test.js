import test from 'node:test';
import assert from 'node:assert/strict';
import { World, TS } from '../src/world/world.js';
import { T, W } from '../src/data/tiles.js';
import { ITEMS } from '../src/data/items.js';
import { Player } from '../src/entities/player.js';
import { Particles } from '../src/entities/particles.js';
import { Ball } from '../src/entities/ball.js';
import { Wires } from '../src/systems/wires.js';
import { growTree } from '../src/world/gen.js';
import { RNG } from '../src/core/rng.js';
import * as B from '../src/game/build.js';

const FLOOR = 30;
/** A flat world of loam with the player standing at tile (40, FLOOR - 1). */
function bench() {
  const w = new World(80, 60, 1);
  for (let x = 0; x < w.w; x++) { w.surface[x] = FLOOR; for (let y = FLOOR; y < w.h; y++) w.tiles[w.idx(x, y)] = T.loam; }
  w.waylamps = []; w.spawn = { x: 40, y: FLOOR - 1 }; w.horizon = 45; w.zones.kilnY = 55;
  const p = new Player(); p.x = 40 * TS + 2; p.y = FLOOR * TS - p.h;
  const g = {
    world: w, player: p, people: [], enemies: [], drops: [], fx: new Particles(), wires: new Wires(w), tick: 1, time: 0.3, flags: {}, boss: null, ball: null, settings: { smart: true }, said: [], panels: [], sounds: [], hooks: {},
    say(t) { this.said.push(t); }, sfx(n) { this.sounds.push(n); }, shake() {}, drop(id, n, x, y) { assert.ok(ITEMS[id], id); assert.ok(n > 0); this.drops.push({ id, n, x, y }); }, gain(id, n) { return n - p.give(id, n); },
    openPanel(name, data) { this.panels.push([name, data]); }, strike(e, d) { e.hp -= d; }, wound(n) { p.wax -= n; }, spawnBoss(key) { this.boss = { key }; return true; }, shards: () => 0, countLit: () => w.waylamps.filter((l) => l.lit).length,
    fell(id) { return this.drops.filter((d) => d.id === id).reduce((a, d) => a + d.n, 0); },
  };
  w.onChange = (x, y) => g.wires.touch(x, y);
  return g;
}
const at = (x, y) => ({ x: x * TS + 8, y: y * TS + 8 });
const put = (g, id, n = 1) => { g.player.slots[0] = { id, n }; g.player.sel = 0; return g.player.slots[0]; };
const best = { pick: 30, axe: 45 };
function digOut(g, x, y, tools = best) { for (let k = 0; k < 40 && g.world.tile(x, y); k++) if (!B.dig(g, x, y, tools)) return false; return !g.world.tile(x, y); }
const step = (g, n) => { for (let i = 0; i < n; i++) { g.tick++; B.stepWorld(g); } };

test('digging takes a few swings and leaves the block behind', () => {
  const g = bench();
  assert.ok(B.dig(g, 41, FLOOR, best));
  assert.equal(g.world.tile(41, FLOOR), T.loam);
  assert.ok(g.world.damage.get(g.world.idx(41, FLOOR)).f > 0.5);
  assert.ok(B.dig(g, 41, FLOOR, best));
  assert.equal(g.world.tile(41, FLOOR), 0);
  assert.equal(g.fell('loam'), 1);
});
test('a half-dug block heals if it is left alone', () => {
  const g = bench(); B.dig(g, 41, FLOOR, best); step(g, 700);
  assert.equal(g.world.damage.size, 0);
});
test('hard ore needs a better pick, and nothing out of reach can be dug', () => {
  const g = bench(); g.world.set(41, FLOOR, T.violane_ore); g.world.set(60, FLOOR, T.loam);
  assert.equal(B.dig(g, 41, FLOOR, best), false);
  assert.match(g.said[0], /better pick/);
  assert.equal(B.dig(g, 60, FLOOR, best), false);
  assert.ok(digOut(g, 41, FLOOR, { pick: 58 }));
});
test('a tree falls whole, whichever part is hit', () => {
  const g = bench(); g.world.set(42, FLOOR, T.fernturf);
  assert.ok(growTree(g.world, 42, FLOOR - 1, new RNG(4)));
  for (let k = 0; k < 9; k++) B.dig(g, 42, FLOOR - 3, best);
  for (let y = 0; y < FLOOR; y++) assert.equal(g.world.tile(42, y), 0);
  assert.ok(g.fell('pine_plank') >= 6); assert.ok(g.fell('glowpod') >= 1);
});
test('digging the soil out from under a tree brings it down', () => {
  const g = bench(); g.world.set(42, FLOOR, T.fernturf); growTree(g.world, 42, FLOOR - 1, new RNG(4));
  assert.ok(digOut(g, 42, FLOOR)); assert.equal(g.world.tile(42, FLOOR - 1), 0); assert.ok(g.fell('pine_plank') >= 6);
});
test('a full chest cannot be broken or undermined, an empty one can', () => {
  const g = bench(), w = g.world;
  w.putObject(42, FLOOR - 2, T.chest); const slots = new Array(40).fill(null); slots[3] = { id: 'amber', n: 2 }; w.chests.set(w.idx(42, FLOOR - 2), slots);
  assert.equal(B.dig(g, 43, FLOOR - 1, best), false);
  assert.equal(B.dig(g, 42, FLOOR, best), false);
  B.explode(g, 42 * TS, (FLOOR - 1) * TS, 3, 50);
  assert.equal(w.tile(42, FLOOR - 2), T.chest); assert.equal(w.tile(42, FLOOR), T.loam);
  slots[3] = null;
  assert.ok(digOut(g, 43, FLOOR - 1)); assert.equal(g.fell('chest'), 1); assert.equal(w.chests.size, 0);
});
test('a full chest stays put on a walkway, and on salt with nothing under it', () => {
  const g = bench(), w = g.world, full = () => { const s = new Array(40).fill(null); s[0] = { id: 'amber', n: 1 }; return s; };
  for (const x of [42, 43]) w.set(x, FLOOR - 1, T.platform);
  w.putObject(42, FLOOR - 3, T.chest); w.chests.set(w.idx(42, FLOOR - 3), full());
  assert.equal(B.dig(g, 42, FLOOR - 1, best), false);
  for (const x of [37, 38]) { w.set(x, FLOOR - 1, T.loam); w.set(x, FLOOR - 2, T.salt); }
  w.putObject(37, FLOOR - 4, T.chest); w.chests.set(w.idx(37, FLOOR - 4), full());
  assert.ok(digOut(g, 37, FLOOR - 1)); step(g, 60);
  assert.equal(w.tile(37, FLOOR - 2), T.salt); assert.equal(w.tile(37, FLOOR - 4), T.chest);
  for (let x = 34; x < 37; x++) w.set(x, FLOOR - 1, 0);
  w.putObject(34, FLOOR - 2, T.table); w.putObject(34, FLOOR - 4, T.chest); w.chests.set(w.idx(34, FLOOR - 4), full());
  assert.equal(B.dig(g, 34, FLOOR - 1, best), false); assert.equal(B.dig(g, 35, FLOOR, best), false);
});
test('things that lose their support come down, and chains of vine go with them', () => {
  const g = bench(), w = g.world;
  w.set(42, FLOOR - 4, T.fernturf); for (const k of [3, 2, 1]) w.set(42, FLOOR - k, T.vine);
  w.set(41, FLOOR - 1, T.bellroot, 2);
  digOut(g, 42, FLOOR - 4); for (const k of [3, 2, 1]) assert.equal(w.tile(42, FLOOR - k), 0);
  digOut(g, 41, FLOOR); assert.equal(g.fell('bellroot'), 1);
});
test('loose salt falls when it is undercut and stops on the floor', () => {
  const g = bench(), w = g.world;
  w.set(42, FLOOR - 4, T.loam); w.set(42, FLOOR - 5, T.salt); w.set(42, FLOOR - 6, T.salt);
  digOut(g, 42, FLOOR - 4); step(g, 60);
  assert.equal(w.tile(42, FLOOR - 1), T.salt); assert.equal(w.tile(42, FLOOR - 2), T.salt); assert.equal(w.tile(42, FLOOR - 5), 0);
});
test('smart digging clears a tunnel two tiles high and leaves furniture alone', () => {
  const g = bench(), w = g.world;
  w.set(41, FLOOR - 1, T.candle);
  for (const y of [1, 2]) w.set(43, FLOOR - y, T.loam);
  const aim = { x: g.player.x + 200, y: g.player.y + 14 }, seen = new Set();
  for (let k = 0; k < 30; k++) { const t = B.pickTarget(g, aim, true); if (!t) break; seen.add(t.x + ',' + t.y); B.dig(g, t.x, t.y, best); }
  assert.ok(seen.has('43,' + (FLOOR - 1)) && seen.has('43,' + (FLOOR - 2)));
  assert.equal(w.tile(41, FLOOR - 1), T.candle);
  assert.deepEqual(B.pickTarget(g, at(41, FLOOR - 1), true), { x: 41, y: FLOOR - 1 });
});
test('walls only come down with a hatchet in hand', () => {
  const g = bench(), w = g.world; w.setWall(41, FLOOR - 2, W.pine_wall);
  put(g, 'pine_pick'); assert.equal(B.pickTarget(g, at(41, FLOOR - 2), false), null); assert.equal(B.dig(g, 41, FLOOR - 2, best), false);
  put(g, 'pine_hatchet'); assert.ok(B.pickTarget(g, at(41, FLOOR - 2), false));
  B.dig(g, 41, FLOOR - 2, best); B.dig(g, 41, FLOOR - 2, best);
  assert.equal(w.wall(41, FLOOR - 2), 0); assert.equal(g.fell('pine_wall'), 1);
});
test('placing uses one, respects bodies and support, and refuses thin air', () => {
  const g = bench(), s = put(g, 'loam', 2);
  assert.equal(B.placeItem(g, s, at(40, FLOOR - 1), false), false);
  assert.equal(B.placeItem(g, s, at(43, FLOOR - 4), false), false);
  assert.ok(B.placeItem(g, s, at(42, FLOOR - 1), false)); assert.equal(s.n, 1);
  assert.ok(B.placeItem(g, s, at(42, FLOOR - 2), false)); assert.equal(g.player.slots[0], null);
});
test('smart placing works back toward the player from inside the ground', () => {
  const g = bench(), s = put(g, 'loam', 5), q = B.placeSpot(g, s, at(43, FLOOR + 2), true);
  assert.ok(q.ok); assert.equal(g.world.tile(q.x, q.y), 0);
});
test('furniture snaps to the floor and a chest arrives with slots', () => {
  const g = bench(), s = put(g, 'chest'), q = B.placeSpot(g, s, at(42, FLOOR - 2), false);
  assert.deepEqual([q.x, q.y, q.w, q.h, q.ok], [42, FLOOR - 2, 2, 2, true]);
  assert.ok(B.placeItem(g, s, at(42, FLOOR - 2), false));
  assert.equal(g.world.chests.get(g.world.idx(42, FLOOR - 2)).length, 40);
  assert.ok(B.interact(g, 43, FLOOR - 1)); assert.equal(g.panels[0][0], 'chest'); assert.equal(g.panels[0][1].slots.length, 40);
});
test('house walls go up over natural ones', () => {
  const g = bench(), w = g.world, s = put(g, 'pine_wall', 9);
  w.setWall(41, FLOOR - 2, W.loam_wall); w.setWall(42, FLOOR - 2, W.archive_wall);
  assert.ok(B.placeItem(g, s, at(41, FLOOR - 2), false)); assert.equal(w.wall(41, FLOOR - 2), W.pine_wall);
  assert.equal(B.placeItem(g, s, at(41, FLOOR - 2), false), false);
  assert.equal(B.placeItem(g, s, at(42, FLOOR - 2), false), false);
});
test('seeds want their own soil or a planter, and glowpods grow into trees', () => {
  const g = bench(), w = g.world; let s = put(g, 'rimecap_seed', 3);
  assert.equal(B.placeItem(g, s, at(42, FLOOR - 1), false), false);
  w.set(42, FLOOR - 1, T.planter); assert.ok(B.placeItem(g, s, at(42, FLOOR - 2), false));
  for (let k = 0; k < 60; k++) B.grow(g, w.idx(42, FLOOR - 2));
  assert.equal(w.meta[w.idx(42, FLOOR - 2)], 2);
  assert.ok(B.interact(g, 42, FLOOR - 2)); assert.equal(g.fell('rimecap'), 1); assert.equal(w.tile(42, FLOOR - 2), T.rimecap);
  s = put(g, 'glowpod', 1); w.set(38, FLOOR, T.fernturf); assert.ok(B.placeItem(g, s, at(38, FLOOR - 1), false));
  for (let k = 0; k < 60 && w.tile(38, FLOOR - 1) === T.sapling; k++) B.grow(g, w.idx(38, FLOOR - 1));
  assert.equal(w.tile(38, FLOOR - 1), T.trunk_pine);
});
test('filament goes down, comes back up, and a Liar is mended rather than pulled', () => {
  const g = bench(), s = put(g, 'filament', 30);
  for (let x = 38; x < 44; x++) assert.ok(B.placeItem(g, s, at(x, FLOOR - 3), false));
  assert.equal(s.n, 24);
  assert.ok(B.interact(g, 38, FLOOR - 3)); assert.equal(g.wires.has(38, FLOOR - 3), false); assert.equal(g.player.count('filament'), 25);
  g.world.liar = { x: 42, y: FLOOR - 3, kind: 'cut', since: 0 }; g.wires.dirty = true;
  assert.ok(B.interact(g, 42, FLOOR - 3)); assert.equal(g.world.liar, null); assert.ok(g.wires.has(42, FLOOR - 3));
});
test('doors open and close, but not on somebody', () => {
  const g = bench(), w = g.world; w.putObject(42, FLOOR - 3, T.door);
  B.interact(g, 42, FLOOR - 1); assert.equal(w.tile(42, FLOOR - 2), T.door_open); assert.equal(w.solid(42, FLOOR - 1), false);
  g.player.x = 42 * TS + 2; B.interact(g, 42, FLOOR - 1); assert.equal(w.tile(42, FLOOR - 1), T.door_open);
  g.player.x = 40 * TS; B.interact(g, 42, FLOOR - 1); assert.equal(w.tile(42, FLOOR - 1), T.door);
});
test('a bed remembers you and skips a quiet night', () => {
  const g = bench(); g.world.putObject(42, FLOOR - 2, T.bed);
  B.interact(g, 43, FLOOR - 1); assert.deepEqual(g.player.bed, { x: 42, y: FLOOR - 2 }); assert.equal(g.time, 0.3);
  g.time = 0.7; B.interact(g, 43, FLOOR - 1); assert.ok(g.time > 0.95);
  digOut(g, 43, FLOOR - 1); assert.equal(g.player.bed, null);
});
test('waylamps light and then open the map; boss places take their token', () => {
  const g = bench(), w = g.world; w.putObject(42, FLOOR - 4, T.waylamp_out); w.waylamps.push({ x: 42, y: FLOOR - 4, lit: false, name: 'Low Cross' });
  B.interact(g, 42, FLOOR - 2); assert.equal(w.waylamps[0].lit, true); assert.equal(w.tile(43, FLOOR - 1), T.waylamp);
  B.interact(g, 42, FLOOR - 2); assert.deepEqual(g.panels[0], ['map', { travel: true, from: 0 }]);
  w.putObject(36, FLOOR - 2, T.lectern); B.interact(g, 37, FLOOR - 1); assert.equal(g.boss, null);
  g.player.give('overdue_notice', 1); B.interact(g, 37, FLOOR - 1); assert.equal(g.boss.key, 'index'); assert.equal(g.player.count('overdue_notice'), 0);
});
test('candles are snuffed and relit', () => {
  const g = bench(), w = g.world; w.set(42, FLOOR - 1, T.candle); w.set(55, FLOOR - 1, T.candle);
  assert.ok(B.snuff(g, 42, FLOOR - 1)); assert.ok(B.snuff(g, 55, FLOOR - 1, true)); assert.equal(B.snuff(g, 42, FLOOR - 1), false);
  assert.equal(B.relight(g, 40, FLOOR - 1, 6), 1); assert.equal(w.tile(42, FLOOR - 1), T.candle); assert.equal(w.tile(55, FLOOR - 1), T.candle_out);
});
test('a swing cuts grass and jars in front, not behind', () => {
  const g = bench(), w = g.world; for (const x of [42, 38]) w.set(x, FLOOR - 1, T.jar);
  assert.equal(B.cutArc(g, g.player.x + 6, g.player.y + 14, 0, 32), 1);
  assert.equal(w.tile(42, FLOOR - 1), 0); assert.equal(w.tile(38, FLOOR - 1), T.jar); assert.ok(g.drops.length >= 1);
});
test('a blast opens the ground, spares hard rock and kicks the ball', () => {
  const g = bench(), w = g.world; w.set(50, FLOOR + 1, T.archive_brick); g.ball = new Ball(52 * TS, (FLOOR - 2) * TS);
  const e = { x: 50 * TS, y: (FLOOR - 2) * TS, w: 16, h: 16, hp: 100 }; g.enemies.push(e);
  B.explode(g, 50 * TS + 8, FLOOR * TS, 4.3, 70);
  assert.equal(w.tile(50, FLOOR), 0); assert.equal(w.tile(50, FLOOR + 1), T.archive_brick); assert.ok(e.hp < 60); assert.ok(g.ball.vx > 0); assert.equal(g.player.wax, 100);
});
test('solace turns up in deep shale only', () => {
  const g = bench(), w = g.world; w.zones.kilnY = 56; for (let y = 34; y < 57; y++) for (let x = 0; x < w.w; x++) w.set(x, y, T.shale);
  const n = B.seedSolace(g); assert.ok(n > 0);
  for (let y = 0; y < 34; y++) for (let x = 0; x < w.w; x++) assert.notEqual(w.tile(x, y), T.solace_ore);
});
test('Dreg answers when his jar is knocked on, and the ball can be picked up', () => {
  const g = bench(), n = { key: 'dreg', x: 0, y: 0, w: 12, h: 28 }; g.people.push(n); g.world.putObject(42, FLOOR - 3, T.dreg_jar);
  assert.ok(B.interact(g, 43, FLOOR - 2)); assert.deepEqual(g.panels[0], ['talk', n]);
  g.ball = new Ball(38 * TS, FLOOR * TS - 12); assert.ok(B.interact(g, 38, FLOOR - 1)); assert.equal(g.ball, null); assert.equal(g.player.count('cork_ball'), 1);
});
test('a long quiet spell in a real world breaks nothing', () => {
  const g = bench(); assert.doesNotThrow(() => step(g, 4000)); assert.equal(g.world.tile(40, FLOOR) !== 0, true);
});
test('a finger held on an open tile digs that tile, not the nearest one on the way', () => {
  const g = bench(), aim = at(42, FLOOR); put(g, 'pine_pick');
  assert.deepEqual(B.pickTarget(g, aim, true, true), { x: 42, y: FLOOR });
  const deep = B.pickTarget(g, at(42, FLOOR + 3), true, true); // buried, so the way there comes first
  assert.ok(deep && deep.y < FLOOR + 3);
});
