// Hands, blows and wax: what happens when something is used, and what happens when something lands.
import { ITEMS } from '../data/items.js';
import { TS } from '../world/world.js';
import { weighIn } from '../systems/guard.js';
import { isOpen, OPEN_MULT } from '../systems/offering.js';
import { Ball } from '../entities/ball.js';
import { shoot, reflect } from '../entities/shots.js';
import { resist, cardBroken, makeBall } from '../entities/bosses.js';
import { cx, cy } from '../entities/physics.js';
import { clamp } from '../core/rng.js';
import { dig, pickTarget, placeItem, cutArc, relight } from './build.js';
import { summon } from './minions.js';
import { noteHabit } from './story.js';
import { tuned } from '../data/tune.js';

const rnd = Math.random;
export const FLARE_COST = 30, POUR_HOLD = 14, QUEASY = 45 * 60;

// ------------------------------------------------------------ creatures get hurt
export function strike(g, e, dmg, o = {}) {
  if (e.dead || e.leaving) return 0;
  const cls = o.cls || 'none', dot = cls === 'dot', p = g.player;
  let d = dmg * (o.mult || 1), big = false, note = null;
  const open = isOpen(e, g.tick);
  if (!dot) {
    if (e.slip) { d *= e.slip; e.slip = 0; big = true; }
    if (open) { d *= OPEN_MULT; big = true; }
    if (e.shield && !open && o.dir === -e.dir) { d *= 0.2; note = 'BLOCKED'; g.sfx('block'); }
  }
  let def = open || e.soft ? 0 : e.d.def;
  if (e.d.shell && !e.soft && p.y + p.h < e.y + 6) def *= 3;
  if (!dot && !o.flat) d = d * (0.92 + rnd() * 0.16) - def * 0.5;
  const [through, label] = resist(g, e, cls);
  d *= through; if (label) note = label;
  const crit = !dot && rnd() * 100 < (o.crit || 0);
  if (crit) d *= 1.8;
  d = Math.max(1, Math.round(d));
  e.hp -= d;
  if (!o.quiet) { e.flash = 6; g.fx.text(cx(e), e.y - 2, d, dot ? '#d48a66' : crit ? '#ffb05a' : big ? '#d9c8ff' : '#fff3c4', crit || big); g.sfx(crit ? 'crit' : 'hit'); }
  if (note && g.tick - (e.noteT || -99) > 50) { e.noteT = g.tick; g.fx.text(cx(e), e.y - 16, note, '#b9b0cc'); }
  if (o.kb && e.d.kb) { e.vx += (o.dir || 0) * o.kb * e.d.kb * 0.8; if (!e.d.fly) e.vy = Math.min(e.vy, -o.kb * e.d.kb * 0.55); }
  if (o.dot && !(o.dot[0] === 'burning' && e.d.fireproof)) e.dots[o.dot[0]] = Math.max(e.dots[o.dot[0]] || 0, o.dot[1]);
  if (e.hp <= 0) kill(g, e);
  return d;
}

function kill(g, e) {
  e.dead = true; e.hp = 0;
  const d = e.d, x = cx(e), y = cy(e);
  g.sfx('kill');
  g.fx.burst(x, y, d.boss ? 80 : 14, ['#fff3c4', '#ffb45a', '#575a94', '#3a2a5c'], { speed: d.boss ? 6 : 2.6, glow: true, life: d.boss ? 60 : 30 });
  if (d.part) { if (e.card) cardBroken(g, e); return; }
  g.stats.kills = g.stats.kills || {}; g.stats.kills[e.key] = (g.stats.kills[e.key] || 0) + 1;
  const up = weighIn(g.player.stat('def'), e.hpMax).up;
  for (const [id, chance, a, b] of d.drops) if (rnd() < chance) g.drop(id, a + Math.floor(rnd() * (b - a + 1)), x, y);
  const coins = Math.round((d.coins[0] + rnd() * (d.coins[1] - d.coins[0])) * (1 + up * 0.5));
  if (coins) g.drop('glint', coins, x, y);
  if (up) g.fx.text(x, e.y - 14, `MOVED UP ${up}`, '#8fd6c0');
  if (!d.boss) return;
  g.flags[e.key] = true;
  g.drop(d.shard, 1, x, y);
  const have = (id) => g.player.count(id) || Object.values(g.player.charms).some((c) => c && c.id === id);
  const fresh = d.oneOf.filter((id) => !have(id));
  for (const id of [(fresh.length ? fresh : d.oneOf)[Math.floor(rnd() * (fresh.length || d.oneOf.length))], ...d.bonus.filter((id) => !have(id)).slice(0, 1)]) g.drop(id, 1, x, y);
  for (const q of g.enemies) if (q.owner === e) q.dead = true;
  g.shake(18); g.sfx('shard');
  g.bossFell(e);
}

