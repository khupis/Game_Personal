import test from 'node:test';
import assert from 'node:assert/strict';
import { World } from '../src/world/world.js';
import { T } from '../src/data/tiles.js';
import { RNG } from '../src/core/rng.js';
import { Wires, RULES } from '../src/systems/wires.js';

/** A small empty world with parts placed by name, and a clock the test can run. */
function bench(w = 80, h = 30) {
  const world = new World(w, h, 1), parts = new Map(), rng = new RNG(7);
  const lookup = (x, y) => parts.get(x + ',' + y) || world.def(x, y).key;
  const b = {
    world, lookup, wires: new Wires(world, lookup), tick: 0,
    env: { rand: () => rng.next(), creatureNear: () => false, lightAt: () => 1, weightAt: () => false, visible: () => true, battery: null },
    put(key, x, y) { parts.set(x + ',' + y, key); b.wires.touch(x, y); },
    take(x, y) { parts.delete(x + ',' + y); b.wires.touch(x, y); },
    line(x0, x1, y) { for (let x = x0; x <= x1; x++) b.wires.add(x, y); },
    drop(x, y0, y1) { for (let y = y0; y <= y1; y++) b.wires.add(x, y); },
    run(ticks, each) { for (let n = 0; n < ticks; n++) { b.wires.step(b.tick, b.env); if (each) each(b.tick); b.tick++; } },
    rule(x, y, name) { while (b.wires.gateRule(x, y) !== name) b.wires.cycleGate(x, y); },
  };
  return b;
}
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} should be ${b}`);

test('filament can be laid and taken up, and the edges of the world are safe', () => {
  const b = bench();
  assert.equal(b.wires.add(3, 3), true);
  assert.equal(b.wires.add(3, 3), false);
  assert.equal(b.wires.has(3, 3), true);
  assert.equal(b.wires.add(-1, 3), false);
  assert.equal(b.wires.has(999, 3), false);
  assert.equal(b.wires.level(-1, -1), 0);
  assert.equal(b.wires.probe(-1, 0), 'none');
  for (const [x, y] of [[0, 0], [79, 0], [0, 29], [79, 29]]) assert.equal(b.wires.add(x, y), true);
  b.run(12);
  assert.equal(b.wires.remove(3, 3), true);
  assert.equal(b.wires.remove(3, 3), false);
});

test('a lamp needs filament all the way to a supply', () => {
  const b = bench();
  b.put('amber_cell', 2, 5); b.put('arc_lamp', 8, 5); b.line(2, 8, 5);
  b.run(6);
  assert.equal(b.wires.level(8, 5), 1);
  assert.equal(b.wires.probe(5, 5), 'live');
  assert.equal(b.wires.lamps().length, 1);
  b.wires.remove(5, 5); b.run(60);
  assert.equal(b.wires.level(8, 5), 0);
  assert.equal(b.wires.probe(7, 5), 'dead');
  assert.equal(b.wires.probe(5, 5), 'none');
});

test('the ends of two rows do not join across the edge of the world', () => {
  const b = bench();
  b.put('amber_cell', 79, 5); b.put('arc_lamp', 0, 6);
  b.wires.add(79, 5); b.wires.add(0, 6); b.run(6);
  assert.equal(b.wires.level(0, 6), 0);
});

test('too much load dims every lamp on the circuit', () => {
  const b = bench();
  b.put('amber_cell', 1, 5); b.line(1, 20, 5);
  for (let x = 2; x < 10; x++) b.put('arc_lamp', x, 5);
  b.run(6);
  near(b.wires.level(2, 5), 0.5); near(b.wires.level(9, 5), 0.5);
  b.put('arc_post', 15, 5); b.run(12);
  near(b.wires.level(15, 5), 4 / 11);
});

test('a Waylamp counts once however many of its cells are crossed, and only while lit', () => {
  const b = bench();
  b.world.putObject(5, 5, T.waylamp); b.line(4, 24, 6); b.drop(5, 6, 8); b.line(5, 24, 8);
  for (let x = 8; x < 20; x++) { b.put('arc_lamp', x, 6); b.put('arc_lamp', x, 8); }
  b.run(6);
  near(b.wires.level(8, 6), 0.5);
  b.world.onChange = (x, y) => b.wires.touch(x, y);
  b.world.putObject(5, 5, T.waylamp_out); b.run(60);
  assert.equal(b.wires.level(8, 6), 0);
});

test('one Waylamp crossed by two separate lines does not pay twice', () => {
  const b = bench();
  b.world.putObject(5, 5, T.waylamp); b.line(5, 24, 5); b.line(5, 24, 8);
  for (let x = 8; x < 20; x++) { b.put('arc_lamp', x, 5); b.put('arc_lamp', x, 8); }
  b.run(6);
  near(b.wires.level(8, 5), 0.5); near(b.wires.level(8, 8), 0.5);
});

test('the Great Lamp supplies more for every shard brought home', () => {
  const b = bench();
  b.world.putObject(5, 5, T.great_lamp); b.line(5, 45, 6);
  for (let x = 12; x < 44; x++) b.put('arc_lamp', x, 6);
  b.run(6); near(b.wires.level(12, 6), 0.25);
  b.world.shardsHome = 3; b.run(6); near(b.wires.level(12, 6), 1);
});

test('the player can stand on dead filament and be the battery', () => {
  const b = bench();
  b.line(2, 20, 5); for (let x = 5; x < 17; x++) b.put('arc_lamp', x, 5);
  b.run(6); assert.equal(b.wires.level(5, 5), 0);
  b.env.battery = { x: 2, y: 5 }; b.run(6);
  near(b.wires.level(5, 5), 0.5);
  b.env.battery = null; b.run(60);
  assert.equal(b.wires.level(5, 5), 0);
});

test('work happens every sixth tick, and a clock that restarts does not stall it', () => {
  const b = bench(); let looks = 0;
  b.put('ear', 5, 5); b.wires.add(4, 5); b.env.creatureNear = () => { looks++; return false; };
  b.run(60); assert.equal(looks, 10);
  b.tick = 0; b.run(60); assert.equal(looks, 20);
});

test('sensors pass current only while triggered', () => {
  for (const kind of ['ear', 'eye', 'plate']) {
    const b = bench();
    b.put('amber_cell', 2, 5); b.put(kind, 5, 5); b.put('arc_lamp', 8, 5); b.line(2, 8, 5);
    b.run(12); assert.equal(b.wires.level(8, 5), 0, kind);
    b.env.creatureNear = (x, y, r) => x === 5 && y === 5 && r === 8;
    b.env.lightAt = () => 0.1; b.env.weightAt = () => true;
    b.run(6); assert.equal(b.wires.level(8, 5), 1, kind);
  }
});

test('an Eye does not put out the lamp it has just lit, but does notice the morning', () => {
  const b = bench(); let sky = 0;
  b.put('amber_cell', 2, 5); b.put('eye', 5, 5); b.put('arc_lamp', 8, 5); b.line(2, 8, 5);
  b.env.lightAt = () => Math.max(sky, b.wires.level(8, 5) * 0.92 ** 3);
  b.run(6);
  b.run(300, () => assert.equal(b.wires.level(8, 5), 1));
  sky = 1; b.run(60); assert.equal(b.wires.level(8, 5), 0);
});

/** Two switched inputs with separate supplies, a gate, and a lamp below it. */
function gateBench(rule) {
  const b = bench(), on = { l: false, r: false };
  b.put('amber_cell', 1, 5); b.put('plate', 3, 5); b.line(1, 9, 5);
  b.put('gate', 10, 5); b.line(11, 19, 5); b.put('plate', 17, 5); b.put('amber_cell', 19, 5);
  b.drop(10, 6, 9); b.put('arc_lamp', 10, 9);
  b.env.weightAt = (x) => (x === 3 ? on.l : on.r);
  b.rule(10, 5, rule);
  b.set = (l, r) => { on.l = !!l; on.r = !!r; b.run(60); return b.wires.level(10, 9); };
  return b;
}
test('gates follow their truth tables', () => {
  const tables = { EITHER: [0, 1, 1, 1], BOTH: [0, 0, 0, 1], NOT: [1, 1, 0, 0], ODD: [0, 1, 1, 0] };
  for (const rule in tables) {
    const b = gateBench(rule);
    assert.deepEqual([b.set(0, 0), b.set(0, 1), b.set(1, 0), b.set(1, 1)], tables[rule], rule);
  }
});

test('HOLD remembers, clears on the right, and survives an edit and a reload', () => {
  const b = gateBench('HOLD');
  assert.equal(b.set(0, 0), 0); assert.equal(b.set(1, 0), 1); assert.equal(b.set(0, 0), 1);
  b.wires.add(40, 20); b.run(6); assert.equal(b.wires.level(10, 9), 1);
  b.wires = Wires.from(JSON.parse(JSON.stringify(b.wires)), b.world, b.lookup);
  assert.equal(b.set(0, 0), 1);
  assert.equal(b.set(1, 1), 0); assert.equal(b.set(0, 0), 0);
});

test('a gate answers one beat after its inputs change', () => {
  const b = gateBench('EITHER');
  b.set(0, 0);
  while (b.tick % 6) b.run(1);
  b.env.weightAt = (x) => x === 3;
  b.run(1); assert.equal(b.wires.live(9, 5), true); assert.equal(b.wires.live(10, 6), false);
  b.run(6); assert.equal(b.wires.live(10, 6), true);
});

test('gate settings cycle through every rule and back', () => {
  const b = bench(); b.put('gate', 5, 5);
  assert.equal(b.wires.gateRule(5, 5), 'EITHER');
  const seen = RULES.map(() => b.wires.cycleGate(5, 5));
  assert.deepEqual(seen, [...RULES.slice(1), RULES[0]]);
  assert.equal(b.wires.gateRule(6, 5), null); assert.equal(b.wires.cycleGate(6, 5), null);
});

/** An amber cell feeding a clock that drives one lamp. */
function clockBench(rule) {
  const b = bench();
  b.put('amber_cell', 2, 5); b.line(2, 4, 5); b.put('gate', 5, 5); b.drop(5, 6, 8); b.put('arc_lamp', 5, 8);
  b.rule(5, 5, rule);
  return b;
}
test('BEAT runs at the marked cycle length', () => {
  for (const [rule, ticks] of [['BEAT 0.4', 24], ['BEAT 0.8', 48], ['BEAT 1.6', 96], ['BEAT 3.2', 192]]) {
    const b = clockBench(rule); let rises = 0;
    b.run(ticks); let was = b.wires.live(5, 6); b.run(ticks * 5, () => { const on = b.wires.live(5, 6); if (on && !was) rises++; was = on; });
    assert.equal(rises, 5, rule);
  }
});

test('no clock setting can Strike by itself', () => {
  for (const rule of RULES.filter((r) => r.startsWith('BEAT'))) {
    const b = clockBench(rule); b.run(3000);
    assert.equal(b.wires.strikes.length, 0, rule);
  }
});

/** A lamp on a plate, for switching by hand. */
function strikeBench() {
  const b = bench(); let on = false;
  b.put('amber_cell', 2, 5); b.put('plate', 5, 5); b.put('arc_lamp', 8, 5); b.line(2, 8, 5);
  b.env.weightAt = () => on;
  b.hold = (v, ticks) => { on = v; b.run(ticks); };
  return b;
}
test('a Strike needs two seconds of dark first', () => {
  const b = strikeBench();
  b.hold(true, 6); assert.equal(b.wires.strikes.length, 0, 'a new lamp has not earned one');
  b.hold(false, 60); b.hold(true, 6); assert.equal(b.wires.strikes.length, 0);
  b.hold(false, 126); b.hold(true, 6); assert.deepEqual(b.wires.strikes, [{ x: 8, y: 5 }]);
});

test('Strikes from one lamp are never closer than 300 ticks', () => {
  const b = strikeBench(), at = [];
  for (let n = 0; n < 40; n++) for (const v of [false, true]) {
    b.env.weightAt = () => v;
    b.run(v ? 6 : 126, (t) => { if (b.wires.strikes.length) { at.push(t); b.wires.strikes.length = 0; } });
  }
  assert.ok(at.length > 5);
  for (let i = 1; i < at.length; i++) assert.ok(at[i] - at[i - 1] >= 300, `${at[i] - at[i - 1]}`);
});

test('taking a lamp down and putting it back does not refresh its Strike', () => {
  const b = strikeBench();
  b.hold(false, 132); b.hold(true, 6); assert.equal(b.wires.strikes.length, 1);
  b.take(8, 5); b.hold(false, 12); b.put('arc_lamp', 8, 5); b.hold(false, 132); b.hold(true, 6);
  assert.equal(b.wires.strikes.length, 1);
});

test('a browned-out lamp is too dim to Strike', () => {
  const b = strikeBench();
  for (let x = 9; x < 20; x++) b.put('arc_lamp', x, 5);
  b.line(9, 19, 5); b.hold(false, 132); b.hold(true, 6);
  assert.ok(b.wires.level(8, 5) < 0.5); assert.equal(b.wires.strikes.length, 0);
});

/** A sensor-fed line of lamps, long enough to be worth lying to. */
function liarBench(kind) {
  const b = bench(); let on = true;
  b.put('amber_cell', 2, 5); b.put('plate', 4, 5); b.line(2, 40, 5); b.put('arc_lamp', 38, 5);
  b.env.weightAt = () => on; b.press = (v) => { on = v; };
  b.run(12);
  if (kind) b.world.liar = { x: 20, y: 5, kind, since: b.tick };
  return b;
}
test('a cut darkens what is beyond it, and probing walks you to it', () => {
  const b = liarBench('cut'); b.run(60);
  assert.equal(b.wires.level(38, 5), 0);
  assert.deepEqual([10, 15, 20, 25, 30].map((x) => b.wires.probe(x, 5)), ['live', 'near', 'liar', 'near', 'dead']);
});

test('the crackle follows the lying filament, not a neighbour that happens to be close', () => {
  const b = liarBench('cut'); b.line(10, 30, 7); b.run(6);
  assert.equal(b.wires.probe(20, 7), 'dead');
});

test('a stuck net stays on when its sensor says no', () => {
  const b = liarBench('stuck'); b.press(false); b.run(60);
  assert.equal(b.wires.level(38, 5), 1);
  assert.equal(b.wires.mend(20, 5), true); b.run(60);
  assert.equal(b.wires.level(38, 5), 0);
});

test('a flickering net is wrong about a third of the time and never strobes', () => {
  const b = liarBench('flicker'); let wrong = 0, turns = 0, was = true;
  b.run(36000, () => { const on = b.wires.live(38, 5); if (!on) wrong++; if (on !== was) turns++; was = on; });
  assert.ok(wrong / 36000 > 0.2 && wrong / 36000 < 0.4, `${wrong / 36000}`);
  assert.ok(turns / 600 <= 2, 'at most two changes a second');
});

test('mending needs the exact cell, then the circuit runs at 150% for a minute', () => {
  const b = liarBench('cut');
  for (let x = 30; x < 38; x++) b.put('arc_lamp', x, 5);
  assert.equal(b.wires.mend(21, 5), false); assert.equal(b.wires.mend(20, 5), true);
  assert.equal(b.world.liar, null);
  b.run(60); near(b.wires.level(38, 5), 6 / 9);
  b.run(3600); near(b.wires.level(38, 5), 4 / 9);
});

test('a Snuffer only sabotages a powered net of 12 or more cells that it is standing by, in view', () => {
  const rand = () => 0.5, b = bench();
  b.put('amber_cell', 2, 5); b.put('arc_lamp', 12, 5); b.line(2, 12, 5); b.run(6);
  assert.equal(b.wires.plant(6, 5, b.tick, rand), false, '11 cells');
  b.wires.add(13, 5);
  assert.equal(b.wires.plant(6, 9, b.tick, rand), false, 'too far away');
  b.env.visible = () => false; b.run(6);
  assert.equal(b.wires.plant(6, 5, b.tick, rand), false, 'out of sight');
  b.env.visible = () => true; b.run(6);
  assert.equal(b.wires.plant(6, 4, 777, rand), true);
  assert.equal(b.world.liar.since, 777);
  assert.equal(b.wires.plant(6, 5, b.tick, rand), false, 'one at a time');
  const dead = bench(); dead.put('arc_lamp', 12, 5); dead.line(2, 20, 5); dead.run(6);
  assert.equal(dead.wires.plant(6, 5, 0, rand), false, 'no supply');
});

test('after a mend the peace lasts 18000 ticks, through a reload that restarts the clock', () => {
  const b = liarBench('cut'); b.run(6); b.wires.mend(20, 5);
  b.run(9000);
  b.wires = Wires.from(JSON.parse(JSON.stringify(b.wires)), b.world, b.lookup); b.tick = 0;
  b.run(8900); assert.equal(b.wires.plant(20, 5, b.tick, () => 0.5), false);
  b.run(200); assert.equal(b.wires.plant(20, 5, b.tick, () => 0.5), true);
});

test('every planted Liar is on bare filament and makes a difference somebody could see', () => {
  const kinds = new Set();
  for (let seed = 1; seed <= 200; seed++) {
    const b = liarBench(), rng = new RNG(seed);
    assert.equal(b.wires.plant(20, 5, b.tick, () => rng.next()), true);
    const l = b.world.liar; kinds.add(l.kind);
    assert.ok(b.wires.has(l.x, l.y)); assert.equal(b.lookup(l.x, l.y), 'air');
    let odd = 0;
    for (const v of [true, false]) { b.press(v); b.run(1200, () => { if (b.tick % 1200 > 60 && b.wires.live(38, 5) !== v) odd++; }); }
    assert.ok(odd > 0, `${l.kind} at ${l.x}`);
  }
  assert.deepEqual([...kinds].sort(), ['cut', 'flicker', 'stuck']);
});

test('ripping a Liar out by hand ends it without the bonus', () => {
  const b = liarBench('cut'); b.wires.remove(20, 5);
  assert.equal(b.world.liar, null); assert.equal(b.wires.boost, null);
  b.wires.add(20, 5); b.run(12);
  assert.equal(b.wires.level(38, 5), 1);
  assert.equal(b.wires.plant(20, 5, b.tick, () => 0.5), false);
});

test('a large grid rebuilds quickly enough to draw with a thumb', () => {
  const b = bench(400, 200);
  b.put('amber_cell', 0, 0);
  for (let y = 0; y < 60; y += 2) b.line(0, 199, y);
  b.drop(0, 0, 58);
  const t = process.hrtime.bigint();
  for (let n = 0; n < 10; n++) { b.wires.dirty = true; b.wires.step(n * 6, b.env); }
  const ms = Number(process.hrtime.bigint() - t) / 1e7;
  assert.equal(b.wires.live(199, 58), true);
  assert.ok(ms < 60, `${ms} ms per rebuild of ${b.wires.cells.size} cells`);
});
