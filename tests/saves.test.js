// Nothing that matters may be lost by closing the game at a bad moment.
import test from 'node:test';
import assert from 'node:assert/strict';
import { make, run, settings } from './helpers/world.js';
import { Game } from '../src/game/game.js';
import { World } from '../src/world/world.js';
import { T } from '../src/data/tiles.js';
import { MAGMA, WATER } from '../src/world/world.js';
import { stepLiquids } from '../src/world/liquid.js';
import { hitsSolid } from '../src/entities/physics.js';

const reload = (g) => Game.load(g.toSave(), { settings });
test('a sunshard on the ground is still there after a reload', () => {
  const g = make(7); g.drop('shard_morning', 1, g.player.x + 400, g.player.y); g.drop('loam', 5, g.player.x - 400, g.player.y);
  const b = reload(g); assert.deepEqual(b.drops.map((d) => [d.id, d.n]).sort(), [['loam', 5], ['shard_morning', 1]]);
  b.drops.forEach((d) => (d.t = 60 * 60 * 6 + 5)); run(b, 5); assert.deepEqual(b.drops.map((d) => d.id), ['shard_morning'], 'only ordinary things fade');
  for (let i = 0; i < 300; i++) b.drop('loam', 1, 900 + i * 30, 500); assert.ok(b.drops.some((d) => d.id === 'shard_morning'), 'pushed out by clutter');
});
test('closing the game in a boss fight gives the summons back', () => {
  for (const [key, token] of [['thornback', 'burr_effigy'], ['index', 'overdue_notice']]) {
    const g = make(7); g.spawnBoss(key); run(g, 5); const b = reload(g); assert.equal(b.boss, null); assert.equal(b.player.count(token), 1, key);
  }
  const calm = reload(make(7)); assert.equal(calm.player.count('burr_effigy'), 0);
});
test('a save made while melted wakes up at home with some wax', () => {
  const g = make(7), home = g.player.x; g.player.x += 900; g.wound(9999, 'fall'); run(g, 5);
  const b = reload(g); assert.ok(b.player.wax >= 50); assert.ok(Math.abs(b.player.x - home) < 40);
});
test('an ending nobody saw is shown on the next visit, once', () => {
  const g = make(7); g.flags.sunrise = true; g.flags.endingDue = { kind: 'held', upAt: 0, helped: 1, acts: { light: 2, bite: 0, fetch: 0, bait: 0, hide: 0 } };
  const b = reload(g), shown = []; b.ui = { ending: (_, d) => shown.push(d.kind), toast() {}, moteLine() {}, open() {}, close() {}, goal() {}, picked() {} };
  run(b, 90); assert.deepEqual(shown, ['held']);
});
test('Old Thornback never arrives inside the ground', () => {
  for (const seed of [3, 7]) { const g = make(seed), x0 = g.player.x; for (let i = -12; i <= 12; i++) { g.put(x0 + i * 48, g.player.y); g.boss = null; g.enemies = []; g.spawnBoss('thornback'); const e = g.boss; assert.ok(!hitsSolid(g.world, e.x, e.y, e.w, e.h - 1), `seed ${seed}, step ${i}`); } }
});
test('water and magma do not turn a chest to stone', () => {
  const w = new World(30, 20, 1); w.waylamps = []; for (let x = 0; x < 30; x++) for (let y = 12; y < 20; y++) w.tiles[w.idx(x, y)] = T.shale;
  for (const x of [9, 14]) for (let y = 8; y < 12; y++) w.tiles[w.idx(x, y)] = T.shale; w.putObject(11, 10, T.chest);
  const before = [[11, 10], [12, 10], [11, 11], [12, 11]].map(([x, y]) => w.tile(x, y));
  for (const [x, k] of [[10, MAGMA], [11, MAGMA], [12, WATER], [13, WATER]]) for (const y of [10, 11]) { const i = w.idx(x, y); w.liq[i] = 255; w.liqType[i] = k; w.wake?.(x, y); }
  for (let i = 0; i < 400; i++) stepLiquids(w, i); assert.deepEqual([[11, 10], [12, 10], [11, 11], [12, 11]].map(([x, y]) => w.tile(x, y)), before);
});
