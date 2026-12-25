// Shared by the whole-game tests.
import { generate } from '../../src/world/gen.js';
import { TS } from '../../src/world/world.js';
import { Game } from '../../src/game/game.js';

export const settings = { sound: 0, music: 0, shake: 0, assist: false, smart: true, bright: 0 };
export const make = (seed = 7) => { const it = generate(seed, 'small', 'Test'); let r; do r = it.next(); while (!r.done); return Game.create({ world: r.value, settings, mode: 'lantern' }); };
export const light = (g) => g.relight(Math.floor(g.player.x / TS) - 28, Math.floor(g.player.y / TS) - 20, 56, 40);
export const run = (g, n, io) => { for (let i = 0; i < n; i++) { if (i % 10 === 0) light(g); g.update(typeof io === 'function' ? io(g, i) : io || {}); } };

