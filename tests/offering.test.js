import test from 'node:test';
import assert from 'node:assert/strict';
import { Offering, isOpen, COOLDOWN, RIPE, LIFE, LURE, CHEW, OPEN, DOUBLE, PIPS } from '../src/systems/offering.js';

const hero = (p = {}) => ({ x: 1000, y: 500, w: 14, h: 28, wax: 100, waxMax: 100, ...p });
const beast = (dx, p = {}) => ({ x: 1000 + dx, y: 510, w: 16, h: 18, hp: 30, ...p });

test('placing costs 15% of maximum wax and sets the bait at the feet', () => {
  const o = new Offering(), p = hero({ waxMax: 200, wax: 120 });
  const b = o.place(p, 10);
  assert.equal(p.wax, 90);
  assert.equal(b.y + b.h, p.y + p.h);
  assert.equal(o.bait, b);
});

test('refuses below a quarter of maximum wax, and never kills', () => {
  const o = new Offering(), low = hero({ wax: 24 }), edge = hero({ wax: 25 });
  assert.equal(o.place(low, 0), null);
  assert.equal(low.wax, 24);
  assert.ok(o.place(edge, 0));
  assert.equal(edge.wax, 10);
});

test('one bait at a time, with a cooldown counted from placing', () => {
  const o = new Offering(), p = hero();
  o.place(p, 0);
  assert.equal(o.place(p, 5), null);
  o.step(5, [beast(0)], p);
  assert.equal(o.bait, null);
  assert.equal(o.place(p, COOLDOWN - 1), null);
  assert.ok(o.place(p, COOLDOWN));
});

test('a clock that restarts after a load does not lock the button', () => {
  const o = new Offering();
  o.place(hero(), 500000);
  const back = Offering.from(JSON.parse(JSON.stringify(o)));
  back.step(3, [], hero());
  assert.equal(back.bait, null);
  assert.ok(back.place(hero(), 4));
});

test('lures creatures in range and leaves the rest alone', () => {
  const o = new Offering(), near = beast(LURE - 20), far = beast(LURE + 40), dead = beast(60, { hp: 0 });
  const b = o.place(hero(), 0);
  o.step(1, [near, far, dead]);
  assert.deepEqual(near.lure, { x: b.x + 5, y: b.y + 7 });
  assert.equal(far.lure, null);
  assert.equal(dead.lure, null);
});

test('the taker chews, then opens up, then recovers', () => {
  const o = new Offering(), c = beast(0), other = beast(80);
  o.place(hero(), 0);
  const ev = o.step(20, [other, c]);
  assert.equal(ev.type, 'take');
  assert.equal(ev.creature, c);
  assert.equal(c.stun, CHEW);
  assert.equal(other.lure, null);
  assert.equal(isOpen(c, 21), false);
  o.step(20 + CHEW - 1, [c]);
  assert.equal(isOpen(c, 20 + CHEW - 1), false);
  o.step(20 + CHEW, [c]);
  assert.equal(isOpen(c, 20 + CHEW), true);
  assert.equal(isOpen(c, 20 + CHEW + OPEN), false);
});

test('only the closest of two takers gets it, and a longer stun is kept', () => {
  const o = new Offering(), a = beast(9), b = beast(0, { stun: 300 });
  o.place(hero(), 0);
  assert.equal(o.step(1, [a, b]).creature, b);
  assert.equal(b.stun, 300);
  assert.ok(!a.chew);
});

test('wary creatures ignore it unless blinded', () => {
  const o = new Offering(), c = beast(0, { wary: true, blind: 50 });
  o.place(hero(), 0);
  assert.equal(o.step(50, [c]), null);
  assert.equal(c.lure, null);
  c.blind = 90;
  assert.equal(o.step(51, [c]).type, 'take');
});

test('untouched bait is refunded in full, but not early and not from afar', () => {
  const o = new Offering(), p = hero();
  o.place(p, 0);
  assert.equal(o.pickup(p, RIPE - 1), 0);
  assert.equal(o.pickup(hero({ x: 1200 }), RIPE), 0);
  assert.equal(o.pickup(p, RIPE), 15);
  assert.equal(p.wax, 100);
  assert.equal(o.bait, null);
  assert.equal(o.pickup(p, RIPE + 1), 0);
});

test('expired bait gives back half, and no refund passes the maximum', () => {
  const o = new Offering(), p = hero();
  o.place(p, 0);
  assert.equal(o.step(LIFE - 1, []), null);
  assert.deepEqual(o.step(LIFE, []), { type: 'expire', wax: 8 });
  assert.equal(p.wax, 93);
  o.place(p, LIFE);
  p.wax = 99;
  assert.equal(o.pickup(p, LIFE + RIPE), 1);
  assert.equal(p.wax, 100);
});

test('tempo: two per take, one per double stagger, capped, then spent on a Double Move', () => {
  const o = new Offering(), p = hero({ wax: 100 });
  o.place(p, 0);
  o.step(1, [beast(0)]);
  assert.equal(o.tempo, 2);
  o.staggered(1);
  assert.equal(o.tempo, 2);
  assert.equal(o.spend(2), false);
  for (let i = 0; i < 9; i++) o.staggered(2);
  assert.equal(o.tempo, PIPS);
  assert.equal(o.spend(100), true);
  assert.equal(o.tempo, 0);
  assert.equal(o.frozen(100 + DOUBLE - 1), true);
  assert.equal(o.frozen(100 + DOUBLE), false);
});

test('survives a save with bait on the ground', () => {
  const o = new Offering(), p = hero();
  o.place(p, 0); o.gain(3);
  const back = Offering.from(JSON.parse(JSON.stringify(o)));
  assert.equal(back.tempo, 3);
  assert.equal(back.pickup(p, RIPE), 15);
  assert.equal(Offering.from(undefined).bait, null);
});
