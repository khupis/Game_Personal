// Particle swarm over the balance numbers. Bots of three skills fight each boss with the gear a player would have by then;
// the swarm looks for numbers that make the outcomes match TARGET. Usage: node tools/swarm.mjs [boss|all] [particles] [rounds] [fights]
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { cpus } from 'node:os';
import { writeFileSync } from 'node:fs';
import { World, TS } from '../src/world/world.js';
import { T, W } from '../src/data/tiles.js';
import { Game } from '../src/game/game.js';
import { TUNE } from '../src/data/tune.js';
import { Bot } from './bot.mjs';
import { cx, cy } from '../src/entities/physics.js';

const GEAR = {
  thornback: { bag: ['greyiron_cleaver', 'greyiron_bow'], arrow: ['barbed_arrow', 300], armor: 'verdite', combs: 2, heal: ['mending_draught', 6], charms: ['puff_bellows'] },
  snuffmother: { bag: ['salt_sabre', 'greyiron_bow'], arrow: ['ember_arrow', 400], armor: 'greyiron', combs: 4, heal: ['strong_mending', 6], charms: ['puff_bellows', 'sprint_laces'] },
  index: { bag: ['violane_glaive', 'violane_arbalest'], arrow: ['rime_arrow', 500], armor: 'violane', combs: 7, heal: ['strong_mending', 8], charms: ['puff_bellows', 'thorn_band', 'sprint_laces'] },
  kilnheart: { bag: ['cinder_maul', 'kilnbore'], arrow: ['charcoal', 900], armor: 'cinder', combs: 10, heal: ['royal_mending', 8], charms: ['paper_wings', 'thorn_band', 'sprint_laces', 'keen_monocle'] },
};
// share of fights each skill should win, and how long a win should take in seconds
const TARGET = { new: 0.3, steady: 0.65, sharp: 0.92, secs: { thornback: 60, snuffmother: 80, index: 100, kilnheart: 130 } };
const LIMIT = 60 * 240;

function arena(boss) {
  const w = new World(220, 90, 5), floor = 60;
  w.surface.fill(floor); w.horizon = 72; w.spawn = { x: 110, y: floor - 1 }; w.lampAt = { x: 2, y: 40 }; w.waylamps = []; w.zones.kilnY = 88;
  for (let x = 0; x < w.w; x++) for (let y = floor; y < w.h; y++) w.tiles[w.idx(x, y)] = T.shale;
  for (const x of [0, 1, 218, 219]) for (let y = 0; y < floor; y++) w.tiles[w.idx(x, y)] = T.shale;
  for (let x = 70; x < 150; x += 8) { w.tiles[w.idx(x, floor - 1)] = x % 16 ? T.candle : T.fen_lamp; }
  for (const x0 of [86, 122]) for (let i = 0; i < 12; i++) { w.tiles[w.idx(x0 + i, floor - 6)] = T.platform; if (i % 5 === 2) w.tiles[w.idx(x0 + i, floor - 7)] = T.fen_lamp; }
  if (boss === 'kilnheart') for (let x = 0; x < w.w; x++) w.walls[w.idx(x, 40)] = W.firebrick_wall;
  w.dirty.clear();
  return w;
}
export function fight(boss, skill, trace, watch) {
  const g = Game.create({ world: arena(boss), settings: { sound: 0, music: 0, shake: 0, assist: false, smart: true, bright: 0 }, mode: 'lantern' }), p = g.player, k = GEAR[boss];
  p.slots.fill(null); k.bag.forEach((id) => p.give(id, 1)); p.give(...k.arrow); p.give(...k.heal);
  for (const [s, n] of [['head', 'shade'], ['body', 'coat'], ['feet', 'boots']]) p.armor[s] = { id: `${k.armor}_${n}`, n: 1 };
  k.charms.forEach((id, i) => (p.charms[i] = { id, n: 1 })); p.combs = k.combs; p.recalc(); p.wax = p.waxMax;
  g.people = []; g.time = boss === 'snuffmother' ? 0.68 : 0.2; g.flags.metDreg = true;
  g.spawnBoss(boss); const e = g.boss, bot = new Bot(skill); watch?.(g, e, bot);
  let t = 0; const out = { win: false, stuck: false };
  while (t++ < LIMIT) {
    if (boss === 'snuffmother') g.time = 0.7;
    if (t % 15 === 1) { const tx = Math.floor(cx(p) / TS), ty = Math.floor(cy(p) / TS); g.relight(tx - 20, ty - 14, 40, 28); }
    g.update(bot.io(g));
    if (trace && t % 300 === 0) console.log((t / 60).toFixed(0) + 's', 'wax', p.wax.toFixed(0), 'boss', e.hp, e.state, e.plan || '', 'at', cx(e).toFixed(0), cy(e).toFixed(0), 'me', cx(p).toFixed(0), 'acc', g.read.accuracy.toFixed(2), 'misreads', g.stats.misreads);
    if (g.flags[boss]) { out.win = true; break; } if (p.dead) break;
  }
  return { ...out, secs: t / 60, left: Math.max(0, e.hp / e.hpMax), misreads: g.stats.misreads, rolls: g.stats.rolls || 0, wax: p.wax / p.waxMax, acc: g.read.accuracy };
}
/** Lower is better. Uses how close a lost fight was, so the swarm has a slope to follow. */
function score(boss, x, n) {
  TUNE.of[boss] = { hp: x[0], dmg: x[1] };
  let cost = 0; const rows = {};
  for (const s of ['new', 'steady', 'sharp']) {
    const f = Array.from({ length: n }, () => fight(boss, s)), won = f.filter((q) => q.win), soft = f.reduce((a, q) => a + (q.win ? 0.75 + 0.25 * q.wax : 0.5 * (1 - q.left)), 0) / n, rate = won.length / n;
    const secs = won.length ? won.reduce((a, q) => a + q.secs, 0) / won.length : f.reduce((a, q) => a + q.secs, 0) / n;
    cost += (rate - TARGET[s]) ** 2 * 3 + (soft - TARGET[s]) ** 2 + (s === 'steady' ? (Math.log(secs / TARGET.secs[boss])) ** 2 * 0.6 : 0);
    rows[s] = { rate: +rate.toFixed(2), secs: +secs.toFixed(0), misreads: +(f.reduce((a, q) => a + q.misreads, 0) / n).toFixed(1) };
  }
  cost += ((x[0] - 1) ** 2 + (x[1] - 1) ** 2) * 0.02; // prefer the hand-set numbers when it makes no difference
  return { cost, rows };
}

