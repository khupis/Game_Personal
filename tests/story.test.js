import test from 'node:test';
import assert from 'node:assert/strict';
import { generate } from '../src/world/gen.js';
import { RNG } from '../src/core/rng.js';
import { TS } from '../src/world/world.js';
import { T } from '../src/data/tiles.js';
import { ITEMS } from '../src/data/items.js';
import { GOALS } from '../src/data/goals.js';
import { Light } from '../src/world/light.js';
import { Player } from '../src/entities/player.js';
import { Particles } from '../src/entities/particles.js';
import { spawn, stepEnemies } from '../src/entities/ai.js';
import { stepShots } from '../src/entities/shots.js';
import { hitsSolid, cx, cy } from '../src/entities/physics.js';
import { Read, wagerOdds } from '../src/systems/read.js';
import { Mote, MOTE_EVERY } from '../src/systems/mote.js';
import { Offering } from '../src/systems/offering.js';
import { INSCRIPTIONS } from '../src/systems/cipher.js';
import * as S from '../src/game/story.js';

const run = (it) => { let r; do r = it.next(); while (!r.done); return r.value; };
const world = run(generate(7, 'small'));
const IO = { x: 0, down: false, jump: false, jumpHit: false, guard: false, guardHit: false, use: false, useHit: false, alt: false, altHit: false, aim: { x: 0, y: 0 }, tap: null, flare: false, offer: false, hook: false, heal: false, praise: false, scold: false, slot: -1, wheel: 0, touch: true };

function game(o = {}) {
  const p = new Player(); p.recalc();
  p.x = world.spawn.x * TS; p.y = (world.spawn.y + 1) * TS - p.h;
  const g = {
    world, player: p, people: [], enemies: [], minions: [], drops: [], shots: [], fx: new Particles(), light: new Light(), sky: null, time: 0.3, tick: 0, day: 3, hush: 0, minutes: 5,
    flags: {}, stats: {}, goals: {}, mode: { hp: 1, dmg: 1 }, boss: null, finale: null, bet: null, mote: null, moteBody: null, read: new Read(), offering: new Offering(), wires: { level: () => 0, plant: () => false },
    said: [], lines: [], hurt: 0, ended: null,
    say(t) { g.said.push(t); }, moteSay(t) { g.lines.push(t); }, sfx() {}, shake() {}, onRead() {}, misread() {}, snuff() {}, bossLeft() {}, wound() {},
    strike(e, dmg) { e.hp -= dmg; if (e.hp <= 0) e.dead = true; },
    hitPlayer() { if (p.inv > 0 || p.dead) return false; g.hurt++; p.inv = 40; return true; },
    gain(id, n) { p.give(id, n); }, drop(id, n, x, y) { g.drops.push({ id, n, x, y, w: 10, h: 10, vx: 0, vy: 0 }); },
    nearestEnemy(x, y, r) { let b = null, d = r; for (const e of g.enemies) { const q = Math.hypot(cx(e) - x, cy(e) - y); if (!e.dead && q < d) { d = q; b = e; } } return b; },
    shards() { return [0, 1, 2, 3].filter((i) => g.flags['socket' + i]).length; }, countLit: () => 0, townsfolk: () => g.people.length,
    ui: { ending: (_, data) => { g.ended = data; } }, ...o,
  };
  return g;
}
const allShards = () => ({ socket0: 1, socket1: 1, socket2: 1, socket3: 1 });

