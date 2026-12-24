import test from 'node:test';
import assert from 'node:assert/strict';
import { Mote, CONTEXTS, ACTS, EVENTS, TODDLER_WORDS } from '../src/systems/mote.js';
import { RESPONSES } from '../src/systems/read.js';
import { ITEMS } from '../src/data/items.js';
import { CREATURES } from '../src/data/creatures.js';
import { RNG } from '../src/core/rng.js';

const dice = (seed) => { const r = new RNG(seed); return () => r.next(); };
const WANT = { dark: 'light', fight: 'bait', digging: 'fetch', hurt: 'hide' };
function raise(m, lessons, rand, want = WANT) {
  for (let i = 0; m.lessons < lessons; i++) { const c = CONTEXTS[i % 4]; if (m.choose(c, rand) === want[c]) m.praise(); else m.scold(); }
  return m;
}

test('150 lessons raise it to do as it was told, whatever that was', () => {
  for (let s = 1; s <= 30; s++) {
    const m = raise(new Mote(), 150, dice(s));
    for (const c of CONTEXTS) { assert.equal(m.best(c), WANT[c], `seed ${s} ${c}`); assert.equal(m.plan(c), WANT[c]); }
    const odd = raise(new Mote(), 150, dice(s), { dark: 'hide', fight: 'fetch', digging: 'bite', hurt: 'light' });
    assert.equal(odd.best('dark'), 'hide');
  }
});

test('starts scattered and settles down', () => {
  const m = new Mote(), rand = dice(5), share = () => { let n = 0; for (let i = 0; i < 2000; i++) n += m.choose('dark', rand) === 'light'; return n / 2000; };
  assert.ok(share() < 0.3);
  raise(m, 150, rand);
  assert.ok(share() > 0.9);
  assert.equal(m.epsilon, 0.05);
});

test('one verdict per act, and none before the first', () => {
  const m = new Mote();
  assert.equal(m.praise(), false);
  m.choose('dark', dice(1));
  assert.deepEqual([m.praise(), m.praise(), m.scold(), m.lessons], [true, false, false, 1]);
  assert.equal(m.reward(0.2), true);
  assert.equal(m.lessons, 1, 'being useful is not a lesson');
});

test('ages at 15, 40 and 150 lessons', () => {
  const m = new Mote();
  for (const [n, age] of [[0, 0], [14, 0], [15, 1], [40, 2], [149, 2], [150, 3]]) { m.lessons = n; assert.equal(m.age, age); }
});

test('the finale copies habits, but not where it was corrected', () => {
  const m = new Mote(), rand = dice(3);
  for (let i = 0; i < 500; i++) { m.note('digging', 'fetch'); m.note('hurt', 'bite'); }
  assert.equal(m.plan('digging'), 'fetch');
  for (let i = 0; i < 3; i++) { m.now = { ctx: 'hurt', act: 'bite', told: false }; m.scold(); }
  assert.notEqual(m.plan('hurt'), 'bite');
  let n = 0;
  for (let i = 0; i < 1000; i++) n += m.plan('digging', rand) === 'fetch';
  assert.ok(n > 700 && n < 1000, `mostly the habit, with some life in it: ${n}`);
  for (let i = 0; i < 300; i++) m.note('digging', 'light');
  assert.equal(m.plan('digging'), 'light', 'recent habits win');
  m.note('nowhere', 'light'); m.note('dark', 'juggle');
  assert.deepEqual(m.habits.dark, [0, 0, 0, 0, 0]);
});

test('every event has something to say at every age, and no loose ends', () => {
  const m = new Mote(), rand = dice(8), names = Object.keys(TODDLER_WORDS).map((k) => 'name:' + k);
  for (const lessons of [0, 15, 40, 150]) {
    m.lessons = lessons;
    for (const e of [...EVENTS, ...names]) {
      let line = null, quiet = 0;
      for (let i = 0; i < 200; i++) { const l = m.say(e, rand); if (l) line = l; else quiet++; }
      assert.ok(line, `${e} at age ${m.age}`);
      assert.ok(line.length <= 90 && !/[{}\u2014]|undefined/.test(line) && line[0] === line[0].toUpperCase(), line);
      if (e.startsWith('name')) assert.ok(quiet > 60, 'does not name every single thing');
    }
  }
  assert.equal(m.say('nonsense', rand), null);
  assert.equal(m.say('name:nonsense', rand), null);
});

test('wrong names while young, real names later, for things that exist', () => {
  for (const k of Object.keys(TODDLER_WORDS)) assert.ok(ITEMS[k] || CREATURES[k], k);
  const m = new Mote(), always = () => 0;
  assert.equal(m.say('name:charcoal', always), 'Hot crumb!');
  m.lessons = 40;
  assert.match(m.say('name:charcoal', always), /^Charcoal\. I used to call that hot crumb/);
});

test('only a grown Mote can call the Dark\'s guess', () => {
  const m = new Mote();
  assert.equal(m.say('read:up', Math.random), null);
  m.lessons = 150;
  for (const r of RESPONSES) assert.ok(m.say('read:' + r, () => 0.99));
});

test('survives saving and damage', () => {
  const m = raise(new Mote(), 60, dice(6));
  m.note('dark', 'light');
  const back = Mote.from(JSON.parse(JSON.stringify(m)));
  assert.deepEqual(back.toJSON(), JSON.parse(JSON.stringify(m)));
  for (const bad of [null, {}, { q: { dark: [1] }, lessons: 'many' }]) { const b = Mote.from(bad); assert.equal(b.lessons, 0); assert.ok(ACTS.includes(b.choose('dark', dice(2)))); }
});
