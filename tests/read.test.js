import test from 'node:test';
import assert from 'node:assert/strict';
import { Read, RESPONSES, classify, wagerOdds } from '../src/systems/read.js';
import { RNG } from '../src/core/rng.js';

const OBS = { dx: 60, dist: 60, hpFrac: 1, airborne: false, wall: false, last: null };
const pred = (p) => { const conf = Math.max(...p); return { p, conf, top: RESPONSES[p.indexOf(conf)] }; };
const unlikely = (p) => RESPONSES.filter((_, i) => p.p[i] <= 0.25);

test('starts out expecting a step back, at even odds', () => {
  const p = new Read().predict(OBS);
  assert.equal(p.top, 'away');
  assert.ok(p.conf >= 0.5 && p.conf < 0.52, `conf ${p.conf}`);
  assert.ok(Math.abs(p.p.reduce((a, b) => a + b) - 1) < 1e-9);
});

test('learns that the answer depends on the situation', () => {
  const r = new Read(), rng = new RNG(4);
  for (let i = 0; i < 300; i++) {
    const wall = rng.chance(0.5);
    r.learn({ ...OBS, wall, last: r.last }, wall ? 'up' : 'guard');
  }
  assert.equal(r.predict({ ...OBS, wall: true, last: 'up' }).top, 'up');
  assert.equal(r.predict({ ...OBS, wall: false, last: 'up' }).top, 'guard');
});

test('reads a strict alternation, which looks clever and is not', () => {
  const r = new Read();
  for (let i = 0; i < 200; i++) r.learn({ ...OBS, last: r.last }, i % 2 ? 'toward' : 'up');
  assert.equal(r.predict({ ...OBS, last: 'up' }).top, 'toward');
  assert.equal(r.predict({ ...OBS, last: 'toward' }).top, 'up');
});

test('aimFor samples in proportion to the prediction', () => {
  const rng = new RNG(9), p = pred([0.1, 0.6, 0.2, 0.05, 0.05]), n = {};
  for (let i = 0; i < 20000; i++) { const a = new Read().aimFor(p, () => rng.next()); n[a] = (n[a] || 0) + 1; }
  RESPONSES.forEach((r, i) => assert.ok(Math.abs(n[r] / 20000 - p.p[i]) < 0.02, r));
  assert.ok(RESPONSES.includes(new Read().aimFor(p, () => 0.9999999999999999)));
});

test('judge pays surprise, never habit, luck or a hit', () => {
  const r = new Read(), sure = pred([0.0625, 0.7, 0.2, 0.02, 0.0175]), split = pred([0.05, 0.5, 0.4, 0.03, 0.02]), vague = pred([0.2, 0.3, 0.2, 0.15, 0.15]);
  assert.deepEqual(r.judge(sure, 'toward', false), { misread: true, surprise: 4, mult: 3 });
  assert.equal(r.judge(sure, 'guard', false).mult, 3, 'capped');
  assert.equal(r.judge(sure, 'toward', true).mult, 1, 'hurt');
  assert.equal(r.judge(sure, 'away', false).mult, 1, 'did the expected thing and the blow missed anyway');
  assert.equal(r.judge(split, 'up', false).misread, false, 'a likely second choice is not a misread');
  const small = r.judge(vague, 'toward', false);
  assert.ok(!small.misread && small.mult > 1.2 && small.mult <= 1.25, `chaos pays ${small.mult}`);
  assert.equal(r.judge(sure, 'sneeze', false).mult, 1);
});

test('classify names each response from either side', () => {
  const at = (o) => ({ x: 100, y: 200, vy: 0, onGround: true, guard: false, ...o });
  const cases = [
    [{ x: 140 }, 200, 'toward'], [{ x: 60 }, 200, 'away'], [{ x: 140 }, 20, 'away'], [{ x: 60 }, 20, 'toward'],
    [{ x: 106 }, 200, 'stay'], [{ y: 160, onGround: false, vy: -3 }, 200, 'up'], [{ x: 140, y: 190, onGround: false }, 200, 'up'],
    [{ x: 60, guard: true }, 200, 'guard'], [{ x: 148, y: 152 }, 200, 'toward'], [{ x: 110, y: 152 }, 200, 'up'],
    [{ x: 140, y: 230, onGround: false, vy: 4 }, 200, 'toward'],
  ];
  for (const [after, ax, want] of cases) assert.equal(classify(at({}), at(after), ax), want, JSON.stringify([after, ax]));
});

test('survives saving, damage and odd input', () => {
  const r = new Read(), rng = new RNG(2);
  for (let i = 0; i < 50; i++) r.learn({ ...OBS, last: r.last }, rng.pick(RESPONSES));
  const back = Read.from(JSON.parse(JSON.stringify(r)));
  assert.deepEqual(back.toJSON(), r.toJSON());
  for (const bad of [null, {}, { w: [[1]] }, { w: 'x', accuracy: 9 }]) assert.equal(Read.from(bad).predict(OBS).top, 'away');
  const p = r.predict({ dx: NaN, dist: Infinity });
  assert.ok(p.p.every(Number.isFinite));
  assert.equal(r.learn(OBS, 'sneeze'), false);
  assert.equal(r.seen, 50);
});