// ------------------------------------------------------------ Mote
test('Dreg gives Mote away once', () => {
  const g = game(); assert.ok(S.meetDreg(g)); const m = g.mote; assert.ok(m instanceof Mote); assert.ok(g.flags.metDreg); assert.equal(g.moteBody.key, 'mote');
  assert.equal(S.meetDreg(g), false); assert.equal(g.mote, m); assert.ok(g.lines.length);
});
test('Mote keeps up, acts on the clock and takes one verdict for each act', () => {
  const g = game(); S.meetDreg(g);
  let acts = 0, last = null;
  for (; g.tick < MOTE_EVERY * 5; g.tick++) { g.player.x += 1.5; S.stepMote(g); if (g.mote.now !== last) { last = g.mote.now; acts++; } }
  assert.ok(acts >= 4 && acts <= 6, String(acts));
  assert.ok(Math.hypot(cx(g.moteBody) - cx(g.player), cy(g.moteBody) - cy(g.player)) < 140);
  assert.equal(S.praise(g), true); assert.equal(S.praise(g), false); assert.equal(S.scold(g), false); assert.equal(g.mote.lessons, 1);
  assert.equal(S.praise(game()), false);
});
const force = (g, act) => { g.mote.choose = (ctx) => { g.mote.now = { ctx, act, told: false }; return act; }; g.moteBody.wait = 1; };
test('each act does what it says', () => {
  let g = game(); S.meetDreg(g); force(g, 'light'); S.stepMote(g); S.stepMote(g); assert.ok(g.moteBody.light[0] > 1); assert.ok(g.moteBody.burn > 0);
  g = game(); S.meetDreg(g); const e = spawn(g, 'snuffer', cx(g.player) + 90, g.player.y + 28), hp = e.hp; force(g, 'bite');
  for (let i = 0; i < 120; i++) { S.stepMote(g); g.moteBody.wait = 99; } assert.ok(e.hp < hp, 'bitten'); assert.ok(g.mote.q.fight[1] > 0, 'a good bite is worth something');
  g = game(); S.meetDreg(g); spawn(g, 'snuffer', cx(g.player) + 90, g.player.y + 28); force(g, 'bait');
  for (let i = 0; i < 60; i++) { S.stepMote(g); g.moteBody.wait = 99; } assert.ok(g.moteBody.bait > 0); assert.ok(cx(g.moteBody) < cx(g.player) - 30, 'it leads them away');
  g = game(); S.meetDreg(g); g.drop('candle', 1, g.player.x + 200, g.player.y); force(g, 'fetch'); S.stepMote(g); S.stepMote(g); assert.ok(g.drops[0].vx < 0);
  g = game(); S.meetDreg(g); g.player.wax = 20; force(g, 'hide'); for (let i = 0; i < 100; i++) { S.stepMote(g); g.moteBody.wait = 99; } assert.ok(g.player.wax > 23);
});
test('habits land in the context they happened in', () => {
  const g = game(); S.meetDreg(g); S.noteHabit(g, 'fetch'); assert.equal(g.mote.habits.digging[2], 1);
  g.player.wax = 10; S.noteHabit(g, 'hide'); assert.equal(g.mote.habits.hurt[4], 1);
  assert.doesNotThrow(() => S.noteHabit(game(), 'bite'));
});

// ------------------------------------------------------------ bets
test('bets are close to even whatever the Dark knows, and the price is the honest one', () => {
  for (const acc of [0.2, 0.3, 0.4, 0.5, 0.65, 0.8, 0.9]) {
    const g = game(); g.read.accuracy = acc; const o = S.offerBet(g), w = wagerOdds(acc, o.need, o.of);
    assert.equal(o.p, w.p); assert.equal(o.pays, w.pays); assert.ok(o.p > 0.34 && o.p < 0.66, `${acc}: ${o.p}`);
  }
});
test('over many bets Dreg keeps his five percent of the winnings and no more', () => {
  const g = game({ flags: allShards() }); const rng = new RNG(5); let staked = 0, got = 0, p = 0;
  g.gain = (id, n) => { got += n; };
  for (let i = 0; i < 20000; i++) { g.player.slots[0] = { id: 'glint', n: 100 }; g.day = i; g.read.accuracy = 0.45; assert.ok(S.placeBet(g, 100)); p = g.bet.p; staked += 100; while (g.bet) S.onRead(g, rng.next() < 0.45); }
  assert.ok(Math.abs(got / staked - (1 - 0.05 * p)) < 0.02, `paid back ${got / staked}, honest is ${1 - 0.05 * p}`);
});
test('one bet a night, no more than you have, and it settles once', () => {
  const g = game(); assert.equal(S.placeBet(g, 10), null); g.player.give('glint', 60);
  for (const bad of [0, -5, NaN, 61, 1e9]) assert.equal(S.placeBet(g, bad), null);
  assert.ok(S.placeBet(g, 20)); assert.equal(g.player.count('glint'), 40); assert.equal(S.placeBet(g, 5), null);
  let out = null, n = 0; while (!out) { out = S.onRead(g, false); n++; }
  assert.equal(out, 'won'); assert.ok(n <= 10); assert.ok(g.player.count('glint') > 60); assert.equal(S.onRead(g, false), null);
  assert.equal(S.placeBet(g, 5), null); g.day++; assert.ok(S.placeBet(g, 5));
  while (g.bet) out = S.onRead(g, true); assert.equal(out, 'lost');
});

