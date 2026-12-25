import test from 'node:test';
import assert from 'node:assert/strict';
import { World, TS } from '../src/world/world.js';
import { T, TILES } from '../src/data/tiles.js';
import { hitsSolid } from '../src/entities/physics.js';
import { Ball, BOUNCE, TOP_SPEED } from '../src/entities/ball.js';

const FLOOR = 30;
function room() { // a stone box: floor at row 30, walls at columns 0 and 99
  const w = new World(100, 40, 1);
  for (let x = 0; x < 100; x++) for (let y = FLOOR; y < 40; y++) w.set(x, y, T.shale);
  for (let y = 0; y < FLOOR; y++) { w.set(0, y, T.shale); w.set(99, y, T.shale); }
  return w;
}
const run = (b, w, n, each = () => {}) => { for (let i = 0; i < n; i++) each(b.step(w), i); return b; };
const onFloor = (x = 400, size = 12) => new Ball(x, FLOOR * TS - size, size);

test('drops, bounces to about bounce squared of its height, and comes to rest', () => {
  const w = room(), b = new Ball(400, FLOOR * TS - 12 - 160);
  let landed = false, peak = Infinity, knock = 0;
  run(b, w, 90, (k) => { if (k && !landed) { landed = true; knock = k; } else if (landed) peak = Math.min(peak, b.y); });
  const rise = FLOOR * TS - 12 - peak;
  assert.ok(knock > 8); assert.ok(Math.abs(rise / 160 - BOUNCE ** 2) < 0.06, `rise ${rise}`);
  run(b, w, 400);
  assert.equal(b.resting, true); assert.equal(b.y + 12, FLOOR * TS); assert.equal(b.damage(), 0);
});

test('never enters terrain or passes top speed, whatever the kick', () => {
  const w = room();
  for (let x = 20; x < 90; x += 7) for (let y = 12; y < 28; y += 5) w.set(x, y, T.shale);
  for (const size of [12, 44]) for (let i = 0; i < 48; i++) {
    const b = new Ball(26, 60, size);
    b.kick(i * 0.131, 99, (i % 3) - 1);
    run(b, w, 500, () => {
      assert.ok(b.speed <= TOP_SPEED + 1e-9);
      assert.equal(hitsSolid(w, b.x, b.y, b.w, b.h), false);
      assert.ok(Number.isFinite(b.x + b.y));
    });
  }
});

test('rebounds from a wall, and the wall does not end a volley', () => {
  const w = room(), b = new Ball(99 * TS - 60, 200);
  b.kick(0, 10);
  let knock = 0; run(b, w, 12, (k) => { knock = Math.max(knock, k); });
  assert.ok(knock > 9.9); assert.ok(b.vx < -6 && b.vx > -6.3);
  assert.equal(b.kick(-1, 10), true); assert.equal(b.volley, 1);
});

test('volleys add 25% each up to four, and a floor ends them', () => {
  const w = room(), b = new Ball(400, 100);
  b.kick(-Math.PI / 2, 10); assert.equal(b.damage(), 30);
  const seen = [];
  for (let i = 0; i < 6; i++) { run(b, w, 8); assert.equal(b.kick(-Math.PI / 2, 10), true); seen.push(b.damage()); }
  assert.deepEqual(seen, [38, 45, 53, 60, 60, 60]);
  run(b, w, 1000);
  assert.equal(b.volley, 0);
  b.kick(0, 10); assert.equal(b.volley, 0);
});

test('one swing is one kick', () => {
  const w = room(), b = new Ball(400, 100);
  assert.equal(b.kick(0, 8), true); b.step(w);
  assert.equal(b.kick(0, 8), false); assert.equal(b.volley, 0);
});

test('spin bends the flight both ways', () => {
  const end = (s) => { const b = new Ball(400, 200); b.kick(0, 10, s); return run(b, room(), 20).y; };
  assert.ok(end(1) > end(0) + 15); assert.ok(end(-1) < end(0) - 15);
});

test('rolls to a stop on the flat', () => {
  const w = room(), b = onFloor(100);
  b.kick(0, 6); run(b, w, 30); assert.equal(b.onGround, true); assert.ok(b.turn > 0);
  run(b, w, 600); assert.equal(b.resting, true); assert.ok(b.x > 350 && b.x < 520, `x ${b.x}`);
});

test('a resting ball does no terrain work between naps, and falls when its floor is dug out', () => {
  const w = room(), b = onFloor(); run(b, w, 5); assert.equal(b.resting, true);
  let looks = 0; const solid = w.solid.bind(w); w.solid = (x, y) => { looks++; return solid(x, y); };
  b.nap = 0; run(b, w, 14); assert.equal(looks, 0);
  const tx = Math.floor(b.x / TS); w.set(tx, FLOOR, 0); w.set(tx + 1, FLOOR, 0);
  run(b, w, 60); assert.equal(b.y + 12, (FLOOR + 1) * TS);
});

test('lands on a walkway from above and passes it from below', () => {
  const w = room(); for (let x = 20; x < 30; x++) w.set(x, 20, T.platform);
  const b = run(new Ball(400, 200), w, 500); assert.equal(b.y + 12, 20 * TS); assert.equal(b.resting, true);
  const up = new Ball(400, 21 * TS + 4); up.kick(-Math.PI / 2, 9); run(up, w, 12); assert.ok(up.y + 12 < 20 * TS);
});

test('floats, rests afloat, and sinks when the water goes', () => {
  const w = room();
  for (let x = 1; x < 99; x++) for (let y = 24; y < FLOOR; y++) w.liq[w.idx(x, y)] = 255;
  const b = run(new Ball(400, 200), w, 900);
  assert.equal(b.resting, true); assert.ok(b.y < 24 * TS && b.y + 12 > 24 * TS);
  w.liq.fill(0); run(b, w, 400); assert.equal(b.y + 12, FLOOR * TS);
  const deep = new Ball(400, FLOOR * TS - 12); w.liq.fill(255); w.liq.fill(0, 0, w.idx(0, 24)); run(deep, w, 400);
  assert.ok(deep.y < 24 * TS);
});

test('works its way out when a block is placed on it', () => {
  const w = room(), b = onFloor(402); run(b, w, 5);
  w.set(25, FLOOR - 1, T.shale); run(b, w, 300);
  assert.equal(hitsSolid(w, b.x, b.y, 12, 12), false); assert.equal(b.y + 12, (FLOOR - 1) * TS);
});

test('comes back off a creature ready to be volleyed', () => {
  const w = room(), b = new Ball(400, 300); b.kick(0, 12); run(b, w, 8);
  b.bounceOff({ x: b.x + 8, y: 290, w: 20, h: 30 });
  assert.ok(b.vx < 0 && b.vy < 0); assert.equal(b.kick(0, 12), true); assert.equal(b.volley, 1);
});

test('survives a save', () => {
  const w = room(), b = new Ball(400, 100, 44); b.kick(-0.6, 11, 0.5); run(b, w, 9); b.kick(-0.6, 11, 0.5);
  const c = Ball.from(JSON.parse(JSON.stringify(b)));
  run(b, w, 40); run(c, w, 40);
  assert.deepEqual([c.x, c.y, c.volley, c.w], [b.x, b.y, b.volley, b.w]);
  assert.ok(TILES[T.shale].solid);
});
