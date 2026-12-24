// The four keepers of the sun, and the pieces some of them carry around.
import { TS } from '../world/world.js';
import { T } from '../data/tiles.js';
import { R } from '../data/palette.js';
import { RESPONSES } from '../systems/read.js';
import { Ball } from './ball.js';
import { hitsSolid, cx, cy } from './physics.js';
import { shoot } from './shots.js';
import { windup, spawn, fire, flyTo, dashAt, dist } from './ai.js';
import { clamp, TAU } from '../core/rng.js';

const rnd = Math.random;
const rage = (e) => e.hp < e.hpMax * 0.5;
const CARD_AWAY = 1200; // ticks a broken card keeps its answer out of the Index's guesses
export const CARD_NAMES = { toward: 'TOWARD', away: 'AWAY', up: 'UP', stay: 'STAY', guard: 'GUARD' };

function leave(g, e, why) {
  if (e.leaving) return;
  e.leaving = 1; e.harmless = true; e.wind = null;
  g.say(why);
}
function leavingNow(g, e, p) {
  if (p.dead && !e.leaving) leave(g, e, e.d.name + ' loses interest.');
  if (!e.leaving && dist(e, p) > 1500) leave(g, e, e.d.name + ' has gone home.');
  if (!e.leaving) return false;
  e.vy -= 0.2; e.y += e.vy; e.alpha = Math.max(0, 1 - e.leaving / 70); e.d.fly || (e.ball = null);
  if (++e.leaving > 70) { e.dead = true; g.bossLeft(e); }
  return true;
}