// ------------------------------------------------------------ vaults
test('a vault opens when its candles are right, and only then', () => {
  const g = game(), v = world.vaults[0];
  g.player.x = (v.ix + 1) * TS; g.player.y = (v.y + 1) * TS - 28;
  assert.equal(S.porchLights(g, v), 0);
  let near = S.vaultNear(g); assert.equal(near.v, v); assert.notEqual(near.text, INSCRIPTIONS[v.text]);
  const put = (x) => world.set(x, v.y, T.candle);
  for (let i = 0; i < v.key - 1; i++) put(v.x + 1 + i);
  for (let i = 0; i < 200; i++) assert.equal(S.stepVaults(g), false);
  put(v.x + v.key); assert.equal(S.vaultNear(g).text, INSCRIPTIONS[v.text]);
  put(v.x + v.key + 1); for (let i = 0; i < 200; i++) assert.equal(S.stepVaults(g), false, 'one too many');
  world.set(v.x + v.key + 1, v.y, 0);
  let n = 0; while (!S.stepVaults(g) && n < 500) n++;
  assert.ok(n > 30 && n < 200, String(n)); assert.equal(g.stats.vaults, 1); assert.ok(v.solved);
  for (const [x, y] of v.seals) assert.ok(!world.solid(x, y), 'the seal is gone');
  assert.equal(S.vaultNear(g).solved, true); assert.equal(S.stepVaults(g), false);
  g.player.x = 40; assert.equal(S.vaultNear(g), null);
});
test('every vault can be read and fits the lights it asks for', () => {
  for (const v of world.vaults) assert.ok(INSCRIPTIONS[v.text] && v.key >= 1 && v.key <= 9, JSON.stringify(v));
});

// ------------------------------------------------------------ Ledger
test('goals pay once, one at a time', () => {
  const g = game(); g.player.give('pine_plank', 10); g.flags.made_workbench = true;
  const a = S.checkGoals(g), b = S.checkGoals(g); assert.equal(a.id, 'wood'); assert.equal(b.id, 'bench'); assert.equal(S.checkGoals(g), null);
  assert.equal(g.player.count('glint'), 10); assert.equal(g.player.count('candle'), 8);
  assert.ok(GOALS.every((q) => q.reward.every(([id]) => ITEMS[id])));
});

// ------------------------------------------------------------ the finale
function play(g, until, each = () => IO) {
  let sat = 0;
  for (let n = 0; n < until && !g.ended; n++) {
    g.tick++; g.time += 1 / 50400; if (g.time >= 1) { g.time -= 1; g.day++; }
    const io = S.stepFinale(g, each(n)); if (io !== IO && io.x === 0) sat++;
    if (g.player.inv > 0) g.player.inv--;
    if (g.tick % 6 === 0) { const x = Math.floor(cx(g.player) / TS), y = Math.floor(cy(g.player) / TS); g.light.update(world, x - 30, y - 20, 60, 40, [0.1, 0.1, 0.15], []); }
    g.offering.step(g.tick, g.enemies); stepEnemies(g); stepShots(g); S.stepMote(g);
    for (const e of g.enemies) assert.ok(Number.isFinite(e.x + e.y + e.hp), e.key);
  }
  return sat;
}
const seated = (o = {}) => { const g = game({ flags: allShards(), time: 0.4, ...o }); assert.ok(S.startFinale(g)); return g; };