// ------------------------------------------------------------ the player gets hurt
/** A blow the player could still answer. Returns whether the guard took it in hand. */
export function hitPlayer(g, hit) {
  const p = g.player;
  if (p.dead || p.inv > 0 || g.finale || (hit.src && hit.src.dead && !hit.proj)) return false;
  const bonus = hit.src ? weighIn(p.stat('def'), hit.src.hpMax).bonus : undefined;
  return p.guard.queue({ ...hit, dmg: hit.dmg * g.mode.dmg * (hit.src ? tuned(hit.src.d.part ? hit.src.owner?.key : hit.src.key, 'dmg') : 1), facing: p.dir, tick: g.tick, assist: g.settings.assist, bonus, flameLeft: p.flame });
}
export function settleGuard(g) {
  const p = g.player;
  for (const r of p.guard.settle(g.tick)) {
    if (p.dead) return;
    const src = r.src;
    if (r.result === 'roll') {
      p.inv = 26; p.flame = Math.min(p.flameMax, p.flame + 8); p.spin = 14;
      g.sfx('block'); g.sfx('dash'); g.fx.text(cx(p), p.y - 10, 'ROLL', '#8fd6c0', true); g.fx.burst(cx(p), cy(p), 12, ['#fff3c4', '#8fd6c0'], { speed: 2.4, glow: true });
      g.stats.rolls = (g.stats.rolls || 0) + 1; noteHabit(g, 'hide');
      const back = -r.dir || p.dir;
      if (r.proj) reflect(g, r.proj, back);
      else if (src && !src.dead) {
        if (src.key === 'thornback' && src.curled && !src.ball) makeBall(g, src, back);
        else { src.stun = Math.max(src.stun, src.boss ? 14 : r.stagger); src.vx = back * 3 * (src.d.kb || 0.2); if (src.d.ai === 'crab') src.flip = 110; }
      }
      continue;
    }
    if (r.result === 'shield') { p.flame = Math.max(0, p.flame - r.flame); p.flameWait = 30; g.sfx('block'); }
    if (r.result === 'glance') { g.fx.text(cx(p), p.y - 10, 'GLANCE', '#dcb45a'); g.sfx('block'); }
    const soft = r.result !== 'hit', d = Math.max(1, Math.round(r.dmg - p.stat('def') * 0.5));
    p.lastHurt = { src, tick: g.tick };
    p.inv = soft ? 24 : 46; p.hurtFlash = !soft; p.rest = 0;
    if (!soft) { p.vx = (r.dir || 0) * 3.4; p.vy = Math.min(p.vy, -2.6); p.hook = null; g.vignette = 0.35; g.shake(4); if (r.dot) p.addBuff(...r.dot); g.sfx('hurt'); }
    if (p.stat('thorns') && src && !r.proj && !src.dead) strike(g, src, p.stat('thorns'), { cls: 'thorns', dir: -r.dir });
    lose(g, d, src ? src.d.name : 'the dark');
  }
}
function lose(g, n, why) {
  const p = g.player;
  p.wax -= n; g.fx.text(cx(p), p.y - 4, n, '#ff7a6a');
  g.fx.burst(cx(p), cy(p), 5, ['#fff6e2', '#e8d8b8'], { speed: 1.8 });
  if (p.wax <= 0) die(g, why);
}
/** Damage nothing can roll away from: falls, fire, drowning. */
export function wound(g, n, why) {
  const p = g.player;
  if (p.dead || g.finale) return;
  p.rest = 0;
  lose(g, Math.max(1, Math.round(n * Math.min(1, g.mode.dmg))), { fall: 'the ground', drown: 'the water', magma: 'the magma', burning: 'a small fire', thorned: 'a barb' }[why] || why);
}
function die(g, why) {
  const p = g.player;
  p.wax = 0; p.dead = 1; p.hook = null; p.swing = null; p.buffs = {}; p.recalc(); p.guard.reset(); p.vx = p.vy = 0;
  g.stats.deaths = (g.stats.deaths || 0) + 1;
  const lost = g.mode.key === 'cosy' ? 0 : Math.floor(p.glints() * 0.1);
  if (lost) p.take('glint', lost);
  g.death = { why, lost }; g.sfx('dead'); g.shake(8);
  g.fx.burst(cx(p), cy(p), 40, ['#fff6e2', '#ffb45a', '#e8d8b8'], { speed: 3, life: 60 });
}

