// A bot lives through one full day.
import test from 'node:test';
import assert from 'node:assert/strict';
import { make, light } from './helpers/world.js';
import { DAY } from '../src/game/game.js';
import { Bot } from '../tools/bot.mjs';

test('a full day passes, with weather, creatures and a dawn', () => {
  const g = make(3), bot = new Bot('steady'); let most = 0;
  for (let i = 0; i < DAY * 1.05; i++) { if (i % 12 === 0) light(g); g.update(bot.io(g)); most = Math.max(most, g.enemies.length); }
  assert.equal(g.day, 2); assert.ok(most > 0, 'nothing ever came'); assert.ok(most < 40, `${most} creatures at once`); assert.ok(g.drops.length < 221);
});
