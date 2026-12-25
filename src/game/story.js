// The parts of the game that are about somebody: Mote growing up, Dreg's bets, the sealed vaults,
// the Ledger, and the day the town has to manage without you.
import { TS } from '../world/world.js';
import { T } from '../data/tiles.js';
import { GOALS } from '../data/goals.js';
import { Mote, MOTE_EVERY, TODDLER_WORDS } from '../systems/mote.js';
import { wagerOdds } from '../systems/read.js';
import { INSCRIPTIONS, decode, solved } from '../systems/cipher.js';
import { spawn } from '../entities/ai.js';
import { hitsSolid, cx, cy } from '../entities/physics.js';
import { groundAt, isNight } from './spawner.js';
import { clamp } from '../core/rng.js';

const rnd = Math.random;
const dist = (a, b) => Math.hypot(cx(a) - cx(b), cy(a) - cy(b));
const say = (g, event, ticks = 200) => { const line = g.mote && g.mote.say(event, rnd); if (line) g.moteSay(line, ticks); return line; };

// ================================================================ Mote
const HELPED = 0.2; // what an act earns by simply turning out well
const GLOW = [0.34, 0.27, 0.16], BRIGHT = [1.05, 0.82, 0.46];

function body(g) {
  if (!g.moteBody) {
    const p = g.player;
    g.moteBody = { key: 'mote', x: cx(p) - 5, y: p.y - 14, w: 10, h: 10, vx: 0, vy: 0, dir: 1, frame: 0, t: 0, bait: 0, burn: 0, hide: 0, fetch: 0, prey: null, bites: 0, wait: MOTE_EVERY / 2, light: GLOW, glow: 0 };
  }
  return g.moteBody;
}
/** Dreg hands the jar over. Safe to call twice. */
export function meetDreg(g) {
  g.flags.metDreg = true;
  if (g.mote) return false;
  g.mote = new Mote(); g.moteBody = null; body(g);
  g.sfx('light'); g.fx.burst(cx(g.moteBody), cy(g.moteBody), 18, ['#fff3c4', '#ffb45a'], { glow: true, speed: 2 });
  g.say('Dreg gives you a spark in a jar. "It copies people. I had to get rid of it before it copied me."');
  say(g, 'wake', 260);
  return true;
}

/** What is going on, in the four words Mote knows for it. */
export function context(g) {
  const p = g.player;
  if (p.wax < p.waxMax * 0.4) return 'hurt';
  if (g.nearestEnemy(cx(p), cy(p), 220)) return 'fight';
  const l = g.light?.at(cx(p) / TS, cy(p) / TS);
  return l !== null && l !== undefined && l < 0.42 ? 'dark' : 'digging';
}
/** The player did something Mote also knows how to do: light, bite, fetch, bait or hide. */
export function noteHabit(g, act) { if (g.mote) g.mote.note(context(g), act); }

const strength = (g) => 9 + g.mote.age * 5 + g.shards() * 7;
/** Carry out an act. Returns true when it was some use. `far` widens everything for the finale. */
function perform(g, act, ctx, far = 1) {
  const b = body(g), p = g.player;
  if (act === 'light') {
    b.burn = 620;
    const n = g.hooks?.relight?.(g, Math.floor(cx(b) / TS), Math.floor(cy(b) / TS), 5 * far) || 0;
    g.sfx('light');
    return ctx === 'dark' || n > 0;
  }
  if (act === 'bite') { b.prey = g.nearestEnemy(cx(p), cy(p), 250 * far); b.bites = 1 + (g.mote.age > 1 ? 1 : 0); return false; } // it is paid when the teeth land
  if (act === 'bait') {
    const e = g.nearestEnemy(cx(p), cy(p), 260 * far);
    b.bait = 170; b.side = e ? Math.sign(cx(p) - cx(e)) || 1 : -p.dir; b.wax = p.wax; b.useful = !!e;
    return false; // judged when it is over
  }
  if (act === 'fetch') {
    b.fetch = 130;
    const some = g.drops.some((d) => dist(d, p) < 340 * far);
    if (!some && ctx === 'digging' && rnd() < 0.35) { g.drop('glint', 1 + Math.floor(rnd() * (2 + g.mote.age)), cx(b), cy(b)); return true; }
    return some;
  }
  b.hide = 180;
  return ctx === 'hurt';
}