// ------------------------------------------------------------ hands
export function useHeld(g, io) {
  const p = g.player;
  if (p.useT > 0) p.useT--;
  if (p.comboT > 0 && --p.comboT === 0) p.combo = 0;
  if (p.swing) stepSwing(g);
  if (p.spin > 0) p.spin--;
  if (p.dead || p.guard.held || p.pourT || !io.use || p.useT > 0) return;
  const slot = p.held, it = slot && ITEMS[slot.id], aim = io.aim, ang = Math.atan2(aim.y - cy(p) + 2, aim.x - cx(p));
  if (!it) { if (io.useHit || g.tick % 16 === 0) { point(p, ang, 14); p.useT = 14; cutArc(g, cx(p), cy(p), ang, 26); dig(g, ...xy(pickTarget(g, aim, true)), { pick: 0, axe: 0 }); } return; }
  if (['block', 'wall', 'wire', 'seed', 'furniture'].includes(it.type)) {
    if (it.type === 'furniture' && !io.useHit) return;
    if (placeItem(g, slot, aim, g.settings.smart || io.touch)) { point(p, ang, 8); p.useT = it.type === 'wire' ? 2 : 6; if (it.holdLight && (g.light.at(cx(p) / TS, cy(p) / TS) || 0) < 0.35) noteHabit(g, 'light'); }
    return;
  }
  if (it.type === 'consumable') { if (io.useHit) { p.useT = 20; consume(g, p.sel); } return; }
  if (it.type === 'ball') { if (io.useHit) { if (g.ball) { g.say('One ball at a time.'); return; } g.ball = new Ball(cx(p) + p.dir * 10 - 6, p.y + 4); p.take(slot.id, 1); p.useT = 14; g.sfx('jump'); } return; }
  if (it.type === 'armor' || it.type === 'charm' || it.type === 'hook') { if (io.useHit) g.equip(p.sel); return; }
  const w = p.weapon(slot);
  if (!w) return;
  if (it.type === 'tool') {
    // whichever tool is out, the bag supplies the other one
    const t = pickTarget(g, aim, g.settings.smart || io.touch, io.exact);
    if (t) dig(g, t.x, t.y, { pick: Math.max(it.tool.pick || 0, it.tool.axe ? p.bestPick() : 0), axe: Math.max(it.tool.axe || 0, it.tool.pick ? p.best('axe') : 0) });
  }
  if (w.cls !== 'none' && g.nearestEnemy(cx(p), cy(p), 220)) noteHabit(g, 'bite');
  const dmg = w.dmg * p.power(g, w.cls);
  if (w.kind === 'swing' || w.kind === 'thrust') return swing(g, w, dmg, ang);
  if (w.kind === 'shoot') return loose(g, w, dmg, ang);
  if (w.kind === 'cast') return cast(g, w, dmg, ang, aim);
  if (w.kind === 'summon') {
    if (!spend(g, w.flame)) return;
    p.useT = w.use; point(p, ang, w.use); summon(g, w.minion, dmg); g.sfx('bell'); return;
  }
  if (w.kind === 'throw') {
    p.useT = w.use; point(p, ang, w.use); g.sfx('swing');
    const s = shoot(g, w.proj, cx(p), p.y + 10, ang, w.speed, { dmg, kb: w.kb, crit: w.crit || 0, cls: w.cls, mult: w.cls === 'none' ? 1 : p.guard.spendCounter(g.tick) });
    s.vy -= 0.8; if (w.consume) p.take(slot.id, 1);
  }
}
const xy = (t) => (t ? [t.x, t.y] : [-1, -1]);
function point(p, ang, dur) { p.dir = Math.cos(ang) >= 0 ? 1 : -1; p.swing = { t: 0, dur, ang, reach: 0, push: 0, pose: true }; }
export function spend(g, n) {
  const p = g.player;
  if (p.flame < n) { if (g.tick % 20 === 0) { g.sfx('low'); g.fx.text(cx(p), p.y - 8, 'NO FLAME', '#c79370'); } return false; }
  p.flame -= n; p.flameWait = 40;
  return true;
}
function swing(g, w, dmg, ang) {
  const p = g.player, step = w.kind === 'thrust' ? 0 : p.combo % 3, side = Math.cos(ang) >= 0 ? 1 : -1, heavy = step === 2;
  p.dir = side; p.combo++; p.comboT = w.use + 26; p.useT = Math.round(w.use * (heavy ? 1.25 : 1));
  const flip = step === 1 ? -1 : 1, wide = heavy ? 2.1 : 1.7;
  p.swing = { t: 0, dur: Math.max(5, Math.round(w.use * 0.8)), ang: ang - side * flip * wide * 0.6, a0: ang - side * flip * wide * 0.6, a1: ang + side * flip * wide * 0.5, aim: ang, reach: w.reach + (heavy ? 8 : 0), push: 0, thrust: w.kind === 'thrust', hits: new Set(), w, dmg: dmg * (heavy ? 1.5 : 1), kb: w.kb * (heavy ? 1.6 : 1), heavy, count: 0 };
  if (heavy && p.onGround) p.vx += side * 1.4;
  g.sfx('swing'); cutArc(g, cx(p), cy(p), ang, w.reach);
  if (w.proj) shoot(g, w.proj, cx(p) + Math.cos(ang) * 16, cy(p) + Math.sin(ang) * 16, ang, w.projSpeed, { dmg: dmg * 0.6, kb: 2, crit: w.crit, cls: 'melee' });
}
function stepSwing(g) {
  const p = g.player, s = p.swing, k = ++s.t / s.dur;
  if (s.pose) { if (k >= 1) p.swing = null; return; }
  const ease = 1 - (1 - Math.min(1, k)) ** 2;
  if (s.thrust) { s.ang = s.aim; s.push = Math.sin(Math.min(1, k) * Math.PI) * s.reach * 0.75; } else s.ang = s.a0 + (s.a1 - s.a0) * ease;
  const x = cx(p), y = cy(p) - 2;
  if (k > 0.08 && k < 0.95) {
    for (const e of g.enemies) if (!e.dead && !e.hidden && !s.hits.has(e) && inArc(s, x, y, e)) {
      s.hits.add(e); s.count++;
      if (e.ball) { e.ball.kick(s.aim, 8 + s.kb * 0.5, clamp(p.vx / 3, -1, 1)); g.sfx('wood'); continue; }
      s.counter ??= p.guard.spendCounter(g.tick);
      strike(g, e, s.dmg, { kb: s.kb, dir: Math.sign(cx(e) - x) || p.dir, crit: s.w.crit, cls: 'melee', mult: s.counter, dot: s.w.dot ? [s.w.dot, 200] : p.stat('igniteHits') ? ['burning', 160] : null });
      if (s.heavy && !e.boss) e.stun = Math.max(e.stun, 10);
      if (s.counter > 1.2) g.fx.burst(cx(e), cy(e), 10, ['#8fd6c0', '#fff'], { glow: true, speed: 3 });
    }
    if (g.ball && !s.hits.has(g.ball) && inArc(s, x, y, g.ball, 10)) { s.hits.add(g.ball); if (g.ball.kick(s.aim, 6 + s.kb * 0.9 + (s.heavy ? 2 : 0), clamp(p.vx / 3, -1, 1))) g.sfx('wood'); }
  }
  if (k >= 1) { if (s.count) g.offering.staggered(s.heavy ? s.count : 0); p.swing = null; }
}
function inArc(s, x, y, b, pad = 4) {
  if (s.thrust) { for (let d = 8; d <= s.push + 16; d += 7) { const px = x + Math.cos(s.aim) * d, py = y + Math.sin(s.aim) * d; if (px > b.x - pad && px < b.x + b.w + pad && py > b.y - pad && py < b.y + b.h + pad) return true; } return false; }
  const nx = clamp(x, b.x, b.x + b.w), ny = clamp(y, b.y, b.y + b.h), d = Math.hypot(nx - x, ny - y);
  if (d > s.reach + pad + 6) return false;
  if (d < 6) return true;
  const a = Math.atan2(ny - y, nx - x) - s.ang;
  return Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < 0.62;
}
function loose(g, w, dmg, ang) {
  const p = g.player, i = p.slots.findIndex((s) => s && ITEMS[s.id].ammo?.kind === w.ammo);
  if (i < 0) { p.useT = 24; g.sfx('low'); g.fx.text(cx(p), p.y - 8, { arrow: 'NO ARROWS', shot: 'NO SALT CRYSTALS', coal: 'NO CHARCOAL' }[w.ammo], '#c79370'); return; }
  const a = ITEMS[p.slots[i].id].ammo, id = p.slots[i].id;
  p.take(id, 1); p.useT = w.use; point(p, ang, w.use); g.sfx('shoot');
  const n = w.count || 1, mult = p.guard.spendCounter(g.tick);
  for (let k = 0; k < n; k++) shoot(g, w.proj || a.proj, cx(p) + Math.cos(ang) * 10, cy(p) - 3 + Math.sin(ang) * 10, ang + (k - (n - 1) / 2) * (w.spread || 0), w.speed, { dmg: dmg + a.dmg * p.power(g, 'ranged'), kb: w.kb, crit: w.crit, cls: 'ranged', pierce: w.pierce ? w.pierce + 1 : 1, mult });
}
function cast(g, w, dmg, ang, aim) {
  const p = g.player;
  if (!spend(g, w.flame)) { p.useT = 12; return; }
  p.useT = w.use; point(p, ang, w.use);
  const mult = p.guard.spendCounter(g.tick), o = { dmg, kb: w.kb, crit: w.crit, cls: 'wick', mult };
  if (w.proj === 'beam') {
    let len = 330; for (let d = 12; d < len; d += 8) if (g.world.solid(Math.floor((cx(p) + Math.cos(ang) * d) / TS), Math.floor((cy(p) + Math.sin(ang) * d) / TS))) len = d;
    const s = { thrust: true, aim: ang, push: len - 16 };
    for (const e of g.enemies) if (!e.dead && inArc(s, cx(p), cy(p), e, 6)) strike(g, e, dmg, { ...o, dir: Math.sign(Math.cos(ang)) });
    g.beams.push({ x: cx(p), y: cy(p), ang, len, t: 0 }); if (g.tick % 10 < w.use) g.sfx('zap'); return;
  }
  g.sfx(w.proj === 'bolt' ? 'zap' : 'cast');
  if (w.proj === 'bolt') {
    let at = g.nearestEnemy(aim.x, aim.y, 120) || g.nearestEnemy(cx(p), cy(p), 200), from = { x: cx(p), y: cy(p) }, hitN = 0; const seen = new Set();
    if (!at) { g.bolts.push({ pts: [from, { x: cx(p) + Math.cos(ang) * 90, y: cy(p) + Math.sin(ang) * 90 }], t: 0 }); return; }
    const pts = [from];
    while (at && hitN < 5) { seen.add(at); pts.push({ x: cx(at), y: cy(at) }); strike(g, at, dmg * 0.85 ** hitN, { ...o, dir: Math.sign(cx(at) - from.x) }); from = { x: cx(at), y: cy(at) }; hitN++; at = g.enemies.filter((e) => !e.dead && !seen.has(e) && Math.hypot(cx(e) - from.x, cy(e) - from.y) < 130)[0]; }
    g.bolts.push({ pts, t: 0 }); return;
  }
  for (let k = 0; k < (w.count || 1); k++) shoot(g, w.proj, cx(p) + Math.cos(ang) * 12, cy(p) - 3 + Math.sin(ang) * 12, ang + (k - ((w.count || 1) - 1) / 2) * (w.spread || 0), w.speed, o);
}

