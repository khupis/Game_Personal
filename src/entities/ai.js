// Creature routines. Every attack goes through windup(), which is where the Dark guesses what you will do.
import { TS } from '../world/world.js';
import { T } from '../data/tiles.js';
import { CREATURES } from '../data/creatures.js';
import { classify } from '../systems/read.js';
import { move, hitsSolid, standing, liquidAt, lineClear, cx, cy } from './physics.js';
import { shoot } from './shots.js';
import { BOSS_AI } from './bosses.js';
import { clamp } from '../core/rng.js';
import { TUNE, tuned } from '../data/tune.js';

const G = 0.3, rnd = Math.random;
let uid = 1;

export function spawn(g, key, x, y, extra = {}) {
  const d = CREATURES[key], tough = g.mode.hp * tuned(key, 'hp');
  const e = { id: uid++, key, d, x: x - d.w / 2, y: y - d.h, w: d.w, h: d.h, vx: 0, vy: 0, dir: Math.sign(g.player.x - x) || 1, hp: Math.round(d.hp * tough), hpMax: Math.round(d.hp * tough), t: Math.floor(rnd() * 60), cd: 40 + rnd() * 50, state: 'idle', st: 0, frame: 0, flash: 0, tell: 0, stun: 0, open: 0, blind: 0, dots: {}, boss: !!d.boss, onGround: false, ...extra };
  g.enemies.push(e);
  return e;
}

// ------------------------------------------------------------ the Read
const snap = (p) => ({ x: p.x, y: p.y, vy: p.vy, onGround: p.onGround, guard: false });
function observe(g, e) {
  const p = g.player, behind = Math.floor((cx(p) + (cx(p) < cx(e) ? -28 : 28)) / TS), ty = Math.floor(cy(p) / TS);
  return { dx: cx(e) - cx(p), dist: Math.hypot(cx(e) - cx(p), cy(e) - cy(p)), hpFrac: p.wax / p.waxMax, airborne: !p.onGround, wall: g.world.solid(behind, ty), last: g.read.last };
}
/**
 * Begin an attack. After `ticks`, strike(aim) is called with the point the Dark expects the player to be.
 * `land` is how long after the strike the blow can still connect.
 */
export function windup(g, e, ticks, strike, { land = 22, mind = g.read, silent = false } = {}) {
  ticks = Math.round(ticks * TUNE.wind);
  const p = g.player, obs = observe(g, e), pred = mind.predict(obs);
  if (e.gone) for (const k in e.gone) { const i = ['toward', 'away', 'up', 'stay', 'guard'].indexOf(k); pred.p[i] = 0; }
  if (e.gone) { const s = pred.p.reduce((a, b) => a + b, 0) || 1; pred.p = pred.p.map((v) => v / s); pred.conf = Math.max(...pred.p); pred.top = ['toward', 'away', 'up', 'stay', 'guard'][pred.p.indexOf(pred.conf)]; }
  const guess = mind.aimFor(pred, rnd);
  e.wind = { left: ticks + (guess === 'guard' ? 9 : 0), max: ticks, obs, pred, guess, before: snap(p), strike, land, mind, silent };
  e.state = 'wind'; e.st = 0;
  if (g.mote && !silent) { const line = g.mote.say('read:' + pred.top, rnd); if (line && pred.conf > 0.45) g.moteSay(line, 70); }
}
/** Where a guess puts the player, given where they were when the wind-up began. */
export function aimAt(g, e, guess) {
  const p = g.player, side = Math.sign(cx(e) - cx(p)) || 1;
  const at = { x: cx(p), y: cy(p) };
  if (guess === 'toward') at.x += side * 44;
  else if (guess === 'away') at.x -= side * 44;
  else if (guess === 'up') at.y -= 46;
  return at;
}
function stepWind(g, e) {
  const w = e.wind, p = g.player;
  e.tell = w.left; e.vx *= 0.8;
  if (e.d.fly) e.vy *= 0.8;
  if (Math.abs(cx(p) - cx(e)) > 6) e.dir = Math.sign(cx(p) - cx(e));
  if (--w.left > 0) return;
  // the guess was made from where the player stood at the start
  const side = Math.sign(w.obs.dx) || 1, at = { x: w.before.x + p.w / 2, y: w.before.y + p.h / 2 };
  if (w.guess === 'toward') at.x += side * 44; else if (w.guess === 'away') at.x -= side * 44; else if (w.guess === 'up') at.y -= 44;
  e.wind = null; e.tell = 0; e.state = 'act'; e.st = 0;
  w.strike(at);
  const after = snap(p); after.guard = g.tick - p.guard.openedAt < 26 || p.guard.held;
  const y = classify(w.before, after, cx(e) - 0);
  const nearEnough = w.obs.dist < 340 && !p.dead;
  if (nearEnough && !w.silent) {
    const right = w.pred.top === y;
    w.mind.learn(w.obs, y);
    if (w.mind !== g.read) g.read.learn(w.obs, y, 0.04);
    e.verdict = { at: g.tick + w.land, from: g.tick, y, pred: w.pred, x: at.x, ghostY: at.y };
    g.onRead(right);
  }
}
function settleVerdict(g, e) {
  const v = e.verdict;
  if (!v || g.tick < v.at) return;
  e.verdict = null;
  const h = g.player.lastHurt, hurt = !!h && h.src === e && h.tick >= v.from, j = e.judgeWith ? e.judgeWith(v, hurt) : g.read.judge(v.pred, v.y, hurt);
  if (j.misread) {
    e.stun = Math.max(e.stun, e.boss ? 40 : 48); e.wind = null; e.state = 'idle'; e.st = 0; e.cd = 60;
    e.slip = j.mult; e.slipT = g.tick + 130;
    g.misread(e, v);
  } else if (j.mult > 1) { e.slip = j.mult; e.slipT = g.tick + 90; }
}