export const BOSS_AI = {
  // ---------------------------------------------------------- Old Thornback
  thornback(g, e, p) {
    if (leavingNow(g, e, p)) return;
    if (e.ball) return kicked(g, e);
    if (e.state === 'act' && e.plan === 'roll') {
      e.frame = 4 + (Math.floor(e.t / 3) % 2); e.rot = (e.rot || 0) + e.vx * 0.05; e.curled = true;
      e.vx += (e.rollV - e.vx) * 0.12;
      if (e.hitWall) { e.rollV *= -1; e.vx = e.rollV * 0.6; e.vy = -4; g.shake(6); g.sfx('boom'); e.bumps = (e.bumps || 0) + 1; }
      if (e.t % 4 === 0) g.fx.add(cx(e), e.y + e.h, -e.vx * 0.3, -1, 22, '#8a5a3e', { size: 2 });
      if (e.st > 150 || e.bumps > 2) { e.state = 'idle'; e.rot = 0; e.curled = false; e.bumps = 0; e.cd = rage(e) ? 34 : 60; }
      return;
    }
    if (e.state === 'act' && e.plan === 'leap') {
      e.frame = 6;
      if (e.onGround && e.st > 8) {
        g.shake(10); g.sfx('boom');
        for (const d of [-1, 1]) shoot(g, 'shock', cx(e) + d * 26, e.y + e.h - 7, 0, 0, { vx: d * 4.4, dmg: 16, from: e });
        if (rage(e)) for (const d of [-1, 1]) shoot(g, 'shock', cx(e) + d * 26, e.y + e.h - 7, 0, 0, { vx: d * 2.6, dmg: 16, from: e });
        e.state = 'idle'; e.cd = 60;
      }
      return;
    }
    e.curled = false; e.rot = 0;
    if (e.state === 'act') { e.frame = 6; e.vx *= 0.8; if (e.st > 24) { e.state = 'idle'; e.cd = rage(e) ? 30 : 55; } return; }
    // walk, then choose
    const d = Math.sign(cx(p) - cx(e)) || 1; e.dir = d;
    e.vx = clamp(e.vx + d * 0.08, -1.3, 1.3); if (e.hitWall && e.onGround) e.vy = -7.5;
    e.frame = Math.floor(e.t * 0.12) % 4;
    if (rage(e) && !e.called) { e.called = true; g.sfx('roar'); for (const s of [-1, 1]) spawn(g, 'thistlehog', cx(e) + s * 60, e.y + 20, { vy: -4 }); }
    if (e.cd > 0 || !e.onGround) return;
    e.n = (e.n || 0) + 1; e.plan = ['roll', 'quills', 'leap'][e.n % 3];
    const quick = rage(e) ? 0.8 : 1;
    if (e.plan === 'roll') windup(g, e, 42 * quick, (at) => { e.rollV = (Math.sign(at.x - cx(e)) || 1) * (rage(e) ? 7 : 6); if (at.y < p.y - 10) e.vy = -7; g.sfx('roar'); }, { land: 60 });
    else if (e.plan === 'quills') windup(g, e, 36 * quick, (at) => { const n = rage(e) ? 11 : 7; for (let i = 0; i < n; i++) fire(g, e, 'quill', at, 6.2, { off: (i - (n - 1) / 2) * 0.13 - 0.05, dmg: 15 }); g.sfx('shoot'); }, { land: 46 });
    else windup(g, e, 32 * quick, (at) => { e.vy = -9.5; e.vx = clamp((at.x - cx(e)) / 58, -5, 5); e.onGround = false; }, { land: 70 });
  },

  // ---------------------------------------------------------- the Snuffmother
  snuffmother(g, e, p) {
    if (!e.leaving && g.time > 0.93) leave(g, e, 'Dawn is coming. She folds herself away.');
    if (leavingNow(g, e, p)) return;
    e.frame = Math.floor(e.t * 0.1) % 4; e.dir = Math.sign(cx(p) - cx(e)) || 1;
    const lit = g.light.at(cx(e) / TS, cy(e) / TS) || 0;
    e.lit += (lit - (e.lit || 0)) * 0.1; if (Number.isNaN(e.lit)) e.lit = lit;
    e.shaded = e.lit < 0.42; e.glow = e.shaded ? '#3a2a5c' : '#ffdf74'; e.glowR = 60;
    if (e.state === 'act') {
      if (e.plan === 'inhale') { // she wants the candles more than she wants you
        e.vx *= 0.9; e.vy *= 0.9;
        if (e.t % 2 === 0) { const a = rnd() * TAU, r = 90; g.fx.add(cx(e) + Math.cos(a) * r, cy(e) + Math.sin(a) * r, -Math.cos(a) * 3, -Math.sin(a) * 3, 28, '#ffb45a', { g: 0, glow: true }); }
        if (e.st === 46) { let n = 0; for (const c of candles(g, e, 9)) { g.snuff(c.x, c.y, true); n++; } e.hp = Math.min(e.hpMax, e.hp + n * 12); g.sfx('snuff'); }
        if (e.st > 60) { e.state = 'idle'; e.cd = 70; }
      } else { e.vx *= 0.985; e.vy *= 0.985; if (e.st > 46) { e.state = 'idle'; e.cd = rage(e) ? 34 : 60; } }
      return;
    }
    const c = e.t % 40 === 0 ? candles(g, e, 26)[0] : e.want; if (e.t % 40 === 0) e.want = c;
    if (c && (e.n || 0) % 3 === 0) { flyTo(e, c.x * TS + 8, c.y * TS - 40, 2.2, 0.09); if (e.cd <= 0 && Math.hypot(c.x * TS - cx(e), c.y * TS - cy(e)) < 80) { e.n = (e.n || 0) + 1; e.plan = 'inhale'; windup(g, e, 30, () => {}, { silent: true }); } if (e.cd <= 0 && e.t % 300 === 299) e.n = (e.n || 0) + 1; return; }
    flyTo(e, cx(p) + Math.sin(e.t * 0.015) * 110, p.y - 96 + Math.sin(e.t * 0.04) * 16, 2.7, 0.09);
    if (e.cd > 0) return;
    e.n = (e.n || 0) + 1;
    const brood = g.enemies.filter((q) => q.key === 'snuffling').length, pick = e.n % 4;
    if (pick === 1 && brood < 4) { e.cd = 60; g.sfx('roar'); for (let i = 0; i < (rage(e) ? 4 : 3); i++) spawn(g, 'snuffling', cx(e) + (i - 1) * 24, cy(e), { owner: e }); }
    else if (pick === 2 || pick === 1) { e.plan = 'bolts'; windup(g, e, 32, (at) => { const n = rage(e) ? 7 : 5; for (let i = 0; i < n; i++) fire(g, e, 'dark_bolt', at, 3.8, { off: (i - (n - 1) / 2) * 0.24, dmg: 24 }); g.sfx('cast'); }, { land: 60 }); }
    else { e.plan = 'swoop'; windup(g, e, 38, (at) => { dashAt(e, at, rage(e) ? 8.4 : 7); g.sfx('dash'); }, { land: 40 }); }
  },

  // ---------------------------------------------------------- the Index
  index(g, e, p) {
    if (leavingNow(g, e, p)) { for (const c of e.cards || []) c.dead = true; return; }
    if (!e.cards) { e.cards = RESPONSES.map((r, i) => spawn(g, 'indexcard', cx(e), cy(e), { owner: e, card: r, slot: i })); e.gone = {}; e.log = []; }
    for (const k in e.gone) if (--e.gone[k] <= 0) { delete e.gone[k]; e.cards.push(spawn(g, 'indexcard', cx(e), cy(e), { owner: e, card: k, slot: RESPONSES.indexOf(k) })); }
    e.dir = Math.sign(cx(p) - cx(e)) || 1; e.frame = Math.floor(e.t * 0.07) % 3;
    for (const b of e.bars || []) if (++b.t === 46) { g.sfx('zap'); g.shake(3); if (!p.dead && (b.v ? Math.abs(cx(p) - b.x) < 20 : Math.abs(cy(p) - b.y) < 20)) g.hitPlayer({ dmg: 30, dir: 0, src: e, dot: ['inked', 180] }); }
    e.bars = (e.bars || []).filter((b) => b.t < 60);
    if (e.state === 'act') { if (e.plan === 'snap') { e.frame = 3; e.vx *= 0.99; e.vy *= 0.99; } else { e.vx *= 0.92; e.vy *= 0.92; } if (e.st > 40) { e.state = 'idle'; e.cd = rage(e) ? 30 : 52; } return; }
    flyTo(e, cx(p) + Math.sin(e.t * 0.013) * 150, cy(p) - 86 + Math.sin(e.t * 0.03) * 24, 3, 0.1);
    if (e.cd > 0) return;
    e.n = (e.n || 0) + 1; e.plan = ['pages', 'bars', 'snap', 'pages'][e.n % 4];
    if (e.plan === 'pages') windup(g, e, 32, (at) => { const rows = rage(e) ? 3 : 2; for (let r = 0; r < rows; r++) for (const o of [-0.3, -0.1, 0.1, 0.3]) fire(g, e, 'page_dart', at, 3.6 + r * 1.1, { off: o + r * 0.05, dmg: 26 }); g.sfx('shoot'); }, { land: 60 });
    else if (e.plan === 'bars') windup(g, e, 26, (at) => {
      e.bars.push({ v: true, x: at.x, t: 0 });
      if (rage(e)) e.bars.push({ v: false, y: at.y, t: -14 });
      e.bars.push({ v: true, x: at.x + (rnd() < 0.5 ? -1 : 1) * 74, t: -8 });
      g.sfx('low');
    }, { land: 62 });
    else windup(g, e, 38, (at) => { dashAt(e, at, 8.6); g.sfx('dash'); }, { land: 36 });
  },
  indexcard(g, e) {
    const o = e.owner;
    if (!o || o.dead) { e.dead = true; return; }
    const a = o.t * 0.022 + (e.slot / 5) * TAU, x = cx(o) + Math.cos(a) * 74, y = cy(o) + Math.sin(a) * 50;
    e.x += (x - e.w / 2 - e.x) * 0.2; e.y += (y - e.h / 2 - e.y) * 0.2; e.vx = e.vy = 0; e.frame = Math.floor(e.t * 0.05) % 2;
  },

  // ---------------------------------------------------------- Kilnheart
  kilnheart(g, e, p) {
    if (leavingNow(g, e, p)) { for (const f of e.fists || []) f.dead = true; return; }
    if (!e.fists) {
      e.home = { x: cx(e), y: cy(e) };
      // one fist knows you from your whole life, the other only from this fight
      e.fists = [spawn(g, 'kilnfist', cx(e) - 90, cy(e) + 30, { owner: e, side: -1, mind: g.read }), spawn(g, 'kilnfist', cx(e) + 90, cy(e) + 30, { owner: e, side: 1, mind: g.read.fork(0.3), fresh: true })];
    }
    const alive = e.fists.filter((f) => !f.dead).length; e.armoured = alive > 0;
    e.dir = 1; e.glow = '#ff8a3a'; e.glowR = 90;
    if (e.armoured) {
      e.frame = Math.floor(e.t * 0.06) % 2;
      flyTo(e, e.home.x + clamp(cx(p) - e.home.x, -180, 180) * 0.6, cy(p) - 128, 1.6, 0.05);
      if (e.state === 'act') { if (e.st > 30) { e.state = 'idle'; e.cd = 110; } return; }
      if (e.cd <= 0) windup(g, e, 40, () => { ring(g, e, 9, 2.6, 34, rnd() * TAU); g.sfx('cast'); }, { silent: true });
      return;
    }
    if (!e.bare) { e.bare = true; g.shake(16); g.sfx('boom'); g.fx.burst(cx(e), cy(e), 70, ['#ee5f1c', '#ffdf74', '#3b2a35'], { speed: 6, glow: true, size: 3, life: 60 }); g.say('The furnace falls off it. What is left is only light, and angry.'); e.cd = 60; }
    e.frame = 2 + (Math.floor(e.t * 0.1) % 2); e.rot = Math.sin(e.t * 0.02) * 0.2;
    if (e.state === 'act') { if (e.plan === 'dash') { e.vx *= 0.985; e.vy *= 0.985; if (e.t % 6 === 0) shoot(g, 'sunfire', cx(e), cy(e), rnd() * TAU, 1.2, { dmg: 34, from: e, life: 90 }); } else { e.vx *= 0.9; e.vy *= 0.9; } if (e.st > 44) { e.state = 'idle'; e.cd = rage(e) ? 20 : 40; } return; }
    flyTo(e, cx(p) + Math.sin(e.t * 0.02) * 160, cy(p) - 100, 3.2, 0.12);
    if (e.cd > 0) return;
    e.n = (e.n || 0) + 1; e.plan = ['ring', 'dash', 'dash', 'fan'][e.n % 4];
    if (e.plan === 'ring') windup(g, e, 34, () => { const s = rnd() * TAU; ring(g, e, 14, 3, 40, s); if (rage(e)) ring(g, e, 14, 2, 40, s + 0.22); g.sfx('cast'); }, { silent: true });
    else if (e.plan === 'dash') windup(g, e, rage(e) ? 24 : 32, (at) => { dashAt(e, at, 9.4); g.sfx('dash'); }, { land: 36 });
    else windup(g, e, 30, (at) => { for (let i = -3; i <= 3; i++) fire(g, e, 'sunfire', at, 5, { off: i * 0.16, dmg: 38 }); g.sfx('shoot'); }, { land: 50 });
  },
  kilnfist(g, e, p) {
    const o = e.owner;
    if (!o || o.dead) { e.dead = true; return; }
    e.dir = -e.side; e.frame = e.state === 'act' ? 1 : 0; e.glow = e.fresh ? '#b97ee0' : '#ff8a3a';
    if (e.state === 'act') {
      if (!e.slammed && (e.st > 26 || hitsSolid(g.world, e.x + 6, e.y + e.h - 6, e.w - 12, 8))) { e.slammed = true; e.vx = e.vy = 0; g.shake(8); g.sfx('boom'); for (const d of [-1, 1]) shoot(g, 'shock', cx(e) + d * 18, e.y + e.h - 8, 0, 0, { vx: d * 4, dmg: 34, from: e, c1: '#ee5f1c', c2: '#ffdf74' }); }
      if (e.st > 54) { e.state = 'idle'; e.slammed = false; e.cd = 60 + rnd() * 40; }
      return;
    }
    flyTo(e, cx(p) + e.side * 96, cy(p) - 92 + Math.sin(e.t * 0.05) * 8, 4, 0.2);
    if (e.cd <= 0 && dist(e, p) < 260) windup(g, e, 36, (at) => { dashAt(e, at, 9); e.slammed = false; }, { land: 34, mind: e.mind });
  },
};