if (!isMainThread) {
  parentPort.on('message', (m) => parentPort.postMessage({ id: m.id, ...score(m.boss, m.x, m.n) }));
} else if (process.argv[1].endsWith('swarm.mjs')) {
  const [which = 'all', P = 12, ROUNDS = 8, N = 8] = process.argv.slice(2).map((v, i) => (i ? +v : v));
  const pool = Array.from({ length: Math.max(1, cpus().length - 1) }, () => new Worker(new URL(import.meta.url), { workerData })), waiting = new Map(); let next = 0;
  pool.forEach((w) => { w.on('message', (m) => { waiting.get(m.id)(m); waiting.delete(m.id); }); w.on('error', (e) => { console.error(e); process.exit(1); }); });
  const ask = (boss, x, n) => new Promise((res) => { const id = next++; waiting.set(id, res); pool[id % pool.length].postMessage({ id, boss, x, n }); });
  const LO = [0.4, 0.35], HI = [2.6, 2.4], found = { ...TUNE.of };
  for (const boss of which === 'all' ? Object.keys(GEAR) : which.split(',')) {
    const seen = []; // every point anyone has tried
    // A few fights can be lucky, so a point is judged together with what its neighbours found.
    const judge = (x) => { let w = 0.25, c = 0.25 * 1.5; for (const q of seen) { const k = Math.exp(-((q.x[0] - x[0]) ** 2 + (q.x[1] - x[1]) ** 2) / 0.03); w += k; c += k * q.cost; } return c / w; };
    const swarm = Array.from({ length: P }, (_, i) => { const x = i ? LO.map((l, d) => l + ((i * [0.618, 0.414][d]) % 1) * (HI[d] - l)) : [1, 1]; return { x, v: [0, 0], best: x }; });
    let top = [1, 1];
    for (let r = 0; r < ROUNDS; r++) {
      const res = await Promise.all(swarm.map((q) => ask(boss, q.x, N)));
      res.forEach((m, i) => seen.push({ x: [...swarm[i].x], cost: m.cost, rows: m.rows }));
      for (const q of swarm) if (judge(q.x) < judge(q.best)) q.best = [...q.x];
      top = seen.reduce((m, q) => (judge(q.x) < judge(m) ? q.x : m), top);
      const inertia = 0.75 - 0.45 * (r / ROUNDS);
      for (const q of swarm) q.x = q.x.map((v, d) => { q.v[d] = inertia * q.v[d] + 1.4 * Math.random() * (q.best[d] - v) + 1.4 * Math.random() * (top[d] - v); const nx = v + q.v[d]; if (nx < LO[d] || nx > HI[d]) q.v[d] *= -0.5; return Math.min(HI[d], Math.max(LO[d], nx)); });
      console.log(boss, 'round', r + 1, 'judged', judge(top).toFixed(3), 'hp x' + top[0].toFixed(2), 'dmg x' + top[1].toFixed(2));
    }
    const sure = await ask(boss, top, N * 5);
    console.log(boss, 'confirmed', sure.cost.toFixed(3), 'hp x' + top[0].toFixed(2), 'dmg x' + top[1].toFixed(2), JSON.stringify(sure.rows));
    found[boss] = { hp: +top[0].toFixed(2), dmg: +top[1].toFixed(2) };
  }
  writeFileSync(process.env.OUT || 'swarm-result.json', JSON.stringify(found, null, 2));
  console.log(JSON.stringify(found));
  pool.forEach((w) => w.terminate());
}