function moveMote(g, b) {
  const p = g.player;
  b.t++; b.frame = Math.floor(b.t * 0.12) % 4;
  for (const k of ['bait', 'burn', 'hide', 'fetch']) if (b[k] > 0) b[k]--;
  let tx = cx(p) - p.dir * 20, ty = p.y - 6 + Math.sin(b.t * 0.06) * 4, top = 4.2;
  if (b.prey && (b.prey.dead || b.bites <= 0 || dist(b.prey, p) > 460)) b.prey = null;
  if (b.prey) { tx = cx(b.prey); ty = cy(b.prey); top = 6.4; }
  else if (b.bait > 0) { tx = cx(p) + b.side * 86 + Math.cos(b.t * 0.15) * 22; ty = p.y - 26 + Math.sin(b.t * 0.19) * 16; top = 5; }
  else if (b.hide > 0) { tx = cx(p) - p.dir * 7; ty = p.y + 16; }
  const dx = tx - cx(b), dy = ty - cy(b), d = Math.hypot(dx, dy) || 1, pull = Math.min(1, d / 40) * 0.62;
  b.vx = clamp((b.vx + (dx / d) * pull) * 0.88, -top, top); b.vy = clamp((b.vy + (dy / d) * pull) * 0.88, -top, top);
  b.x += b.vx; b.y += b.vy; if (Math.abs(b.vx) > 0.3) b.dir = Math.sign(b.vx);
  if (Math.hypot(cx(p) - cx(b), cy(p) - cy(b)) > 520) { b.x = cx(p) - 5; b.y = p.y - 14; b.vx = b.vy = 0; b.prey = null; }
  b.alpha = b.hide > 0 ? 0.45 : 1; b.light = b.burn > 0 ? BRIGHT : GLOW; b.glow = b.burn;
  if (b.burn > 0 && b.t % 9 === 0) g.fx.add(cx(b), cy(b), (rnd() - 0.5) * 0.6, -0.6, 24, '#ffb45a', { glow: true, g: -0.01 });

  if (b.prey && dist(b, b.prey) < 12 + b.prey.w / 2) {
    const e = b.prey, dmg = strength(g) * (b.power || 1);
    b.bites--; g.strike(e, dmg, { cls: 'summon', kb: 2, crit: 0, dir: Math.sign(cx(e) - cx(b)) || 1 });
    if (!e.boss) e.stun = Math.max(e.stun, 14);
    b.vx *= -1.2; b.vy = -3; if (!g.finale) g.mote.reward(HELPED);
    if (b.bites > 0) b.prey = g.enemies.find((q) => q !== e && !q.dead && dist(q, b) < 200) || (e.dead ? null : e); else b.prey = null;
  }
  if (b.fetch > 0) for (const q of g.drops) {
    const ex = cx(p) - cx(q), ey = cy(p) - cy(q), r = Math.hypot(ex, ey);
    if (r > 14 && r < 340) { q.vx = (ex / r) * 3.6; q.vy = (ey / r) * 3.6 - 0.3; }
  }
  if (b.bait === 1 && b.useful) { b.useful = false; if (!g.finale && p.wax >= b.wax - 1) g.mote.reward(HELPED); }
  if (b.hide > 0 && !p.dead && p.wax < p.waxMax * 0.5) p.wax = Math.min(p.waxMax, p.wax + 0.05);
}

