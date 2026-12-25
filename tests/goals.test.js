// The Ledger always points at something you can do next, and never at a boss you are not dressed for.
import test from 'node:test';
import assert from 'node:assert/strict';
import { GOALS, nextGoal } from '../src/data/goals.js';
import { make } from './helpers/world.js';

const upTo = (g, id) => { for (const q of GOALS) { if (q.id === id) return; if (!q.side) g.goals[q.id] = true; } };
test('side goals never hide the road to the next boss', () => {
  const g = make(7), seen = [];
  for (let q = nextGoal(g); q && !q.side; q = nextGoal(g)) { seen.push(q.id); g.goals[q.id] = true; }
  assert.deepEqual(seen, GOALS.filter((q) => !q.side).map((q) => q.id));
  assert.ok(nextGoal(g).side, 'side goals come last'); GOALS.forEach((q) => (g.goals[q.id] = true)); assert.equal(nextGoal(g), undefined);
});
test('gear counts however it was come by', () => {
  const g = make(7), p = g.player; upTo(g, 'gear'); const q = nextGoal(g); assert.equal(q.id, 'gear'); assert.ok(!q.done(g));
  p.give('greyiron_cleaver', 1); p.give('pine_bow', 1); for (const [s, n] of [['head', 'shade'], ['body', 'coat'], ['feet', 'boots']]) p.armor[s] = { id: 'verdite_' + n, n: 1 };
  p.recalc(); assert.ok(!q.done(g), 'a pine bow is not enough'); p.give('greyiron_bow', 1); assert.ok(q.done(g));
});
