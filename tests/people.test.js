import test from 'node:test';
import assert from 'node:assert/strict';
import { World, TS } from '../src/world/world.js';
import { T, W } from '../src/data/tiles.js';
import { ITEMS, MODS } from '../src/data/items.js';
import { Player } from '../src/entities/player.js';
import * as P from '../src/game/people.js';

const FLOOR = 40;
function bench() {
  const w = new World(200, 90, 1);
  for (let x = 0; x < w.w; x++) { w.surface[x] = FLOOR; for (let y = FLOOR; y < w.h; y++) w.tiles[w.idx(x, y)] = T.loam; }
  w.spawn = { x: 100, y: FLOOR - 1 }; w.lampAt = { x: 93, y: FLOOR - 7 }; w.zones.jar = { x: 130, y: FLOOR }; w.putObject(130, FLOOR - 3, T.dreg_jar);
  w.waylamps = [{ x: 60, y: FLOOR - 4, lit: false, name: 'Bracken Cross' }];
  const p = new Player(); p.x = 100 * TS; p.y = FLOOR * TS - p.h;
  const g = { world: w, player: p, people: [], enemies: [], tick: 0, time: 0.3, flags: {}, goals: {}, stats: {}, boss: null, hooks: {}, said: [], lit: 0,
    say(t) { this.said.push(t); }, sfx() {}, gain(id, n) { return n - p.give(id, n); }, countLit() { return this.lit; }, shards: () => 0, townsfolk() { return this.people.filter((n) => n.key !== 'dreg').length; } };
  P.startPeople(g);
  return g;
}
/** Nine wide, six high, with everything a lodger asks for. */
function house(w, x) {
  const y = FLOOR - 1;
  for (let j = -5; j <= 0; j++) for (let i = 0; i < 9; i++) { const edge = i === 0 || i === 8 || j === -5; w.set(x + i, y + j, edge ? T.pine_plank : 0); if (!edge) w.setWall(x + i, y + j, W.pine_wall); }
  for (let i = 0; i < 9; i++) w.set(x + i, y - 6, T.pine_plank);
  w.set(x + 1, y - 5, 0); w.setWall(x + 1, y - 5, W.pine_wall); for (let i = 1; i < 8; i++) { w.set(x + i, y - 5, 0); w.setWall(x + i, y - 5, W.pine_wall); }
  for (let j = -2; j <= 0; j++) w.set(x, y + j, 0); w.putObject(x, y - 2, T.door);
  w.putObject(x + 2, y - 1, T.table); w.putObject(x + 6, y - 1, T.chair); w.set(x + 4, y - 4, T.candle);
}
const run = (g, n) => { for (let i = 0; i < n; i++) { g.tick++; P.stepPeople(g); } };

