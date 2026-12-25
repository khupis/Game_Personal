// The whole game without a browser: it starts, plays, saves and lets you die.
import test from 'node:test';
import assert from 'node:assert/strict';
import { make, run, settings } from './helpers/world.js';
import { Game } from '../src/game/game.js';
import { T } from '../src/data/tiles.js';
import { toText, fromText } from '../src/systems/save.js';
import { cx } from '../src/entities/physics.js';

test('a new game stands still without falling through the world', () => {
  const g = make(); run(g, 600);
  assert.ok(g.player.onGround); assert.equal(Math.round(g.player.wax), 100); assert.ok(g.people.length >= 2);
});
test('walking, jumping and mining work from the first minute', () => {
  const g = make(), x = g.player.x;
  run(g, 90, { x: 1 }); assert.ok(g.player.x > x + 100, 'did not walk');
  const y = g.player.y; run(g, 14, (_, i) => ({ jump: true, jumpHit: i === 0 })); assert.ok(g.player.y < y - 20, 'did not jump');
  run(g, 80); const before = g.player.count('loam');
  run(g, 400, (q) => ({ slot: 0, use: true, aim: { x: cx(q.player), y: q.player.y + 60 } })); run(g, 60);
  assert.ok(g.player.count('loam') > before, 'dug nothing');
});
test('a save survives storage and the copy-paste code', async () => {
  const g = make(9); run(g, 700, { x: 1 }); g.world.set(5, 5, T.candle); g.flags.metDreg = true; g.id = 'a';
  const back = Game.load(await fromText(await toText(g.toSave())), { settings });
  assert.equal(back.world.tile(5, 5), T.candle); assert.equal(Math.round(back.player.x), Math.round(g.player.x)); assert.equal(back.day, g.day); assert.ok(back.flags.metDreg);
  assert.deepEqual(back.player.slots, g.player.slots); run(back, 300);
});
test('melting costs some glints and nothing else', () => {
  const g = make(7), p = g.player; p.give('glint', 100); p.slots[20] = { id: 'violane_pick', n: 1 };
  g.wound(9999, 'fall'); assert.ok(p.dead); run(g, 260);
  assert.equal(p.dead, 0); assert.ok(p.wax > 0); assert.equal(g.death.lost, 10); assert.equal(p.count('violane_pick'), 1);
});