// ------------------------------------------------------------ shared moves
const target = (g, e) => {
  if (e.lure) return { x: e.lure.x - 6, y: e.lure.y - 14, w: 12, h: 28, vx: 0, vy: 0 };
  const m = g.moteBody;
  if (m && m.bait > 0 && !e.boss) return { x: m.x, y: m.y, w: 12, h: 12, vx: 0, vy: 0 };
  return g.player;
};
const isMe = (g, t) => t === g.player;
function walkTo(g, e, tx, speed, accel = 0.12) {
  const d = Math.sign(tx - cx(e)) || 1;
  if (Math.abs(tx - cx(e)) > 6) e.dir = d;
  e.vx = clamp(e.vx + d * accel, -speed, speed);
  if (e.onGround && (e.hitWall || gap(g, e, d))) { e.vy = -6.2; e.onGround = false; }
}
/** A hole ahead that a hop would clear. */
function gap(g, e, d) {
  const x = Math.floor((cx(e) + d * (e.w / 2 + 8)) / TS), y = Math.floor((e.y + e.h + 4) / TS);
  return !g.world.floorAt(x, y) && !g.world.floorAt(x, y + 1) && !g.world.floorAt(x, y + 2) && g.world.floorAt(x + d * 3, y);
}
function flyTo(e, x, y, speed, accel) {
  const dx = x - cx(e), dy = y - cy(e), d = Math.hypot(dx, dy) || 1;
  e.vx += (dx / d) * accel; e.vy += (dy / d) * accel;
  const v = Math.hypot(e.vx, e.vy);
  if (v > speed) { e.vx *= speed / v; e.vy *= speed / v; }
}
function dashAt(e, at, speed) { const a = Math.atan2(at.y - cy(e), at.x - cx(e)); e.vx = Math.cos(a) * speed; e.vy = Math.sin(a) * speed; e.dir = Math.sign(e.vx) || 1; }
const anim = (e, n, rate) => { e.frame = Math.floor(e.t * rate) % n; };
const fire = (g, e, key, at, speed, o = {}) => {
  const from = { x: cx(e) + e.dir * e.w * 0.3, y: cy(e) - 2 };
  return shoot(g, key, from.x, from.y, Math.atan2(at.y - from.y, at.x - from.x) + (o.off || 0), speed, { dmg: e.d.dmg * 0.8, from: e, ...o });
};
/** Launch angle that drops a lobbed shot on a point. */
function lob(g, e, key, at, grav, o) {
  const x0 = cx(e), y0 = e.y + 4, dx = at.x - x0, dy = at.y - y0, t = clamp(Math.abs(dx) / 3.2, 24, 70);
  const vx = dx / t, vy = dy / t - (grav * t) / 2;
  shoot(g, key, x0, y0, Math.atan2(vy, vx), Math.hypot(vx, vy), { dmg: e.d.dmg * 0.8, from: e, ...o });
}
const dist = (e, p) => Math.hypot(cx(p) - cx(e), cy(p) - cy(e));
const sees = (g, e, p) => lineClear(g.world, cx(e), cy(e), cx(p), cy(p));
const ready = (e) => e.cd <= 0 && !e.lure;