/** Every tick. Mote follows, acts every eight seconds, and has opinions. */
export function stepMote(g) {
  if (!g.mote) return;
  const b = body(g);
  moveMote(g, b);
  if (g.finale || g.player.dead) return;
  watch(g, b);
  if (--b.wait > 0) return;
  b.wait = MOTE_EVERY;
  const ctx = context(g), act = g.mote.choose(ctx, rnd);
  if (perform(g, act, ctx)) g.mote.reward(HELPED);
  say(g, act, 150);
}
/** Things worth a remark, one at a time. The game itself announces night, dawn, bosses and misreads. */
function watch(g, b) {
  const p = g.player, was = b.was || (b.was = { at: -9999, named: {} });
  if (g.tick - was.at < 1500 || g.tick % 60) return;
  if (p.wax < p.waxMax * 0.3) { was.at = g.tick; say(g, 'hurt'); return; }
  const e = g.nearestEnemy(cx(p), cy(p), 190), key = (e && !was.named[e.key] && e.key) || (p.held && !was.named[p.held.id] && p.held.id);
  if (key && TODDLER_WORDS[key]) { was.named[key] = 1; was.at = g.tick; say(g, 'name:' + key); return; }
  if (!e && rnd() < 0.12) { was.at = g.tick; say(g, 'idle', 240); }
}
export const praise = (g) => verdict(g, 'praise');
export const scold = (g) => verdict(g, 'scold');
/** True when it counted. One verdict for each thing Mote does. */
function verdict(g, word) {
  if (!g.mote || g.finale) return false;
  const age = g.mote.age;
  if (!g.mote[word]()) return false;
  const b = body(g), good = word === 'praise';
  g.sfx(good ? 'pick' : 'low');
  g.fx.burst(cx(b), cy(b), 8, good ? ['#ffdf74', '#fff3c4'] : ['#575a94', '#8c8fc0'], { glow: good, speed: 1.4 });
  if (g.mote.age > age) { g.sfx('goal'); g.say(['', 'Mote has started using sentences.', 'Mote has started having opinions.', 'Mote can see what the Dark is about to guess.'][g.mote.age]); say(g, 'grow', 260); } else say(g, word, 150);
  return true;
}

// ================================================================ Dreg's bets
export const BET_OF = 10;
export const betMax = (g) => 50 + 50 * g.shards();
/** The fairest bet for how well the Dark reads you today: it loses if it calls `need` or more of the next `of`. */
export function offerBet(g) {
  const acc = g.read.accuracy;
  let best = null;
  for (let need = 1; need <= BET_OF; need++) { const o = wagerOdds(acc, need, BET_OF); if (!best || Math.abs(o.p - 0.5) < Math.abs(best.p - 0.5)) best = { need, of: BET_OF, ...o }; }
  best.max = Math.min(betMax(g), g.player.count('glint'));
  best.ready = !g.bet && g.betDay !== g.day;
  best.why = g.bet ? 'One bet at a time. I only have one jar to keep the money in.' : g.betDay === g.day ? 'One a night. I am a philosopher, not a casino.' : '';
  best.text = `The Dark calls fewer than ${best.need} of your next ${best.of} answers. You put down glints, and I put down ${best.pays.toFixed(2)} for each one of yours.`;
  return best;
}
/** Takes the stake now. Returns the bet, or null when Dreg will not take it. */
export function placeBet(g, stake) {
  const o = offerBet(g), n = Math.floor(+stake || 0);
  if (!o.ready || n < 1 || n > o.max || !g.player.take('glint', n)) return null;
  g.betDay = g.day;
  g.bet = { stake: n, need: o.need, of: o.of, pays: o.pays, p: o.p, n: 0, reads: 0 };
  g.sfx('coin');
  return g.bet;
}
/** Every judged wind-up comes through here. Settles as soon as the result cannot change. */
export function onRead(g, right) {
  const b = g.bet;
  if (!b) return null;
  b.n++; if (right) b.reads++;
  const lost = b.reads >= b.need, won = !lost && b.reads + (b.of - b.n) < b.need;
  if (!lost && !won) return null;
  g.bet = null;
  if (won) {
    const back = b.stake + Math.max(1, Math.round(b.stake * b.pays));
    g.gain('glint', back); g.sfx('coin'); g.stats.betsWon = (g.stats.betsWon || 0) + 1;
    g.say(`Dreg pays out ${back} glints. "You surprised it. I would like to say I am surprised too."`);
  } else { g.sfx('low'); g.stats.betsLost = (g.stats.betsLost || 0) + 1; g.say(`The Dark called ${b.reads} of ${b.n}. Dreg keeps your ${b.stake} glints and says nothing, loudly.`); }
  return won ? 'won' : 'lost';
}

