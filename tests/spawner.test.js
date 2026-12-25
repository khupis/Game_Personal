import test from 'node:test';
import assert from 'node:assert/strict';
import { generate } from '../src/world/gen.js';
import { TS } from '../src/world/world.js';
import { T, WALLS } from '../src/data/tiles.js';
import { Light } from '../src/world/light.js';
import { Player } from '../src/entities/player.js';
import { Particles } from '../src/entities/particles.js';
import { hitsSolid, cx, cy } from '../src/entities/physics.js';
import { spawn } from '../src/entities/ai.js';
import { Read } from '../src/systems/read.js';
import { Offering } from '../src/systems/offering.js';
import { stepSpawner, trySpawn, swarm, viewBox, inTown, lampNear, isNight } from '../src/game/spawner.js';
import { summon, stepMinions, minionCap } from '../src/game/minions.js';

const run = (it) => { let r; do r = it.next(); while (!r.done); return r.value; };
const world = run(generate(7, 'small'));
const VW = 640, VH = 360;

function game(o = {}) {
  const p = new Player(); p.recalc();
  p.x = world.spawn.x * TS; p.y = (world.spawn.y + 1) * TS - p.h;
  const g = {
    world, player: p, people: [], enemies: [], minions: [], drops: [], shots: [], fx: new Particles(), light: new Light(), sky: null, time: 0.3, tick: 0, day: 3, hush: 0,
    flags: {}, stats: {}, goals: {}, mode: { hp: 1, dmg: 1 }, boss: null, finale: null, read: new Read(), offering: new Offering(), wires: { level: () => 0 }, said: [], hits: [],
    say(t) { g.said.push(t); }, moteSay() {}, sfx() {}, shake() {}, strike(e, dmg, opts) { g.hits.push([e, dmg, opts]); e.hp -= dmg; if (e.hp <= 0) e.dead = true; },
    nearestEnemy(x, y, r) { let b = null, d = r; for (const e of g.enemies) { const q = Math.hypot(cx(e) - x, cy(e) - y); if (!e.dead && q < d) { d = q; b = e; } } return b; }, ...o,
  };
  return g;
}
const goTo = (g, tx, ty) => { g.player.x = tx * TS + 2; g.player.y = ty * TS - g.player.h; };
/** Somewhere to stand in a zone, found by sampling. */
function standIn(zone) {
  for (let y = world.horizon; y < world.h - 12; y += 3) for (let x = 60; x < world.w - 60; x += 7) {
    if (world.zoneAt(x, y) === zone && !world.solid(x, y) && !hitsSolid(world, x * TS + 2, (y + 1) * TS - 28, 12, 28)) return [x, y + 1];
  }
  throw new Error('no ' + zone);
}
const tries = (g, n) => { const out = []; for (let i = 0; i < n; i++) { const m = trySpawn(g, VW, VH); if (m) out.push(...m); g.enemies.length = 0; } return out; };

const PLACES = [['surface by day', 0.3, null], ['surface by night', 0.75, null], ...['cave', 'fen', 'archive', 'kiln'].map((z) => [z, 0.3, z])];
for (const [name, time, zone] of PLACES) {
  test(name + ': creatures start off screen, in open space, and belong there', () => {
    const g = game({ time });
    if (zone) goTo(g, ...standIn(zone)); else goTo(g, world.spawn.x + 90, world.surface[world.spawn.x + 90]);
    const v = viewBox(g, VW, VH), made = tries(g, 3000), here = world.zoneAt(cx(g.player) / TS, cy(g.player) / TS);
    assert.ok(made.length > 20, `only ${made.length} in 3000 tries`);
    for (const e of made) {
      assert.ok(e.x > v.x + v.w || e.x + e.w < v.x || e.y > v.y + v.h || e.y + e.h < v.y, e.key + ' appeared on screen');
      assert.ok(!hitsSolid(world, e.x, e.y, e.w, e.h), e.key + ' is inside a wall');
      const tx = Math.floor(cx(e) / TS), ty = Math.floor(cy(e) / TS), wall = WALLS[world.wall(tx, ty)];
      assert.ok(!wall.id || wall.natural, 'inside a house');
      if (here === 'surface') { assert.equal(e.d.where.zone, 'surface'); if (e.d.where.time !== 'any') assert.equal(e.d.where.time, isNight(g) ? 'night' : 'day', e.key); }
      if (here !== 'surface') assert.notEqual(e.d.where.zone, 'surface');
      if (e.d.where.water) assert.ok(world.liquid(tx, ty) > 60, 'a swimmer on dry land');
      if (e.d.where.deep) assert.ok((ty - world.surface[tx]) / (world.zones.kilnY - world.surface[tx]) > e.d.where.deep - 0.06, 'too shallow for ' + e.key);
    }
  });
}

test('nothing appears by the Great Lamp or between occupied houses', () => {
  const g = game({ time: 0.75 }), px = world.spawn.x;
  g.people = [-30, -20, -10, 10, 20, 30].map((d, i) => ({ key: 'n' + i, x: (px + d) * TS, y: (world.surface[px + d] - 2) * TS, w: 12, h: 28 }));
  for (const e of tries(g, 3000)) assert.ok(!inTown(g, cx(e), e.y + e.h), 'inside town');
  assert.ok(inTown(g, px * TS, world.spawn.y * TS));
  assert.ok(!inTown({ world, people: [] }, (px + 60) * TS, world.surface[px + 60] * TS));
});