test('it needs all four shards and happens once', () => {
  assert.equal(S.startFinale(game()), false); assert.equal(S.startFinale(game({ flags: { ...allShards(), sunrise: true } })), false);
  const g = seated(); assert.ok(g.mote, 'Dreg brings Mote if you never went looking'); assert.equal(S.startFinale(g), false);
  assert.ok(!hitsSolid(world, g.player.x, g.player.y, g.player.w, g.player.h));
});
test('sitting still ends in "held", with nobody hurt and the sun up', () => {
  for (const lessons of [0, 200]) {
    const g = seated(); g.mote.lessons = lessons; g.people = [{ key: 'tinker', x: 0, y: 0, w: 12, h: 28 }];
    g.player.give('glint', 77);
    play(g, 4400); assert.ok(g.ended, 'it ends by itself'); assert.equal(g.ended.kind, 'held'); assert.equal(g.hurt, 0); assert.equal(g.player.wax, g.player.waxMax);
    assert.ok(g.flags.sunrise && g.flags.ending_held); assert.equal(g.finale, null); assert.equal(g.enemies.length, 0); assert.equal(g.day, 4); assert.ok(g.time < 0.2); assert.equal(g.player.count('glint'), 77);
    assert.ok(Object.values(g.ended.acts).reduce((a, b) => a + b, 0) > 30, 'Mote was busy');
  }
});
test('touching anything gets you up, controls come back, and it still ends', () => {
  const g = seated(); play(g, 4400, (n) => (n > 700 ? { ...IO, x: 1 } : IO));
  assert.equal(g.ended.kind, 'stood'); assert.ok(g.flags.ending_stood); assert.equal(g.ended.title, 'You got up'); assert.ok(g.ended.lines.join(' ').includes('12 seconds'), g.ended.lines.join(' '));
});
test('the tap that set the last shard does not count as getting up', () => {
  const g = seated(); for (let i = 0; i < 40; i++) S.stepFinale(g, { ...IO, use: true }); assert.equal(g.finale.up, false);
  const io = S.stepFinale(g, { ...IO, jump: true }); assert.equal(io.jump, false);
});
test('dying after getting up does not lose the ending', () => {
  const g = seated(); play(g, 230, (n) => (n > 200 ? { ...IO, use: true } : IO)); assert.ok(g.finale.up); g.player.dead = 200; play(g, 4400); assert.equal(g.ended.kind, 'stood'); assert.equal(g.player.dead, 0);
});
test('a save made during the night starts it again by the lamp, and one made at sunrise does not', () => {
  const g = seated(); play(g, 500);
  const h = game({ flags: { ...g.flags } }); S.loadStory(h, JSON.parse(JSON.stringify(S.storyJSON(g)))); assert.equal(h.finale, null);
  for (h.tick = 1; h.tick < 40; h.tick++) S.stepFinale(h, IO); assert.ok(h.finale, 'it picks up where it matters');
  const far = game({ flags: allShards() }); far.player.x += 2000; for (far.tick = 1; far.tick < 90; far.tick++) assert.equal(S.stepFinale(far, IO), IO); assert.equal(far.finale, null);
  h.finale.t = S.FINALE; S.stepFinale(h, IO); assert.equal(h.finale.phase, 'sunrise');
  const k = game({ flags: { ...h.flags } }); S.loadStory(k, S.storyJSON(h)); for (k.tick = 1; k.tick < 90; k.tick++) S.stepFinale(k, IO); assert.equal(k.finale, null);
});

// ------------------------------------------------------------ saving
test('story state survives a round trip and shrugs off nonsense', () => {
  const g = game(); S.meetDreg(g); g.mote.lessons = 44; g.player.give('glint', 50); S.placeBet(g, 30); S.onRead(g, true);
  const h = game({ flags: g.flags }); S.loadStory(h, JSON.parse(JSON.stringify(S.storyJSON(g))));
  assert.equal(h.mote.lessons, 44); assert.deepEqual(h.bet, g.bet); assert.equal(h.betDay, 3); assert.equal(S.offerBet(h).ready, false);
  for (const bad of [null, {}, { bet: { stake: 'x' }, mote: 5 }]) { const k = game(); S.loadStory(k, bad); assert.equal(k.bet, null); S.stepMote(k); S.stepFinale(k, IO); }
  const lost = game({ flags: { metDreg: true } }); S.loadStory(lost, null); assert.ok(lost.mote, 'Mote is never lost to a damaged save');
});
test('no em dashes in anything said', () => {
  const g = seated(); assert.ok(![...g.said, ...g.lines].join('').includes('\u2014'));
  for (const kind of ['held', 'stood']) assert.ok(!S.endingData(g, { kind, acts: { bite: 1 }, helped: 1, upAt: 60 }).lines.join('').includes('\u2014'));
});
