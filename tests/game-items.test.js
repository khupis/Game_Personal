// Every item and every recipe, used at least once.
import test from 'node:test';
import assert from 'node:assert/strict';
import { make, run } from './helpers/world.js';
import { ITEMS } from '../src/data/items.js';
import { RECIPES } from '../src/data/recipes.js';
import { cx, cy } from '../src/entities/physics.js';

test('every item can be held and used without errors', () => {
  const g = make(7), p = g.player;
  for (const id in ITEMS) {
    p.slots.fill(null); p.slots[0] = { id, n: ITEMS[id].stack > 1 ? 20 : 1 }; ['pine_arrow', 'salt_crystal', 'charcoal'].forEach((a) => p.give(a, 20));
    p.flame = p.flameMax; p.wax = p.waxMax; p.buffs = {}; p.dead = 0; g.boss = null; g.enemies = []; p.recalc();
    run(g, 50, (_, i) => ({ slot: 0, use: true, useHit: i % 25 === 0, aim: { x: cx(p) + 44, y: cy(p) + 6 } }));
  }
  assert.ok(Number.isFinite(p.x + p.y + p.wax + p.flame));
});
test('every recipe comes out of the bag it went into', () => {
  const g = make(7), p = g.player; g.stations = () => new Set(['workbench', 'smelter', 'forge', 'alembic', 'lamptable']);
  for (const r of RECIPES) { p.slots.fill(null); for (const id in r.need) p.give(id, r.need[id]); assert.equal(g.craft(r), 1, r.out); assert.equal(p.count(r.out), r.n, r.out); }
});