// ------------------------------------------------------------ routines
export const AI = {
  roller(g, e, p) {
    if (e.state === 'act') {
      e.frame = 4 + (Math.floor(e.t / 3) % 2); e.rot = (e.rot || 0) + e.vx * 0.09; e.vx = e.rollV;
      if (e.hitWall) { e.rollV *= -0.8; e.vy = -3; }
      if (e.st > 55) { e.state = 'idle'; e.rot = 0; e.cd = 70 + rnd() * 40; }
      return;
    }
    e.rot = 0;
    if (dist(e, p) < 170 && Math.abs(cy(p) - cy(e)) < 60 && e.onGround && ready(e)) return windup(g, e, 28, (at) => { const d = Math.sign(at.x - cx(e)) || 1; e.rollV = d * 4.3; e.dir = d; if (at.y < cy(g.player) - 20) e.vy = -6.6; });
    if (dist(e, p) < 240) walkTo(g, e, cx(p), 1.1); else { e.vx *= 0.9; if (e.t % 160 < 60) e.vx = e.dir * 0.6; if (e.hitWall) e.dir *= -1; }
    anim(e, 4, Math.abs(e.vx) > 0.2 ? 0.14 : 0);
  },
  drifter(g, e, p) {
    anim(e, 4, 0.1);
    if (e.state === 'act') { e.vy += 0.35; if (e.st > 40 || e.onGround || e.hitWall) { e.state = 'idle'; e.cd = 90; e.vy = -2; } return; }
    flyTo(e, cx(p) + Math.sin(e.t * 0.02 + e.id) * 40, p.y - 70, 1.4, 0.05); e.vy += Math.sin(e.t * 0.08) * 0.04;
    if (ready(e) && Math.abs(cx(p) - cx(e)) < 60 && p.y > e.y && dist(e, p) < 150) windup(g, e, 26, (at) => { e.vx = (at.x - cx(e)) / 24; e.vy = 1.5; });
  },
  snuffer(g, e, p) {
    // candles first, then you
    if (e.state === 'act') { if (e.st > 16) { e.state = 'idle'; e.cd = 60; } anim(e, 6, 0.3); return; }
    if (e.t % 30 === 0 || !e.goal) e.goal = nearestCandle(g, e, 22);
    const c = e.goal;
    if (e.t % 90 === 0 && g.world.wires) { const x = Math.floor(cx(e) / TS), y = Math.floor((e.y + e.h - 4) / TS); for (const j of [0, -1, -2]) if (g.wires.plant(x, y + j, g.tick, rnd)) { g.say('Something has got into the filament.'); break; } }
    if (c && dist(e, p) > 60) {
      const near = Math.abs(c.x * TS + 8 - cx(e)) < 22 && Math.abs(c.y * TS + 8 - cy(e)) < 44;
      if (near) { e.vx *= 0.6; if (++e.sip > 36) { e.sip = 0; e.goal = null; g.snuff(c.x, c.y); } } else { e.sip = 0; walkTo(g, e, c.x * TS + 8, 1.3); }
      anim(e, 6, 0.12); return;
    }
    if (dist(e, p) < 58 && ready(e)) return windup(g, e, 28, (at) => { e.vx = (Math.sign(at.x - cx(e)) || 1) * (Math.abs(at.x - cx(e)) > 20 ? 5.6 : 2); if (at.y < cy(p) - 20) e.vy = -5.5; });
    walkTo(g, e, cx(p), 1.35); anim(e, 6, 0.12);
  },
  swooper(g, e, p) {
    anim(e, 4, 0.16);
    if (e.state === 'act') { if (e.st > 34) { e.state = 'idle'; e.cd = 50 + rnd() * 40; } e.vx *= 0.99; e.vy *= 0.985; return; }
    const side = e.id % 2 ? 1 : -1;
    flyTo(e, cx(p) + side * 80 + Math.sin(e.t * 0.03) * 30, p.y - 56 + Math.sin(e.t * 0.05) * 18, 2.6, 0.11); e.dir = Math.sign(cx(p) - cx(e)) || 1;
    if (ready(e) && dist(e, p) < 170 && sees(g, e, p)) windup(g, e, e.key === 'snuffling' ? 18 : 24, (at) => dashAt(e, at, e.key === 'flarewing' ? 6.4 : 5.4));
  },
  crab(g, e, p) {
    if (e.flip > 0) { e.flip--; e.frame = 4; e.flipY = true; e.vx *= 0.85; e.soft = true; if (!e.flip) { e.flipY = false; e.soft = false; e.vy = -3; } return; }
    if (e.state === 'act') { e.vx = e.rollV; anim(e, 4, 0.4); if (e.hitWall) { e.flip = 110; e.state = 'idle'; e.cd = 60; e.vy = -4; g.sfx('block'); } else if (e.st > 34) { e.state = 'idle'; e.cd = 80; } return; }
    if (dist(e, p) < 130 && ready(e) && e.onGround) return windup(g, e, 32, (at) => { e.rollV = (Math.sign(at.x - cx(e)) || 1) * 3.8; e.dir = Math.sign(e.rollV); });
    if (dist(e, p) < 300) walkTo(g, e, cx(p), 0.8); else e.vx *= 0.9;
    anim(e, 4, Math.abs(e.vx) > 0.1 ? 0.14 : 0);
  },
  skimmer(g, e, p) {
    anim(e, 3, 0.2);
    if (e.state === 'act') { e.vx = e.rollV; e.vy *= 0.8; if (e.st > 52 || e.hitWall) { e.state = 'idle'; e.cd = 70; } return; }
    const side = Math.sign(cx(e) - cx(p)) || 1;
    flyTo(e, cx(p) + side * 130, cy(p) - 12, 2.4, 0.1); e.dir = -side;
    if (ready(e) && Math.abs(cy(p) - cy(e)) < 26 && dist(e, p) < 220) windup(g, e, 26, (at) => { e.rollV = (Math.sign(at.x - cx(e)) || 1) * 6.4; e.vy = clamp((at.y - cy(e)) / 14, -3, 3); });
  },
  lobber(g, e, p) {
    const d = Math.abs(cx(p) - cx(e));
    if (e.state === 'act') { e.frame = 4; e.vx *= 0.8; if (e.st > 18) { e.state = 'idle'; e.cd = 80 + rnd() * 40; } return; }
    if (ready(e) && dist(e, p) < 260 && sees(g, e, p)) return windup(g, e, 30, (at) => { lob(g, e, e.d.proj, at, 0.16); g.sfx('shoot'); }, { land: 60 });
    if (d < 90) walkTo(g, e, cx(e) - (cx(p) - cx(e)), 1.3); else if (d > 180) walkTo(g, e, cx(p), 1.2); else e.vx *= 0.85;
    e.dir = Math.sign(cx(p) - cx(e)) || 1; anim(e, 4, Math.abs(e.vx) > 0.2 ? 0.14 : 0);
  },
  charger(g, e, p) {
    if (e.state === 'act') {
      e.vx += (e.rollV - e.vx) * 0.14; anim(e, 4, 0.34); if (e.st % 5 === 0) g.fx.add(cx(e), e.y + e.h, -e.dir, -0.6, 20, '#cfeef4', { size: 2 });
      if (e.hitWall) { e.stun = 60; e.state = 'idle'; e.cd = 70; g.shake(5); g.sfx('boom'); } else if (e.st > 60) { e.state = 'idle'; e.cd = 90; }
      return;
    }
    if (dist(e, p) < 230 && Math.abs(cy(p) - cy(e)) < 50 && ready(e) && e.onGround) return windup(g, e, 46, (at) => { e.dir = Math.sign(at.x - cx(e)) || 1; e.rollV = e.dir * 5.8; if (at.y < cy(p) - 20) e.vy = -6; }, { land: 40 });
    if (dist(e, p) < 320) walkTo(g, e, cx(p), 1); else e.vx *= 0.9;
    anim(e, 4, Math.abs(e.vx) > 0.2 ? 0.12 : 0);
  },
  leaper(g, e, p) {
    if (e.state === 'act') { e.frame = 4; if (e.onGround && e.st > 6) { e.state = 'idle'; e.cd = 55 + rnd() * 30; } return; }
    if (dist(e, p) < 130 && ready(e) && e.onGround) return windup(g, e, 20, (at) => { const t = 26; e.vx = clamp((at.x - cx(e)) / t, -6, 6); e.vy = clamp((at.y - cy(e)) / t - G * t / 2, -8.5, -3.6); e.dir = Math.sign(e.vx) || e.dir; }, { land: 28 });
    if (dist(e, p) < 360) walkTo(g, e, cx(p), 2.5, 0.16); else e.vx *= 0.9;
    anim(e, 4, 0.24);
  },
  hoverShooter(g, e, p) {
    anim(e, e.key === 'ashling' ? 4 : 3, 0.14);
    if (e.state === 'act') { e.vx *= 0.9; e.vy *= 0.9; if (e.st > 14) { e.state = 'idle'; e.cd = 80 + rnd() * 50; } return; }
    const a = e.t * 0.012 + e.id; flyTo(e, cx(p) + Math.cos(a) * 125, cy(p) - 50 + Math.sin(a * 1.7) * 36, 1.9, 0.08); e.dir = Math.sign(cx(p) - cx(e)) || 1;
    if (ready(e) && dist(e, p) < 230 && sees(g, e, p)) windup(g, e, 26, (at) => { const n = e.key === 'nimbling' ? 3 : 1; for (let i = 0; i < n; i++) fire(g, e, e.d.proj, at, 4, { off: (i - (n - 1) / 2) * 0.17 }); g.sfx('shoot'); }, { land: 44 });
  },
  burrower(g, e, p) {
    anim(e, 4, 0.2);
    const inGround = hitsSolid(g.world, e.x + 4, e.y + 3, e.w - 8, e.h - 6);
    if (!inGround) e.vy += 0.16; else if (e.t % 5 === 0) g.fx.add(cx(e), cy(e), (rnd() - 0.5) * 2, -1, 16, '#6b4340', { size: 2 });
    if (e.state === 'act') { if (e.st > 34) { e.state = 'idle'; e.cd = 70; } }
    else if (inGround) { flyTo(e, cx(p), cy(p) + 20, 2.1, 0.12); if (ready(e) && dist(e, p) < 110) windup(g, e, 22, (at) => dashAt(e, at, 6.2)); }
    e.rot = Math.atan2(e.vy, Math.abs(e.vx) + 0.3) * 0.7 * (e.vx < 0 ? -1 : 1); if (Math.abs(e.vx) > 0.3) e.dir = Math.sign(e.vx);
  },
  dropper(g, e, p) {
    if (e.state === 'idle' && !e.fell) {
      e.frame = 0; e.vx = 0; e.vy = 0; e.hang = true;
      if (Math.abs(cx(p) - cx(e)) < 46 && p.y > e.y && p.y - e.y < 240 && sees(g, e, p)) windup(g, e, 20, (at) => { e.hang = false; e.fell = true; e.vy = 3; e.vx = clamp((at.x - cx(e)) / 26, -2.4, 2.4); g.sfx('dig'); }, { land: 30 });
      return;
    }
    e.hang = e.state === 'wind' && !e.fell;
    if (!e.fell) return;
    if (!e.onGround) { e.frame = 1; return; }
    e.frame = 2; e.state = 'idle'; e.vx *= 0.8;
    if (ready(e)) { e.vy = -5; e.vx = Math.sign(cx(p) - cx(e)) * 2.2; e.cd = 50 + rnd() * 30; }
  },
  flutter(g, e, p) {
    anim(e, 4, 0.3);
    const lit = g.light.at(cx(e) / TS, cy(e) / TS) || 0;
    if (e.state === 'act') { if (e.st > 26) { e.state = 'idle'; e.cd = 40 + rnd() * 50; } return; }
    if (lit > 0.85 && dist(e, p) > 40) flyTo(e, cx(e) - (cx(p) - cx(e)), cy(e) - 30, 2.4, 0.16);
    else flyTo(e, cx(p) + Math.sin(e.t * 0.07 + e.id) * 70, cy(p) - 30 + Math.cos(e.t * 0.09) * 40, 2.6, 0.16);
    if (Math.abs(e.vx) > 0.2) e.dir = Math.sign(e.vx);
    if (ready(e) && dist(e, p) < 110) windup(g, e, 17, (at) => dashAt(e, at, 4.8));
  },
  stomper(g, e, p) {
    if (e.state === 'act') { e.frame = 5; e.vx *= 0.7; if (e.st > 26) { e.state = 'idle'; e.cd = 90; } return; }
    if (dist(e, p) < 150 && ready(e) && e.onGround && Math.abs(cy(p) - cy(e)) < 60) return windup(g, e, 42, (at) => {
      const hot = e.d.burns, col = hot ? { c1: '#ee5f1c', c2: '#ffdf74', dot: ['burning', 120] } : {};
      for (const d of [-1, 1]) shoot(g, 'shock', cx(e) + d * e.w * 0.5, e.y + e.h - 7, 0, 0, { vx: d * (Math.abs(at.x - cx(e)) > 60 ? 4.4 : 3), dmg: e.d.dmg * 0.8, from: e, ...col });
      g.shake(6); g.sfx('boom');
    }, { land: 40 });
    if (dist(e, p) < 340) walkTo(g, e, cx(p), 0.75); else e.vx *= 0.9;
    anim(e, 4, Math.abs(e.vx) > 0.1 ? 0.09 : 0);
  },
  swimmer(g, e, p) {
    anim(e, 4, 0.18);
    const wet = liquidAt(e, g.world).water > 0.3;
    if (!wet) { e.vy += G; if (e.onGround) { e.vy = -3; e.vx = (rnd() - 0.5) * 3; } return; }
    if (e.state === 'act') { if (e.st > 24) { e.state = 'idle'; e.cd = 60; } return; }
    e.vy *= 0.96; e.vx *= 0.97;
    if (p.wet && dist(e, p) < 260) { flyTo(e, cx(p), cy(p), 2.4, 0.13); if (ready(e) && dist(e, p) < 90) windup(g, e, 20, (at) => dashAt(e, at, 5.6)); }
    else { e.vx += e.dir * 0.04; if (e.hitWall) e.dir *= -1; }
    const a = Math.floor((e.y - 3) / TS); if (g.world.liquid(Math.floor(cx(e) / TS), a) < 60 && e.vy < 0) e.vy = 0.4;
    if (Math.abs(e.vx) > 0.2) e.dir = Math.sign(e.vx);
  },
  stalker(g, e, p) {
    const watched = isMe(g, p) && Math.sign(cx(e) - cx(p)) === p.dir && dist(e, p) < 260;
    if (e.state === 'act') { e.frame = 4; if (e.st > 20) { e.state = 'idle'; e.cd = 50; } return; }
    if (dist(e, p) < 64 && ready(e)) return windup(g, e, 25, (at) => { e.vx = (Math.sign(at.x - cx(e)) || 1) * 5.2; if (at.y < cy(p) - 20) e.vy = -6; });
    if (watched) { e.vx *= 0.6; e.frame = 0; } else if (dist(e, p) < 420) { walkTo(g, e, cx(p), 2.4, 0.2); anim(e, 4, 0.22); } else e.vx *= 0.9;
  },
  caster(g, e, p) {
    anim(e, 4, 0.09);
    if (e.state === 'act') { e.vx *= 0.9; e.vy *= 0.9; if (e.st > 24) { e.state = 'idle'; e.cd = 90; } return; }
    const side = Math.sign(cx(e) - cx(p)) || 1; flyTo(e, cx(p) + side * 120, cy(p) - 30, 1.5, 0.07); e.dir = -side;
    if (dist(e, p) < 60 && e.t % 50 === 0) blink(g, e, p);
    if (ready(e) && dist(e, p) < 260 && sees(g, e, p)) windup(g, e, 34, (at) => { for (const o of [-0.2, 0, 0.2]) fire(g, e, e.d.proj, at, 4.6, { off: o }); g.sfx('cast'); }, { land: 44 });
  },
  guard(g, e, p) {
    e.shield = e.state !== 'act' && !(e.lower > 0); if (e.lower > 0) e.lower--;
    if (e.state === 'act') { e.frame = 4; if (e.st > 18) { e.state = 'idle'; e.lower = 60; e.cd = 100; } return; }
    if (dist(e, p) < 96 && ready(e)) return windup(g, e, 34, (at) => { e.dir = Math.sign(at.x - cx(e)) || 1; e.vx = e.dir * 6; if (at.y < cy(p) - 20) e.vy = -6; });
    if (dist(e, p) < 330 && !e.lower) walkTo(g, e, cx(p), 1.15); else e.vx *= 0.8;
    anim(e, 4, Math.abs(e.vx) > 0.2 ? 0.12 : 0);
  },
  hopper(g, e, p) {
    if (!e.onGround) { e.frame = 1; return; }
    e.frame = e.st < 8 ? 2 : 0; if (e.state === 'act') { e.state = 'idle'; e.st = 0; }
    e.vx *= 0.7;
    if (dist(e, p) < 130 && ready(e)) { e.cd = 60; return windup(g, e, 15, (at) => { e.vx = clamp((at.x - cx(e)) / 28, -4, 4); e.vy = -6.4; }, { land: 30 }); }
    if (e.t % 44 === 0 && dist(e, p) < 360) { e.vy = -4.4; e.vx = Math.sign(cx(p) - cx(e)) * 2; e.dir = Math.sign(e.vx) || 1; }
  },
  ...BOSS_AI,
};