function kicked(g, e) {
  const b = e.ball, knock = b.step(g.world);
  e.x = b.x - 6; e.y = b.y; e.frame = 4 + (Math.floor(b.turn) & 1); e.rot = b.turn; e.vx = e.vy = 0; e.harmless = true;
  if (knock > 5 && g.tick - (e.knockT || 0) > 12) { e.knockT = g.tick; g.shake(8); g.sfx('boom'); g.strike(e, 120, { cls: 'melee', kb: 0, dir: 0, crit: 0, flat: true }); g.fx.burst(cx(e), cy(e), 20, ['#8a5a3e', '#aebc5c', '#fff3c4'], { speed: 4 }); }
  if (++e.ballT > 330 || (b.resting && e.ballT > 70)) { e.ball = null; e.ballT = 0; e.harmless = false; e.rot = 0; e.curled = false; e.state = 'idle'; e.cd = 40; }
}
/** A clean Roll against the charge leaves him wound up and rolling where you send him. */
export function makeBall(g, e, dir) {
  e.ball = new Ball(e.x + 6, e.y, 44); e.ballT = 0; e.wind = null; e.stun = 0; e.state = 'idle'; e.bumps = 0;
  e.ball.kick(-0.5 * dir + (dir > 0 ? 0 : Math.PI), 7, 0);
  g.fx.text(cx(e), e.y - 10, 'KICK HIM', '#aebc5c', true);
}
function ring(g, e, n, speed, dmg, start) { for (let i = 0; i < n; i++) shoot(g, 'sunfire', cx(e), cy(e), start + (i / n) * TAU, speed, { dmg, from: e }); }
function candles(g, e, r) {
  const w = g.world, x0 = Math.floor(cx(e) / TS), y0 = Math.floor(cy(e) / TS), out = [];
  for (let y = y0 - r; y <= y0 + r; y++) for (let x = x0 - r; x <= x0 + r; x++) if (w.tile(x, y) === T.candle && Math.hypot(x - x0, y - y0) <= r) out.push({ x, y, d: Math.hypot(x - x0, y - y0) });
  return out.sort((a, b) => a.d - b.d);
}