// ================================================================ vaults
const COUNTS = new Set(['candle', 'hang_lantern', 'fen_lamp', 'rime_lamp'].map((k) => T[k]));
/** Lit things inside the porch, between the outer wall and the seal. */
export function porchLights(g, v) {
  let n = 0;
  for (let y = v.y - v.h + 2; y <= v.y; y++) for (let x = v.x; x < v.x + 10; x++) {
    const id = g.world.tile(x, y);
    if (COUNTS.has(id) || (id === T.arc_lamp && g.wires && g.wires.level(x, y) > 0.3)) n++;
  }
  return n;
}
/** The inscription the player is close enough to read, or null. */
export function vaultNear(g) {
  const px = cx(g.player) / TS, py = cy(g.player) / TS;
  for (const v of g.world.vaults) {
    if (Math.abs(px - (v.ix + 1.5)) > 13 || Math.abs(py - (v.iy + 1)) > 7) continue;
    const lights = porchLights(g, v), plain = INSCRIPTIONS[v.text % INSCRIPTIONS.length];
    return { v, lights, solved: v.solved, text: v.solved ? plain : decode(plain, lights, v.key) };
  }
  return null;
}
const HOLD = 60; // ticks the right number of lights must stay lit, so passing through it by accident does not count
export function stepVaults(g) {
  const near = vaultNear(g);
  if (!near || near.v.solved || !solved(near.lights, near.v.key)) { g.vaultHold = 0; return false; }
  g.vaultHold = (g.vaultHold || 0) + 1;
  if (g.vaultHold < HOLD) return false;
  const { v } = near; g.vaultHold = 0; v.solved = true;
  for (const [x, y] of v.seals) if (g.world.tile(x, y) === T.seal) { g.world.set(x, y, 0); g.fx.burst(x * TS + 8, y * TS + 8, 12, ['#575a94', '#8c8fc0', '#eee0c0'], { speed: 2.4 }); }
  g.stats.vaults = (g.stats.vaults || 0) + 1;
  g.shake(5); g.sfx('shard'); g.say('The writing settles, and so does the wall. The vault is open.');
  return true;
}

// ================================================================ the Ledger
/** At most one a call, so each gets its moment. Pays the reward. */
export function checkGoals(g) {
  const q = GOALS.find((x) => !g.goals[x.id] && x.done(g));
  if (!q) return null;
  g.goals[q.id] = true;
  for (const [id, n] of q.reward) g.gain(id, n);
  return q;
}

// ================================================================ the Day Without You
export const FINALE = 3600;
const SUNRISE = 300, ACT_EVERY = 84, WAVE_EVERY = 270, DEAF = 50;
const still = (io) => ({ x: 0, down: false, jump: false, jumpHit: false, guard: false, guardHit: false, use: false, useHit: false, alt: false, altHit: false, aim: io.aim, tap: null, flare: false, offer: false, hook: false, heal: false, praise: false, scold: false, slot: -1, wheel: 0, touch: io.touch });
const touched = (io) => Math.abs(io.x) > 0.3 || io.down || io.jump || io.jumpHit || io.guard || io.guardHit || io.use || io.useHit || io.alt || io.altHit || !!io.tap || !!io.flare || io.offer || io.hook || io.heal || io.slot >= 0;
const lampSpot = (g) => ({ x: g.world.lampAt.x * TS + 40, y: g.world.lampAt.y * TS + 7 * TS });
const allHome = (g) => [0, 1, 2, 3].every((i) => g.flags['socket' + i]);

/** All four shards are home. You sit down, and find out what falls over. */
export function startFinale(g) {
  if (g.finale || g.flags.sunrise || g.boss || !allHome(g)) return false;
  if (!g.mote) meetDreg(g); // some people never look in the jar. Dreg walks over.
  const p = g.player, l = lampSpot(g), b = body(g);
  g.enemies = g.enemies.filter((e) => e.boss);
  p.dead = 0; p.wax = p.waxMax; p.vx = p.vy = 0; p.hook = null; p.swing = null; p.buffs = {}; p.recalc?.();
  const sx = Math.floor(l.x / TS) + 4, foot = groundAt(g.world, sx, Math.floor(l.y / TS) - 3, p.w, p.h, 10);
  if (foot !== null) { p.x = sx * TS + 8 - p.w / 2; p.y = foot - p.h; p.dir = -1; p.peak = p.y; }
  b.x = cx(p); b.y = p.y - 20; b.prey = null; b.bait = b.hide = b.fetch = 0;
  if (!isNight(g) || g.time > 0.85) g.time = 0.68;
  g.hushNight = false; g.hush = 0;
  g.finale = { t: 0, phase: 'watch', lamp: 100, up: false, upAt: 0, helped: 0, waves: 0, acts: { light: 0, bite: 0, fetch: 0, bait: 0, hide: 0 } };
  g.say('The Day Without You. Put your hands down and watch.');
  say(g, 'finale', 300);
  return true;
}

