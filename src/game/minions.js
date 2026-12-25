// Companions called up by whistles, lanterns and bottles. They cannot be hurt, only outnumbered.
import { move, hitsSolid, lineClear, overlap, cx, cy } from '../entities/physics.js';
import { shoot } from '../entities/shots.js';
import { clamp } from '../core/rng.js';

const KINDS = {
  hoglet: { w: 12, h: 10 },
  lampmoth: { w: 20, h: 14, fly: true, light: [0.7, 0.52, 0.28], glow: '#ffb45a' },
  inkling: { w: 16, h: 18, fly: true },
};
const REACH = 230, LEASH = 420, rnd = Math.random;
export const minionCap = (g) => 1 + Math.max(0, Math.round(g.player.stat('minions')));

/** Calls one. `dmg` already counts what the player is wearing. When there is no room the oldest goes home. */
export function summon(g, key, dmg) {
  const k = KINDS[key], p = g.player;
  if (!k) return null;
  while (g.minions.length >= minionCap(g)) { const old = g.minions.shift(); puff(g, old); }
  const m = { key, dmg, x: cx(p) - k.w / 2 - p.dir * 14, y: p.y + p.h - k.h - (k.fly ? 22 : 0), w: k.w, h: k.h, vx: 0, vy: -2, dir: p.dir, t: 0, cd: 20, frame: 0, rot: 0, prey: null, memory: null, onGround: false };
  if (k.light) { m.light = k.light; m.glow = k.glow; }
  if (!k.fly && hitsSolid(g.world, m.x, m.y, m.w, m.h)) { m.x = p.x; m.y = p.y + p.h - m.h; }
  g.minions.push(m); puff(g, m); g.sfx('cast');
  return m;
}
const puff = (g, m) => g.fx.burst(cx(m), cy(m), 10, ['#fff3c4', '#b9b0cc'], { speed: 1.6 });
const bite = (g, m, e, mult = 1, kb = 2) => g.strike(e, m.dmg * mult, { cls: 'summon', kb, crit: 0, dir: Math.sign(cx(e) - cx(m)) || 1 });

function findPrey(g, m) {
  const e = m.prey;
  if (e && !e.dead && !e.hidden && dist(g.player, e) < REACH * 1.3) return e;
  m.prey = null;
  if (m.t % 10) return null;
  let best = null, bd = REACH;
  for (const q of g.enemies) {
    if (q.dead || q.hidden || q.leaving) continue;
    const d = dist(m, q);
    if (d < bd && dist(g.player, q) < REACH * 1.2 && (q.d.ghost || lineClear(g.world, cx(m), cy(m), cx(q), cy(q)))) { bd = d; best = q; }
  }
  return (m.prey = best);
}
const dist = (a, b) => Math.hypot(cx(a) - cx(b), cy(a) - cy(b));
function steer(m, x, y, top, acc) {
  const dx = x - cx(m), dy = y - cy(m), d = Math.hypot(dx, dy) || 1;
  m.vx += (dx / d) * acc * Math.min(1, d / 18); m.vy += (dy / d) * acc * Math.min(1, d / 18);
  m.vx *= 0.95; m.vy *= 0.95;
  const v = Math.hypot(m.vx, m.vy); if (v > top) { m.vx *= top / v; m.vy *= top / v; }
}

const STEP = {
  hoglet(g, m, e, home) {
    m.vy = Math.min(9, m.vy + 0.3);
    const tx = e ? cx(e) : home.x, dx = tx - cx(m), near = e ? 4 : 26;
    if (Math.abs(dx) > near) { m.dir = Math.sign(dx); m.vx = clamp(m.vx + m.dir * 0.2, e ? -3.6 : -2.8, e ? 3.6 : 2.8); } else m.vx *= 0.8;
    if (m.onGround && (m.hitWall || (e && e.y + e.h < m.y - 6 && Math.abs(dx) < 70 && m.t % 30 === 0))) m.vy = -6.4;
    move(m, g.world, { step: true, drop: (e ? cy(e) : cy(g.player)) > m.y + 30 });
    m.stepLag = 0;
    if (e) m.rot += m.vx * 0.12; else m.rot *= 0.7;
    m.frame = Math.abs(m.vx) > 0.3 ? Math.floor(m.t * 0.2) % 4 : 0;
    if (e && m.cd <= 0 && overlap(m, e, 3)) { bite(g, m, e, 1, 2.5); m.cd = 26; m.vx = -m.dir * 2.6; m.vy = -3; }
  },
  lampmoth(g, m, e, home) {
    const side = e ? Math.sign(cx(m) - cx(e)) || 1 : 0;
    if (e) steer(m, cx(e) + side * 74, cy(e) - 34, 3, 0.2); else steer(m, home.x, home.y - 28 + Math.sin(m.t * 0.05) * 6, 3.4, 0.2);
    m.x += m.vx; m.y += m.vy; m.dir = e ? -side : Math.sign(m.vx) || m.dir; m.frame = Math.floor(m.t * 0.22) % 4;
    if (e && m.cd <= 0 && dist(m, e) < 170) {
      shoot(g, 'arc', cx(m), cy(m), Math.atan2(cy(e) - cy(m), cx(e) - cx(m)), 6.5, { dmg: m.dmg, cls: 'summon', kb: 1.5 });
      m.cd = 46; g.sfx('zap');
    }
  },
  // it remembers who it has already bitten, and gets better at it
  inkling(g, m, e, home) {
    if (e) {
      if (m.lunge > 0) m.lunge--;
      else if (m.cd <= 0) { const a = Math.atan2(cy(e) - cy(m), cx(e) - cx(m)); m.vx = Math.cos(a) * 6.8; m.vy = Math.sin(a) * 6.8; m.lunge = 20; m.cd = 34; }
      else steer(m, cx(e) - (Math.sign(cx(e) - cx(m)) || 1) * 48, cy(e) - 26, 3.6, 0.26);
      if (m.lunge > 0 && !m.bitten && overlap(m, e, 2)) { m.known = m.memory === e ? Math.min(4, (m.known || 0) + 1) : 0; m.memory = e; m.bitten = true; bite(g, m, e, 1 + m.known * 0.15, 2); }
      if (!m.lunge) m.bitten = false;
    } else { m.lunge = 0; m.bitten = false; steer(m, home.x, home.y - 16 + Math.sin(m.t * 0.04) * 5, 3.6, 0.22); }
    m.x += m.vx; m.y += m.vy; if (Math.abs(m.vx) > 0.2) m.dir = Math.sign(m.vx); m.frame = Math.floor(m.t * 0.14) % 4;
  },
};

export function stepMinions(g) {
  const p = g.player;
  while (g.minions.length > minionCap(g)) puff(g, g.minions.shift()); // took the bell off
  g.minions.forEach((m, i) => {
    m.t++; if (m.cd > 0) m.cd--;
    const home = { x: cx(p) - p.dir * (24 + i * 16), y: p.y + 6 };
    if (dist(m, p) > LEASH) { m.x = p.x; m.y = p.y + p.h - m.h - (KINDS[m.key].fly ? 24 : 0); m.vx = m.vy = 0; m.prey = null; puff(g, m); }
    STEP[m.key](g, m, p.dead ? null : findPrey(g, m), home);
  });
}
export const minionsJSON = (g) => g.minions.map((m) => ({ key: m.key, dmg: m.dmg }));