const WIND_POSE = { charger: (e) => 4 + (Math.floor(e.st / 8) % 2), stomper: () => 4, thornback: (e) => (e.plan === 'roll' ? 4 + (Math.floor(e.st / 4) % 2) : 6), index: (e) => (e.plan === 'snap' ? 3 : Math.floor(e.t / 6) % 3) };

function nearestCandle(g, e, r) {
  const w = g.world, x0 = Math.floor(cx(e) / TS), y0 = Math.floor(cy(e) / TS);
  let best = null, bd = 1e9;
  for (let y = y0 - 8; y <= y0 + 5; y++) for (let x = x0 - r; x <= x0 + r; x++) if (w.tile(x, y) === T.candle) { const d = Math.abs(x - x0) + Math.abs(y - y0) * 2; if (d < bd) { bd = d; best = { x, y }; } }
  return best;
}
function blink(g, e, p) {
  for (let k = 0; k < 8; k++) {
    const x = cx(p) + (rnd() < 0.5 ? -1 : 1) * (90 + rnd() * 60), y = cy(p) - 40 + rnd() * 40;
    if (hitsSolid(g.world, x, y, e.w, e.h)) continue;
    g.fx.burst(cx(e), cy(e), 14, ['#575a94', '#eee0c0'], { speed: 2 }); e.x = x; e.y = y; g.fx.burst(cx(e), cy(e), 14, ['#575a94', '#eee0c0'], { speed: 2 }); return;
  }
}