/** How much of a blow gets through, and what the armour says about it. */
export function resist(g, e, cls) {
  if (e.key === 'snuffmother') return e.shaded ? [0.25, 'TOO DARK'] : [1];
  if (e.key === 'kilnheart' && e.armoured) return [0.08, 'ARMOURED'];
  if (e.key === 'thornback' && e.curled && !e.ball) return [0.4];
  if (e.key === 'index' && e.log && cls !== 'dot') {
    // it files your last ten hits; lean on one kind of weapon and it stops being surprised
    e.log.push(cls); if (e.log.length > 10) e.log.shift();
    if (e.log.length >= 8 && e.log.filter((c) => c === cls).length > 7) return [0.45, 'FILED: ' + cls.toUpperCase()];
  }
  return [1];
}
export function cardBroken(g, e) {
  const o = e.owner;
  if (!o || o.dead || !o.gone) return;
  o.gone[e.card] = CARD_AWAY; o.cards = o.cards.filter((c) => c !== e);
  g.fx.text(cx(e), e.y - 8, 'IT FORGOT "' + CARD_NAMES[e.card] + '"', '#eee0c0');
}

// ------------------------------------------------------------ drawing the parts sprites do not cover
export function drawBossOver(g, c, cx0, cy0, H, W) {
  for (const e of g.enemies) {
    if (e.key === 'index') for (const b of e.bars || []) {
      const armed = b.t >= 46, a = armed ? 1 - (b.t - 46) / 14 : 0.18 + 0.3 * Math.max(0, b.t / 46), s = armed ? 40 : 40 * Math.max(0.1, Math.min(1, (b.t + 14) / 46));
      c.globalAlpha = a; c.fillStyle = armed ? '#0b0a1e' : R.ink[3];
      if (b.v) c.fillRect((b.x - s / 2 - cx0) | 0, 0, s, H); else c.fillRect(0, (b.y - s / 2 - cy0) | 0, W, s);
      c.globalAlpha = 1;
    }
    if (e.card) { c.font = '8px Pixelify, monospace'; c.textAlign = 'center'; c.fillStyle = '#eee0c0'; c.fillText(CARD_NAMES[e.card], (e.x + e.w / 2 - cx0) | 0, (e.y - 5 - cy0) | 0); }
  }
}