test('a fast fork forgets the lifetime habit first and leaves the original alone', () => {
  const life = new Read(0.02);
  for (let i = 0; i < 200; i++) life.learn({ ...OBS, last: 'away' }, 'away');
  const before = JSON.stringify(life), now = life.fork(0.3), o = { ...OBS, last: 'up' };
  for (let i = 0; i < 15; i++) now.learn(o, 'up');
  assert.equal(JSON.stringify(life), before);
  for (let i = 0; i < 15; i++) life.learn(o, 'up');
  assert.equal(now.predict(o).top, 'up');
  assert.equal(life.predict(o).top, 'away');
});

test('wager odds are the binomial tail, with a cut and a cap', () => {
  const even = wagerOdds(0.5);
  assert.ok(Math.abs(even.p - 386 / 1024) < 1e-9);
  assert.ok(Math.abs(even.pays - (0.95 * 386) / 638) < 1e-9);
  assert.equal(wagerOdds(1).pays, 5);
  assert.equal(wagerOdds(0).pays, 0);
  assert.equal(wagerOdds(0.9).pays, 5);
  // Over many bets at honest accuracy the house keeps about 5% of what it risks, so the bettor slowly loses.
  const rng = new RNG(77), { pays } = wagerOdds(0.55);
  let net = 0;
  for (let i = 0; i < 40000; i++) { let k = 0; for (let j = 0; j < 10; j++) k += rng.next() < 0.55; net += k < 6 ? pays : -1; }
  assert.ok(net / 40000 < 0 && net / 40000 > -0.06, `edge ${net / 40000}`);
});

// Five ways to play, 200 windups each, averaged over 60 worlds.
const STYLES = {
  predictable: () => (o, p, r) => (r.chance(0.1) ? r.pick(RESPONSES) : o.wall ? 'up' : 'away'),
  random: () => (o, p, r) => r.pick(RESPONSES),
  // Repeats itself until the eye is sure, then does something it thought unlikely.
  'habit breaker': () => { let run = 0; return (o, p, r) => (p.conf >= 0.6 && ++run > 3 ? ((run = 0), r.pick(unlikely(p))) : 'away'); },
  // Tries to farm misreads by always doing what the eye rules out.
  contrarian: () => (o, p) => RESPONSES[p.p.indexOf(Math.min(...p.p))],
};
function play(style) {
  const t = { first20: 0, last100: 0, hit: 0, misreads: 0, mult: 0, breakHit: 0, breaks: 0 }, WORLDS = 60;
  for (let s = 1; s <= WORLDS; s++) {
    const r = new RNG(s * 7919), read = new Read(), act = STYLES[style]();
    for (let i = 0; i < 200; i++) {
      const o = { dx: r.chance(0.5) ? 40 : -40, dist: r.range(20, 200), hpFrac: r.range(0.2, 1), airborne: r.chance(0.15), wall: r.chance(0.2), last: read.last };
      const p = read.predict(o), y = act(o, p, r), hurt = read.aimFor(p, () => r.next()) === y, j = read.judge(p, y, hurt), right = read.learn(o, y);
      if (i < 20) t.first20 += right / 20;
      if (i >= 100) t.last100 += right / 100;
      t.hit += hurt / 200; t.misreads += j.misread; t.mult += j.mult / 200;
      if (p.conf >= 0.5 && y !== p.top) { t.breaks++; t.breakHit += hurt; }
    }
  }
  const breakHit = t.breaks ? t.breakHit / t.breaks : 0;
  for (const k in t) t[k] /= WORLDS;
  return { ...t, breakHit };
}

test('learning is real: 200 windups against four kinds of player', () => {
  const out = Object.fromEntries(Object.keys(STYLES).map((k) => [k, play(k)]));
  const pc = (v) => `${(v * 100).toFixed(0)}%`.padStart(6);
  console.log('player         read 1-20  read 101-200  blows on target  misreads  avg counter  hit while breaking a sure read   (blind guessing: 20%)');
  for (const k in out) { const t = out[k]; console.log(`${k.padEnd(14)} ${pc(t.first20)}     ${pc(t.last100)}        ${pc(t.hit)}         ${t.misreads.toFixed(1).padStart(5)}     x${t.mult.toFixed(2)}     ${pc(t.breakHit)}`); }
  const { predictable: pr, random: ra, 'habit breaker': hb, contrarian: co } = out;
  assert.ok(pr.last100 > 0.8 && pr.last100 > pr.first20 + 0.05, 'a habit is learned, and learned better over time');
  assert.ok(ra.last100 > 0.15 && ra.last100 < 0.27, 'there is nothing to learn from noise');
  assert.ok(pr.hit > 0.55 && ra.hit < 0.25, 'the predictable player is aimed at far more often');
  assert.ok(hb.misreads > 1.5 * pr.misreads && hb.misreads > 3 * ra.misreads, 'building and breaking a habit pays best');
  assert.ok(hb.mult > ra.mult && hb.breakHit < 0.15, 'and the break itself is safe');
  assert.ok(ra.mult > 1.1, 'a player with no habits still earns something');
  assert.ok(co.misreads < 5, 'contradicting the eye every time only teaches it to doubt');
});