// ------------------------------------------------------------ one tick of every creature
export function stepEnemies(g) {
  const frozen = g.offering.frozen(g.tick), p = g.player;
  for (const e of [...g.enemies]) {
    if (e.dead) continue;
    if (e.flash > 0) e.flash--;
    if (e.slip && g.tick > e.slipT) e.slip = 0;
    for (const k in e.dots) { if (--e.dots[k] <= 0) { delete e.dots[k]; continue; } if (g.tick % 30 === e.id % 30 && (k === 'burning' || k === 'thorned')) { if (!(k === 'burning' && e.d.fireproof)) g.strike(e, k === 'burning' ? 6 : 4, { cls: 'dot', quiet: true }); } if (k === 'burning' && g.tick % 6 === 0) g.fx.add(e.x + rnd() * e.w, e.y + rnd() * e.h, 0, -0.8, 20, '#ff8a3a', { glow: true, g: -0.02 }); }
    if (e.dead) continue;
    if (e.dots.burning && liquidAt(e, g.world).water > 0.4) delete e.dots.burning;
    if (frozen) { e.tell = 0; continue; }
    settleVerdict(g, e);
    e.t++; e.st++; if (e.cd > 0) e.cd -= 1 / TUNE.rest;
    const slow = e.dots.chilled ? 0.55 : 1;
    if (e.stun > 0) {
      e.stun--; e.wind = null; e.tell = 0; if (e.state === 'wind' || e.state === 'act') { e.state = 'idle'; e.st = 0; }
      e.vx *= 0.86; if (e.d.fly) e.vy *= 0.86;
      if (e.t % 8 === 0) g.fx.add(cx(e) + Math.cos(e.t) * 10, e.y - 4, 0, 0, 14, '#d9c8ff', { size: 2, g: 0, glow: true });
    } else if (e.wind) { stepWind(g, e); if (e.wind && WIND_POSE[e.d.ai]) e.frame = WIND_POSE[e.d.ai](e); }
    else AI[e.d.ai](g, e, target(g, e));
    if (e.dead) continue;
    // physics
    if (!e.d.fly && !e.d.swim && !e.d.ghost && !e.hang) e.vy = Math.min(9, e.vy + G);
    if (e.d.swim && !e.boss) { move(e, g.world); } else if (e.d.ghost) { e.x += e.vx * slow; e.y += e.vy * slow; e.onGround = false; if (e.d.ai === 'burrower' && e.vy > 0 && standing(e, g.world)) e.vy = Math.min(e.vy, 2); }
    else if (!e.ball) { const vx = e.vx; e.vx *= slow; move(e, g.world, { step: !e.d.fly, drop: !e.d.fly && p.y > e.y + e.h && !e.boss }); if (slow !== 1 && !e.hitWall) e.vx = vx; if (e.stepLag) e.stepLag = 0; }
    if (e.d.fly && !e.d.ghost && (e.hitWall || e.hitCeil)) e.vy += (rnd() - 0.5);
    if (!e.d.fireproof && !e.d.ghost && e.t % 24 === 0 && liquidAt(e, g.world).magma > 0) g.strike(e, 30, { cls: 'dot' });
    if (hitsThorns(g, e) && e.t % 40 === 0) g.strike(e, 8, { cls: 'dot' });
    // touching the player hurts, unless it is reeling or busy eating
    if (e.stun <= 0 && !p.dead && !e.harmless && !(e.open > g.tick) && touch(e, p)) {
      if (g.hitPlayer({ dmg: e.d.dmg * (e.state === 'act' && e.plan !== 'inhale' ? 1 : e.boss || e.d.part ? 0.4 : 0.6), // a bump nobody announced hurts less
        dir: Math.sign(cx(p) - cx(e)) || 1, src: e, dot: e.d.burns ? ['burning', 90] : null })) e.touched = g.tick;
    }
    // leave when far away or, for night things, when the day comes
    const far = Math.max(Math.abs(cx(e) - cx(p)) / 620, Math.abs(cy(e) - cy(p)) / 480);
    if (!e.boss && !e.d.part && (far > 1.7 || (far > 0.9 && ++e.lost > 500))) e.dead = true;
    if (e.d.dark && !e.boss && !e.owner && !g.sky.night && g.time < 0.55 && g.world.zoneAt(cx(e) / TS, cy(e) / TS) === 'surface' && e.t % 40 === 0) { g.strike(e, e.hpMax * 0.2, { cls: 'dot', quiet: true }); g.fx.burst(cx(e), cy(e), 5, ['#ffdf74', '#3a2a5c'], { glow: true }); }
  }
  g.enemies = g.enemies.filter((e) => !e.dead);
}
const touch = (e, p) => { const m = Math.min(5, e.w * 0.15); return e.x + m < p.x + p.w && e.x + e.w - m > p.x && e.y + m < p.y + p.h && e.y + e.h - m > p.y; };
const hitsThorns = (g, e) => !e.d.fly && !e.d.ghost && g.world.tile(Math.floor(cx(e) / TS), Math.floor((e.y + e.h - 4) / TS)) === T.thorns;
export { fire, flyTo, dashAt, dist, sees, G };
