import test from 'node:test';
import assert from 'node:assert/strict';
import { Guard, weighIn, RECHARGE, GRACE, COUNTER, STAGGER } from '../src/systems/guard.js';

const blow = (tick, o = {}) => ({ dmg: 40, dir: -1, facing: 1, tick, ...o });
const at = (age, o) => { const g = new Guard(); g.press(100); return g.resolve(blow(100 + age, o)); };

test('ticks 0 to 8 roll, 9 to 20 glance, then the shield', () => {
  for (const age of [0, 8]) assert.deepEqual(at(age), { result: 'roll', dmg: 0, stagger: STAGGER, reflect: true, flame: 0, counterUntil: 100 + age + COUNTER });
  for (const age of [9, 20]) { const r = at(age); assert.equal(r.result, 'glance'); assert.equal(r.dmg, 10); assert.equal(r.stagger, 0); assert.equal(r.reflect, false); }
  const s = at(21);
  assert.equal(s.result, 'shield'); assert.equal(s.dmg, 16); assert.equal(s.flame, 8);
});

test('assist and weigh-in widen the roll window and push the glance back', () => {
  assert.equal(at(16, { assist: true }).result, 'roll');
  assert.equal(at(17, { assist: true }).result, 'glance');
  const { bonus } = weighIn(0, 1500);
  assert.equal(at(14, { bonus }).result, 'roll');
  assert.equal(at(15, { bonus }).result, 'glance');
});

test('the shield only covers the front and must be paid for', () => {
  assert.equal(at(30, { dir: 1 }).result, 'hit');
  assert.equal(at(30, { dir: 0 }).result, 'shield');
  assert.equal(at(30, { flameLeft: 7 }).result, 'hit');
  assert.equal(at(30, { dir: 1 }).dmg, 40);
});

test('a tap keeps its window but not a shield', () => {
  const g = new Guard(); g.press(0); g.release(2);
  assert.equal(g.stance(6), 'roll'); assert.equal(g.stance(18), 'glance'); assert.equal(g.stance(21), 'none');
});

test('counters: strength, expiry, spending, and never downgraded', () => {
  const g = new Guard(); g.press(0); g.resolve(blow(4));
  assert.equal(g.counterMult(4), 2.2); assert.equal(g.counterMult(44), 2.2); assert.equal(g.counterMult(45), 1);
  g.resolve(blow(12)); // glance while the better counter is open
  assert.equal(g.counterMult(20), 2.2);
  assert.equal(g.spendCounter(20), 2.2); assert.equal(g.spendCounter(20), 1);
  const h = new Guard(); h.press(0); h.resolve(blow(10));
  assert.equal(h.counterMult(11), 1.5);
  const b = new Guard(); b.press(0); b.resolve(blow(1, { bonus: weighIn(0, 60).bonus }));
  assert.equal(b.counterMult(2), 2.45);
});

test('a whiffed press needs the recharge, a clean roll does not', () => {
  const g = new Guard(); g.press(0); g.release(1);
  assert.equal(g.press(RECHARGE - 1).fresh, false);
  assert.equal(g.stance(RECHARGE - 1), 'shield');
  g.release(RECHARGE);
  assert.equal(g.press(RECHARGE).fresh, true);
  g.resolve(blow(RECHARGE + 3)); g.release(RECHARGE + 4);
  assert.equal(g.press(RECHARGE + 5).fresh, true);
});

test('drumming the button rolls less than a quarter of the time', () => {
  for (let gap = 2; gap <= 60; gap++) {
    const g = new Guard(); let rolled = 0;
    for (let t = 0; t < 6000; t++) {
      if (t % gap === 0) { g.release(t); g.press(t); }
      if (g.stance(t) === 'roll') rolled++;
    }
    assert.ok(rolled / 6000 < 0.25, `gap ${gap}: ${rolled / 6000}`);
  }
});

test('holding the button down is one press', () => {
  const g = new Guard(); g.press(0);
  assert.equal(g.press(200).fresh, false);
  assert.equal(g.stance(200), 'shield');
});

test('a press within the grace turns a landed blow into a roll', () => {
  const g = new Guard(), src = { name: 'hog' };
  assert.equal(g.queue(blow(50, { src })), true);
  assert.equal(g.settle(50).length, 0);
  assert.equal(g.late(50 + GRACE), true);
  assert.deepEqual(g.press(50 + GRACE), { fresh: true, saved: true });
  const [out] = g.settle(50 + GRACE);
  assert.equal(out.result, 'roll'); assert.equal(out.dmg, 0); assert.equal(out.src, src);
  assert.equal(out.counterUntil, 55 + COUNTER);
  assert.equal(g.settle(60).length, 0);
});

test('without a press the blow lands once, in full, after the grace', () => {
  const g = new Guard(), landed = [];
  for (let t = 0; t < 30; t++) {
    if (t < 4) g.queue(blow(t)); // the same creature overlapping for several ticks
    landed.push(...g.settle(t).map((h) => [t, h.result, h.dmg]));
  }
  assert.deepEqual(landed, [[GRACE, 'hit', 40]]);
  assert.equal(g.press(30).saved, false);
});

test('a press that is not recharged cannot rescue a blow', () => {
  const g = new Guard(); g.press(0); g.release(1);
  g.queue(blow(30));
  assert.equal(g.press(32).saved, false);
  assert.equal(g.settle(35)[0].result, 'hit');
});

test('answered blows settle on the same tick', () => {
  const g = new Guard(); g.press(0);
  g.queue(blow(2)); g.queue(blow(2));
  assert.deepEqual(g.settle(2).map((h) => h.result), ['roll', 'roll']);
});

test('small blows never round down to nothing unless rolled, and reset clears all', () => {
  assert.equal(at(12, { dmg: 1 }).dmg, 1); assert.equal(at(30, { dmg: 1 }).dmg, 1); assert.equal(at(3, { dmg: 1 }).dmg, 0);
  const g = new Guard(); g.press(0); g.resolve(blow(1)); g.queue(blow(30)); g.reset();
  assert.equal(g.counterMult(2), 1); assert.equal(g.settle(99).length, 0); assert.equal(g.stance(2), 'none');
});

test('weigh-in classes and rewards', () => {
  assert.deepEqual(weighIn(7, 49), { you: 'Taper', them: 'Taper', up: 0, bonus: { window: 0, counter: 0, coins: 0 } });
  assert.deepEqual(weighIn(8, 1500), { you: 'Candle', them: 'Beacon', up: 2, bonus: { window: 4, counter: 0.5, coins: 1 } });
  assert.equal(weighIn(15, 120).them, 'Pillar'); assert.equal(weighIn(25, 1).you, 'Pillar'); assert.equal(weighIn(26, 1).you, 'Beacon');
  assert.equal(weighIn(39, 20).up, 0);
});