// ------------------------------------------------------------ flame, offerings and medicine
export function flameWork(g, io) {
  const p = g.player;
  if (p.dead) { p.flareT = 0; p.pourT = 0; return; }
  if (io.flare) {
    p.flareT = (p.flareT || 0) + 1;
    if (p.flareT > POUR_HOLD) { // hold: pour your own light into every lamp nearby
      p.pourT = (p.pourT || 0) + 1; p.flameWait = 20;
      if (p.flame > 0) p.flame = Math.max(0, p.flame - 8 / 60); else { p.wax -= 4 / 60; p.rest = 0; if (p.wax <= 1) { p.wax = 1; p.pourT = 0; return; } }
      if (p.pourT % 10 === 1 && relight(g, Math.floor(cx(p) / TS), Math.floor(cy(p) / TS), 8)) { g.sfx('light'); noteHabit(g, 'light'); }
      if (g.tick % 3 === 0) g.fx.add(cx(p), p.y + 4, (rnd() - 0.5) * 2, -1.2, 26, '#ffdf74', { glow: true, g: -0.02 });
    }
    return;
  }
  if (p.flareT && p.flareT <= POUR_HOLD) flare(g);
  p.flareT = 0; p.pourT = 0;
}
function flare(g) {
  const p = g.player;
  if (!spend(g, FLARE_COST)) return;
  const lens = p.stat('flare'), R = lens ? 190 : 100, dmg = (lens ? 60 : 16) * p.power(g, 'wick');
  g.sfx('flare'); g.shake(3); g.flash = 1; g.fx.burst(cx(p), cy(p), 40, ['#fff3c4', '#ffdf74', '#ffb45a'], { speed: R / 26, glow: true, g: 0, life: 32 });
  relight(g, Math.floor(cx(p) / TS), Math.floor(cy(p) / TS), 6);
  for (const e of g.enemies) {
    if (e.dead || Math.hypot(cx(e) - cx(p), cy(e) - cy(p)) > R + e.w / 2) continue;
    e.blind = g.tick + 240;
    if (e.d.dark) { e.stun = Math.max(e.stun, e.boss ? 30 : 60); strike(g, e, dmg * 1.6, { cls: 'wick', kb: 4, dir: Math.sign(cx(e) - cx(p)) || 1 }); } else strike(g, e, dmg * 0.5, { cls: 'wick', kb: 3, dir: Math.sign(cx(e) - cx(p)) || 1 });
  }
}
export function offer(g) {
  const o = g.offering, p = g.player;
  if (o.spend(g.tick)) { g.sfx('bell'); g.fx.text(cx(p), p.y - 12, 'DOUBLE MOVE', '#d79af0', true); g.shake(3); return; }
  if (o.bait) { const n = o.pickup(p, g.tick); if (n) { g.sfx('pick'); g.fx.text(cx(p), p.y - 8, '+' + n, '#fff6e2'); } return; }
  if (o.wait(g.tick)) return;
  if (o.place(p, g.tick)) { g.sfx('place'); noteHabit(g, 'bait'); } else { g.sfx('low'); g.say('Too little wax left to give any away.'); }
}
export function healUp(g) {
  const p = g.player, gap = p.waxMax - p.wax, all = p.slots.map((s, i) => [s && ITEMS[s.id].consume?.heal, i]).filter((q) => q[0]);
  if (gap < 1) return;
  if (!all.length) { g.say('Nothing to drink. Tansy sells Mending Draughts.'); return; }
  all.sort((a, b) => a[0] - b[0]);
  consume(g, (all.find((q) => q[0] >= gap) || all[all.length - 1])[1]);
}
export function consume(g, i) {
  const p = g.player, s = p.slots[i], it = s && ITEMS[s.id], c = it && it.consume;
  if (!c || p.dead) return false;
  if (c.heal) {
    if (p.buffs.queasy) { g.say(`Still full of wax. ${Math.ceil(p.buffs.queasy / 60)} seconds.`); return false; }
    if (p.wax >= p.waxMax) return false;
    p.wax = Math.min(p.waxMax, p.wax + c.heal); p.addBuff('queasy', QUEASY); g.fx.text(cx(p), p.y - 8, '+' + c.heal, '#8fd6c0', true);
  }
  if (c.flame) p.flame = Math.min(p.flameMax, p.flame + c.flame);
  if (c.buff) p.addBuff(c.buff, c.time * 60);
  if (c.waxMax) { if (p.combs >= 10) { g.say('You are as tall as a candle gets.'); return false; } p.combs++; p.recalc(); p.wax = Math.min(p.waxMax, p.wax + 20); g.fx.text(cx(p), p.y - 12, 'MAX WAX +20', '#ffc24f', true); }
  if (c.home) { if (g.boss) { g.say('Not while that is looking at you.'); return false; } g.goHome(); }
  if (c.boss && !g.callBoss(c.boss)) return false;
  s.n--; if (!s.n) p.slots[i] = null;
  g.sfx(c.home || c.boss ? 'flare' : 'eat');
  return true;
}