/** Call before the player moves. Returns the controls the player is allowed this tick. */
export function stepFinale(g, io) {
  const f = g.finale;
  if (!f) {
    if (g.flags.endingDue && g.ui) { const due = g.flags.endingDue; delete g.flags.endingDue; g.ui.ending?.(g, endingData(g, due)); }
    // covers a save made between the last shard and the ending
    if (g.tick % 30 === 0 && !g.flags.sunrise && !g.player.dead && allHome(g)) { const l = lampSpot(g); if (Math.hypot(cx(g.player) - l.x, cy(g.player) - l.y) < 12 * TS) startFinale(g); }
    return io;
  }
  f.t++;
  if (f.phase === 'sunrise') return sunrise(g, f, io);
  if (!f.up && f.t > DEAF && touched(io)) {
    f.up = true; f.upAt = f.t; g.player.inv = 0; g.sfx('light');
    g.say('You got up. Nobody asked you to.');
  }
  defend(g, f);
  if (f.t >= FINALE || (f.up && f.t > f.upAt + 240 && f.waves > 1 && !g.enemies.length)) dawnBreaks(g, f);
  if (f.up) return io;
  // sitting: nothing reaches you, and you reach nothing
  const p = g.player; p.inv = Math.max(p.inv, 20); p.hurtFlash = false; p.vx = 0; p.breath = 1;
  return still(io);
}

const CAST = ['snuffer', 'gloamwing', 'snuffer', 'echobat', 'gloamwing', 'snuffer'];
function defend(g, f) {
  const l = lampSpot(g), b = body(g), w = g.world;
  if (f.t >= 100 && (f.t - 100) % WAVE_EVERY === 0 && f.t < FINALE - 420 && g.enemies.length < 9) {
    f.waves++;
    for (let i = 0; i < 2 + (f.waves > 5 ? 1 : 0); i++) {
      const side = (i + f.waves) % 2 ? 1 : -1, key = CAST[(f.waves * 2 + i) % CAST.length], fly = key !== 'snuffer';
      for (let k = 0; k < 6; k++) {
        const x = clamp(l.x + side * (300 + rnd() * 90), 80, w.w * TS - 80), tx = Math.floor(x / TS), y = fly ? l.y - 110 - rnd() * 50 : groundAt(w, tx, Math.floor(l.y / TS) - 18, 16, 28, 34);
        if (y === null || hitsSolid(w, tx * TS - 4, y - 28, 24, 28)) continue;
        spawn(g, key, tx * TS + 8, y, { owner: 'finale' }); break;
      }
    }
  }
  let close = 0;
  for (const e of g.enemies) if (e.stun <= 0 && Math.hypot(cx(e) - l.x, cy(e) - (l.y - 30)) < 74) close++;
  f.lamp -= close * 0.05;
  if (f.lamp < 6) { // it was never only you, and it is not only Mote either
    const who = g.people.filter((n) => n.key !== 'dreg'), n = who.length ? who[f.helped % who.length] : null;
    f.helped++; f.lamp = 55; g.sfx('flare');
    g.say(n ? `${NAMES[n.key] || 'Somebody'} walks over and turns the lamp back up.` : 'Dreg walks over, lamp and all, and lends it a light.');
    for (const e of g.enemies) if (!e.boss) { e.stun = Math.max(e.stun, 90); g.strike(e, e.hpMax * 0.35, { cls: 'dot', quiet: true }); }
  }
  if (f.t % ACT_EVERY === 0) {
    const near = g.nearestEnemy(l.x, l.y - 30, 330), ctx = f.lamp < 25 ? 'hurt' : near ? 'fight' : f.lamp < 60 ? 'dark' : 'digging';
    const act = g.mote.plan(ctx, rnd);
    f.acts[act]++;
    if (act === 'light') {
      f.lamp = Math.min(100, f.lamp + 14); b.burn = 160; g.sfx('flare'); g.fx.burst(l.x, l.y - 40, 26, ['#fff3c4', '#ffb45a'], { glow: true, speed: 3.4 });
      g.hooks?.relight?.(g, Math.floor(l.x / TS), Math.floor(l.y / TS), 14);
      for (const e of g.enemies) if (e.d.dark && Math.hypot(cx(e) - l.x, cy(e) - l.y) < 210) { e.stun = Math.max(e.stun, 40); g.strike(e, e.hpMax * 0.22, { cls: 'dot', quiet: true }); }
    } else if (act === 'bite') { b.prey = near; b.bites = 3; b.power = 1.6; } else if (act === 'fetch') { b.fetch = 80; f.lamp = Math.min(100, f.lamp + 6); } else perform(g, act, ctx, 1.5);
    if (rnd() < 0.5) say(g, act, 110);
  }
}
const NAMES = { tinker: 'Brindle', chandler: 'Tansy', cartographer: 'Quill', bombardier: 'Grist', mothkeeper: 'Oriel', archivist: 'Folio' };

