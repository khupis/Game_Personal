// Every ordinary creature against a capable bot.
import test from 'node:test';
import assert from 'node:assert/strict';
import { make, run } from './helpers/world.js';
import { CREATURES } from '../src/data/creatures.js';
import { spawn } from '../src/entities/ai.js';
import { cx } from '../src/entities/physics.js';
import { Bot } from '../tools/bot.mjs';

test('every ordinary creature can be fought without errors', () => {
  for (const key in CREATURES) {
    if (CREATURES[key].boss || CREATURES[key].part) continue;
    const g = make(7), p = g.player; p.combs = 10; p.recalc(); p.wax = p.waxMax; p.slots[2] = { id: 'noonblade', n: 1 };
    const e = spawn(g, key, cx(p) + 70, p.y + p.h - 2), bot = new Bot('sharp');
    run(g, 1500, (q) => bot.io(q));
    for (const q of g.enemies) assert.ok([q.x, q.y, q.vx, q.vy, q.hp].every(Number.isFinite), key + ' went to nowhere');
    assert.ok(e.dead || e.hp <= e.hpMax);
  }
});