test('Brindle and Dreg are there from the start, standing on the floor', () => {
  const g = bench(); assert.deepEqual(g.people.map((n) => n.key), ['tinker', 'dreg']); assert.equal(g.townsfolk(), 1);
  for (const n of g.people) assert.equal(n.y + n.h, FLOOR * TS);
  assert.ok(Math.abs(g.people[1].x / TS - 130) < 8);
});
test('people potter about without leaving town or sinking', () => {
  const g = bench(); g.player.x = 110 * TS; run(g, 5000);
  const [b, d] = g.people; assert.ok(Math.abs(b.x / TS - 100) < 12, String(b.x / TS)); assert.ok(Math.abs(d.x / TS - 134) < 6, String(d.x / TS)); assert.equal(b.y + b.h, FLOOR * TS);
});
test('nobody moves in without a room; the newcomer comes before the homeless', () => {
  const g = bench(); g.lit = 1; P.dawn(g); assert.equal(g.people.length, 2);
  house(g.world, 108); P.dawn(g);
  const t = g.people.find((n) => n.key === 'chandler'); assert.ok(t?.home, g.said.join()); assert.match(g.said.at(-1), /Tansy the Chandler has moved in/);
  P.dawn(g); assert.equal(g.people[0].home, null);
  house(g.world, 120); P.dawn(g); assert.ok(g.people[0].home); assert.notEqual(g.people[0].home.id, t.home.id);
});
test('a room is noticed during the day too', () => {
  const g = bench(); g.lit = 1; house(g.world, 108); run(g, 1300); assert.ok(g.people.some((n) => n.key === 'chandler'));
});
test('breaking the house puts them out, with a reason', () => {
  const g = bench(); g.lit = 1; house(g.world, 108); P.dawn(g); g.world.set(112, FLOOR - 5, 0); P.dawn(g);
  const t = g.people.find((n) => n.key === 'chandler'); assert.equal(t.home, null); assert.ok(g.said.some((s) => /moved out.*a light/.test(s))); assert.ok(Math.abs(t.x / TS - 100) < 8);
});
test('npcAt finds the person under a fingertip, but only within earshot', () => {
  const g = bench(), b = g.people[0]; assert.equal(P.npcAt(g, b.x + 6, b.y + 10), b); assert.equal(P.npcAt(g, b.x + 90, b.y + 10), null);
  const d = g.people[1]; assert.equal(P.npcAt(g, d.x + 6, d.y + 10), null);
});
test('talking walks through the lines, and meeting Dreg counts once', () => {
  const g = bench(); let met = 0; g.hooks.meetDreg = () => met++;
  const a = P.talk(g, g.people[0]), b = P.talk(g, g.people[0]); assert.notEqual(a.line, b.line); assert.equal(a.can.tune, true); assert.match(a.hint, /Lanternpine/);
  const d = P.talk(g, g.people[1]); P.talk(g, g.people[1]); assert.equal(met, 1); assert.equal(g.flags.metDreg, true); assert.equal(d.can.bets, true); assert.ok(d.shop.some((s) => s.id === 'pine_hatchet'));
});
test('stock opens up as the bosses fall', () => {
  const g = bench(), has = (id) => P.talk(g, g.people[0]).shop.some((s) => s.id === id);
  assert.equal(has('hookline'), false); g.flags.thornback = true; assert.equal(has('hookline'), true);
});
test('buying and selling move the right glints, with no profit in a round trip', () => {
  const g = bench(), p = g.player, b = g.people[0];
  assert.equal(P.buy(g, b, 'candle', 1), false); p.give('glint', 100);
  assert.equal(P.buy(g, b, 'noonblade', 1), false); assert.ok(P.buy(g, b, 'blast_jar', 2)); assert.equal(p.glints(), 100 - 24); assert.equal(p.count('blast_jar'), 2);
  const i = p.slots.findIndex((s) => s?.id === 'blast_jar'); assert.equal(P.sell(g, i, 2), 6); assert.equal(p.count('blast_jar'), 0); assert.equal(p.glints(), 82);
  for (const id in ITEMS) assert.ok(P.sellPrice({ id, n: 1 }) <= P.priceOf(id), id);
  assert.equal(P.sell(g, p.slots.findIndex((s) => s?.id === 'glint')), 0);
});
test('Tansy patches wax and stray trouble for a price', () => {
  const g = bench(), p = g.player; assert.equal(P.heal(g), false); p.wax = 20; p.addBuff('burning', 500); p.give('glint', 50);
  const cost = P.healPrice(g); assert.ok(P.heal(g)); assert.equal(p.wax, p.waxMax); assert.equal(p.buffs.burning, undefined); assert.equal(p.glints(), 50 - cost);
});
test('tuning only gives a weapon something it can use', () => {
  const g = bench(), p = g.player; p.give('glint', 9999); p.slots[5] = { id: 'pine_bow', n: 1 }; p.slots[6] = { id: 'candle', n: 9 };
  const seen = new Set(); for (let k = 0; k < 150; k++) { const before = p.slots[5].mod, m = P.tune(g, 5); assert.ok(MODS[m]); assert.notEqual(m, before); seen.add(m); }
  assert.ok(!seen.has('long') && !seen.has('thrifty') && seen.has('quick')); assert.equal(P.tune(g, 6), null);
});
test('a rumour costs glints, marks the map and runs dry', () => {
  const g = bench(), w = g.world; assert.equal(P.rumour(g), null); g.player.give('glint', 500);
  const r = P.rumour(g); assert.match(r.text, /Bracken Cross, 40 steps west/); assert.equal(w.seen[w.idx(60, FLOOR - 4)], 1);
  const left = g.player.glints(); assert.equal(P.rumour(g), null); assert.equal(g.player.glints(), left);
});
test('the guide moves on as goals are ticked', () => {
  const g = bench(), a = P.guideLine(g); g.goals.wood = true; assert.notEqual(P.guideLine(g), a);
});
test('people survive a save, and an unknown one is dropped', () => {
  const g = bench(); g.lit = 1; house(g.world, 108); P.dawn(g); P.talk(g, g.people[0]);
  const j = JSON.parse(JSON.stringify(P.savePeople(g))); j.push({ key: 'nobody', x: 0, y: 0 }); const h = bench(); P.loadPeople(h, j);
  assert.deepEqual(h.people.map((n) => n.key), g.people.map((n) => n.key)); assert.ok(h.people.find((n) => n.key === 'chandler').home); assert.equal(h.people[0].li, 0);
  P.loadPeople(h, null); assert.equal(h.people.length, 2);
});