/** From here the ending is decided and written down, so nothing after it can lose the save. */
function dawnBreaks(g, f) {
  f.phase = 'sunrise'; f.t = 0; f.kind = f.up ? 'stood' : 'held';
  g.flags.sunrise = true; g.flags['ending_' + f.kind] = true; g.flags.endingDue = { kind: f.kind, upAt: f.upAt, helped: f.helped, acts: f.acts };
  g.player.dead = 0; g.player.wax = g.player.waxMax;
  for (const e of g.enemies) { e.dead = true; g.fx.burst(cx(e), cy(e), 14, ['#ffdf74', '#3a2a5c'], { glow: true, speed: 2.4 }); }
  g.enemies = g.enemies.filter((e) => !e.dead);
  if (g.moteBody) { g.moteBody.prey = null; g.moteBody.power = 1; g.moteBody.bait = 0; }
  g.sfx('shard');
  if (f.kind === 'held') say(g, 'held', 300); else g.moteSay('I had it. I had most of it. Thank you for coming anyway.', 300);
}
function sunrise(g, f, io) {
  g.player.inv = Math.max(g.player.inv, 20);
  // walk the sky round to morning. The game's own clock does the turn of the day.
  if (g.time > 0.5) { if (g.time < 0.9995) g.time = Math.min(0.9995, g.time + (1 - 0.66) / 200); } else if (g.time < 0.07) g.time += 0.0006;
  if (f.t < SUNRISE) return f.up ? io : still(io);
  g.finale = null; delete g.flags.endingDue;
  g.ui?.ending?.(g, endingData(g, f));
  return io;
}
export function endingData(g, f) {
  const held = f.kind === 'held', a = f.acts, top = Object.keys(a).sort((x, y) => a[y] - a[x])[0];
  const did = { light: 'kept lighting things', bite: 'went for the ankles', fetch: 'tidied up in the middle of it', bait: 'let them chase it', hide: 'hid, and then came out again' }[top];
  const lines = held
    ? ['You sat down for a whole night. The sun came up.', f.helped ? `The lamp nearly went out ${f.helped === 1 ? 'once' : f.helped + ' times'}. Somebody else saw to it.` : 'The lamp never came close to going out.', `Mote mostly ${did}. It learned that from somebody.`, 'So, are you really that important? No. It turned out well because of you, and it went on without you. Both of those are good news.']
    : ['You got up. The sun came up as well.', `You lasted ${Math.max(1, Math.round(f.upAt / 60))} seconds in the chair.`, `Mote mostly ${did}, and would have liked to finish.`, 'Are you really that important? You did not wait to find out. The chair is still there.'];
  return { kind: f.kind, title: held ? 'It held without you' : 'You got up', lines, acts: a, helped: f.helped, day: g.day, minutes: g.minutes, misreads: g.stats.misreads || 0, lessons: g.mote ? g.mote.lessons : 0 };
}

// ================================================================ saving
export function storyJSON(g) {
  return { mote: g.mote ? g.mote.toJSON() : null, bet: g.bet ? { ...g.bet } : null, betDay: g.betDay ?? null, hushDay: g.hushDay ?? null, hushNight: !!g.hushNight };
}
/** A night in the chair is not saved halfway. stepFinale starts it again when the player is by the lamp. */
export function loadStory(g, json) {
  const j = json || {}, b = j.bet;
  g.mote = j.mote ? Mote.from(j.mote) : g.flags.metDreg ? new Mote() : null;
  g.moteBody = null; g.finale = null; g.vaultHold = 0;
  g.bet = b && b.stake > 0 && b.need > 0 && b.of >= b.need && b.pays >= 0 ? { n: 0, reads: 0, ...b } : null;
  g.betDay = j.betDay ?? null; g.hushDay = j.hushDay ?? null; g.hushNight = !!j.hushNight;
  if (g.mote) body(g);
}