test('candles keep night creatures away', () => {
  const g = game({ time: 0.75 }), x0 = world.spawn.x + 90, put = [];
  goTo(g, x0, world.surface[x0]);
  const before = tries(g, 1500).length;
  for (let x = x0 - 60; x <= x0 + 60; x += 5) { let y = world.surface[x] - 1; if (!world.tile(x, y)) { world.set(x, y, T.candle); put.push([x, y]); } }
  const made = tries(g, 1500);
  for (const e of made) assert.ok(!lampNear(g, Math.floor(cx(e) / TS), Math.floor(cy(e) / TS)));
  for (const [x, y] of put) world.set(x, y, 0);
  assert.ok(made.length < before * 0.5, `${before} before candles, ${made.length} after`);
});

test('numbers stay under the cap and stop for bosses', () => {
  const g = game({ time: 0.75 }), x0 = world.spawn.x + 90; goTo(g, x0, world.surface[x0]);
  for (; g.tick < 12000; g.tick++) stepSpawner(g, VW, VH);
  assert.ok(g.enemies.length >= 4 && g.enemies.length <= 10, String(g.enemies.length));
  g.enemies = []; spawn(g, 'thornback', g.player.x, g.player.y);
  for (let i = 0; i < 6000; i++) stepSpawner(g, VW, VH);
  assert.equal(g.enemies.length, 1);
});

test('ten thousand spawner ticks cost almost nothing', () => {
  const g = game(); goTo(g, ...standIn('cave'));
  const t = performance.now(); for (let i = 0; i < 10000; i++) { stepSpawner(g, VW, VH); if (i % 50 === 0) g.enemies.length = 0; }
  assert.ok((performance.now() - t) / 10000 < 0.1, 'over 0.1 ms a tick');
});

test('the Hush waits for Thornback, comes about one night in six, and ends at dawn', () => {
  const nights = (flags) => { const g = game({ flags }); let n = 0; for (let d = 0; d < 3000; d++) { g.day = d; g.time = 0.75; g.enemies.length = 0; stepSpawner(g, VW, VH); if (g.hushNight) n++; g.time = 0.3; stepSpawner(g, VW, VH); assert.ok(!g.hushNight); } return n; };
  assert.equal(nights({}), 0);
  const n = nights({ thornback: true }); assert.ok(n > 380 && n < 620, String(n));
  const g = game({ time: 0.75, hushNight: true, day: 4, hushDay: 4 });
  for (let i = 0; i < 400; i++) stepSpawner(g, VW, VH);
  assert.equal(g.hush, 1);
});

test('a flock gathers without stacking, and leaves attackers alone', () => {
  const g = game();
  for (let i = 0; i < 8; i++) { const e = spawn(g, 'echobat', 3000 + (i % 4) * 36, 1000 + Math.floor(i / 4) * 50); e.vx = (i % 3) - 1; e.vy = 0; }
  const spread = () => { const mx = g.enemies.reduce((s, e) => s + cx(e), 0) / 8, my = g.enemies.reduce((s, e) => s + cy(e), 0) / 8; return g.enemies.reduce((s, e) => s + Math.hypot(cx(e) - mx, cy(e) - my), 0) / 8; };
  const free = spread(), loner = g.enemies[0]; loner.state = 'act'; loner.vx = 1; loner.vy = 0;
  swarm(g); assert.equal(loner.vx, 1); assert.equal(loner.vy, 0); loner.state = 'idle';
  for (let i = 0; i < 400; i++) { swarm(g); for (const e of g.enemies) { e.x += e.vx; e.y += e.vy; assert.ok(Math.hypot(e.vx, e.vy) < 3.2); } }
  let near = Infinity; for (const a of g.enemies) for (const b of g.enemies) if (a !== b) near = Math.min(near, Math.hypot(cx(a) - cx(b), cy(a) - cy(b)));
  assert.ok(near > 7, 'stacked at ' + near); assert.ok(spread() < free * 2.5, `scattered from ${free} to ${spread()}`);
  const vx = g.enemies.map((e) => e.vx), mean = vx.reduce((a, b) => a + b, 0) / 8;
  assert.ok(vx.every((v) => Math.abs(v - mean) < 0.8), 'they agree on a heading');
});

test('companions respect the cap, find prey and come home', () => {
  const g = game(); assert.equal(minionCap(g), 1);
  summon(g, 'hoglet', 13); summon(g, 'lampmoth', 19); assert.equal(g.minions.length, 1); assert.equal(g.minions[0].key, 'lampmoth');
  assert.equal(summon(g, 'nobody', 5), null);
  g.player.charms[0] = { id: 'brood_bell', n: 1 }; g.player.recalc(); assert.equal(minionCap(g), 2);
  g.minions = []; summon(g, 'hoglet', 13); summon(g, 'inkling', 34);
  const e = spawn(g, 'shalehulk', cx(g.player) + 70, g.player.y + 28); e.hp = 1e6;
  for (; g.tick < 600; g.tick++) stepMinions(g);
  assert.ok(new Set(g.hits.map((h) => Math.round(h[1]))).size >= 2 && g.hits.length > 8, `${g.hits.length} hits`);
  assert.ok(g.hits.every((h) => h[0] === e && h[2].cls === 'summon'));
  e.dead = true; g.enemies = []; g.player.x += 3000; g.player.y -= 200;
  stepMinions(g); for (const m of g.minions) assert.ok(Math.hypot(cx(m) - cx(g.player), cy(m) - cy(g.player)) < 80);
  g.player.charms[0] = null; g.player.recalc(); stepMinions(g); assert.equal(g.minions.length, 1);
});

test('a lampmoth shoots instead of biting', () => {
  const g = game(); summon(g, 'lampmoth', 19); spawn(g, 'shalehulk', cx(g.player) + 70, g.player.y + 28);
  for (; g.tick < 200; g.tick++) stepMinions(g);
  assert.ok(g.shots.length >= 2); assert.ok(g.shots.every((s) => s.cls === 'summon' && s.dmg > 0 && !s.bad));
});
