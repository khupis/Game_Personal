// The player: movement, stats, and everything a hand can do with what it is holding.
import { ITEMS, SETS, MODS } from '../data/items.js';
import { BUFFS } from '../data/creatures.js';
import { BAG, addTo, countIn, takeFrom } from '../systems/inventory.js';
import { Guard, SHIELD_MOVE } from '../systems/guard.js';
import { move, liquidAt, hitsSolid, cx, cy } from './physics.js';
import { TS } from '../world/world.js';
import { clamp } from '../core/rng.js';

const GRAV = 0.32, JUMP = 6.9, RUN = 2.5, FALL = 9.5, COYOTE = 6, BUFFER = 7;
export const REACH = 92;

export class Player {
  constructor() {
    Object.assign(this, { x: 0, y: 0, w: 12, h: 28, vx: 0, vy: 0, dir: 1, onGround: false, walk: 0, stepLag: 0, lean: 0, combs: 0, wax: 100, waxMax: 100, flame: 100, flameMax: 100, breath: 1, inv: 0, hurtFlash: false, dead: 0, useT: 0, combo: 0, comboT: 0, swing: null, hook: null, sel: 0, bed: null });
    this.slots = new Array(BAG).fill(null);
    this.armor = { head: null, body: null, feet: null };
    this.charms = new Array(5).fill(null);
    this.hookItem = null;
    this.buffs = {};
    this.guard = new Guard();
    this.s = {};
    this.air = 0; this.want = 0; this.jumps = 0; this.fuel = 0; this.peak = 0; this.dash = 0; this.dashCd = 0; this.tapT = 0; this.tapDir = 0; this.lastDir = 0;
    this.rest = 0; this.flameWait = 0; this.lastHurt = null; this.pourT = 0; this.set = null;
  }
  get held() { return this.slots[this.sel]; }
  stat(k) { return this.s[k] || 0; }
  charm(k) { return this.s[k] || 0; }
  count(id) { return countIn(this.slots, id); }
  take(id, n = 1) { return takeFrom(this.slots, id, n); }
  give(id, n = 1, mod) { return addTo(this.slots, id, n, mod); }
  best(kind) { let b = 0; for (const s of this.slots) if (s) b = Math.max(b, ITEMS[s.id].tool?.[kind] || 0); return b; }
  bestPick() { return this.best('pick'); }
  glints() { return this.count('glint'); }
  get facing() { return this.dir; }

  recalc() {
    const s = {}, add = (o) => { for (const k in o) s[k] = (s[k] || 0) + o[k]; };
    const sets = {};
    for (const a of Object.values(this.armor)) if (a) { const d = ITEMS[a.id].armor; add({ def: d.def }); add(d.stats); sets[d.set] = (sets[d.set] || 0) + 1; }
    this.set = Object.keys(sets).find((k) => sets[k] === 3) || null;
    if (this.set) add(SETS[this.set].stats);
    for (const c of this.charms) if (c) add(ITEMS[c.id].charm);
    for (const b in this.buffs) if (BUFFS[b].stats) add(BUFFS[b].stats);
    this.s = s;
    this.waxMax = 100 + this.combs * 20 + (s.waxMax || 0);
    this.flameMax = 100 + (s.flameMax || 0);
    this.wax = Math.min(this.wax, this.waxMax); this.flame = Math.min(this.flame, this.flameMax);
  }
  addBuff(k, ticks) { this.buffs[k] = Math.max(this.buffs[k] || 0, ticks); this.recalc(); }

  /** io: { x, down, jump, jumpHit, guard, guardHit } */
  move(g, io) {
    const w = g.world, s = this.s, liq = liquidAt(this, w), wet = liq.water > 0.3 || liq.magma > 0.3;
    this.wet = wet; this.under = liq.head; this.inMagma = liq.magma > 0;
    const stance = this.guard.stance(g.tick, g.settings.assist);
    const inkSlow = wet ? 0.62 + (s.breath ? 0.2 : 0) : 1;
    const top = RUN * Math.max(0.35, 1 + (s.move || 0)) * inkSlow * (stance === 'shield' ? SHIELD_MOVE : 1) * (this.pourT ? 0.4 : 1);
    if (this.dashCd > 0) this.dashCd--;
    // double-tap to dash
    const d = Math.abs(io.x) > 0.5 ? Math.sign(io.x) : 0;
    if (d && d !== this.lastDir) {
      if (s.dash && this.tapDir === d && g.tick - this.tapT < 16 && !this.dashCd) { this.dash = 11; this.dashCd = 48; this.dashDir = d; this.inv = Math.max(this.inv, 9); g.sfx('dash'); g.fx.burst(cx(this), cy(this), 8, ['#fff3c4', '#ffb45a'], { glow: true, speed: 1.6 }); }
      this.tapDir = d; this.tapT = g.tick;
    }
    this.lastDir = d;
    if (this.dash > 0) { this.dash--; this.vx = this.dashDir * 7.4; this.vy = 0; }
    else {
      const slick = this.onGround && w.def(Math.floor(cx(this) / TS), Math.floor((this.y + this.h + 2) / TS)).slick;
      const acc = this.onGround ? (slick ? 0.09 : 0.34) : 0.2;
      if (d || Math.abs(io.x) > 0.2) { this.vx += clamp(io.x * top - this.vx, -acc, acc); if (!this.swing && stance !== 'shield') this.dir = Math.sign(io.x); }
      else this.vx += clamp(-this.vx, slick ? -0.03 : -0.3, slick ? 0.03 : 0.3);
    }
    if (this.hook) this.reel(g, io);
    else {
      // jumping
      this.air = this.onGround ? 0 : this.air + 1;
      if (this.onGround) { this.jumps = s.jumps || 0; this.fuel = s.wings || 0; }
      if (io.jumpHit) this.want = BUFFER; else if (this.want) this.want--;
      if (wet) {
        if (this.want) { this.vy = -3.4; this.want = 0; if (!this.under) this.vy = -5.6; }
        else if (io.jump) this.vy = Math.max(-2.3, this.vy - 0.22);
      } else if (this.want && this.air < COYOTE) { this.vy = -JUMP; this.air = 99; this.want = 0; this.onGround = false; g.sfx('jump'); }
      else if (io.jumpHit && this.jumps > 0 && !this.onGround) { this.jumps--; this.want = 0; this.vy = -JUMP * 0.92; this.peak = this.y; g.sfx('jump'); g.fx.burst(cx(this), this.y + this.h, 9, ['#eee4ec', '#b9b0cc'], { speed: 1.4 }); }
      const g0 = wet ? 0.1 : GRAV;
      if (!io.jump && this.vy < -2.4 && !wet) this.vy *= 0.72; // short hop
      if (this.dash <= 0) this.vy += g0;
      let cap = wet ? 2 : FALL;
      if (io.jump && !this.onGround && !wet) {
        if (this.fuel > 0 && this.vy > -2 && this.air > 12) { this.fuel--; this.vy = Math.max(-3.7, this.vy - 0.72); this.peak = this.y; if (this.fuel % 6 === 0) g.fx.add(cx(this), this.y + 20, 0, 1, 20, '#fff6e2'); }
        else if ((s.glide || s.wings) && this.vy > 1.3) { cap = 1.3; this.peak = this.y; }
      }
      if (s.feather && !io.down) cap = Math.min(cap, 2.4);
      this.vy = Math.min(this.vy, cap);
    }
    if (this.vy < 0 || wet || this.hook) this.peak = this.y; else this.peak = Math.min(this.peak, this.y);
    const before = this.onGround;
    move(this, w, { step: true, drop: io.down });
    if (this.onGround && !before) {
      const fell = (this.y - this.peak) / TS;
      if (fell > 15 && !s.nofall) g.wound(Math.round((fell - 15) * 5), 'fall');
      if (fell > 4) g.fx.burst(cx(this), this.y + this.h, 5, ['#8a7a80', '#5a4c5c'], { speed: 1.2 });
      this.peak = this.y;
    }
    if (this.onGround) this.peak = this.y;
    this.stepLag *= 0.7; if (Math.abs(this.stepLag) < 0.4) this.stepLag = 0;
    this.lean += (clamp(-this.vx * 0.03, -0.14, 0.14) - this.lean) * 0.2;
    if (this.onGround && Math.abs(this.vx) > 0.3) this.walk += Math.abs(this.vx) * 0.085;
    if (hitsSolid(w, this.x, this.y, this.w, this.h)) this.y -= 1; // someone built on us
  }
  reel(g, io) {
    const h = this.hook, dx = h.x - cx(this), dy = h.y - (this.y + 12), dist = Math.hypot(dx, dy) || 1;
    if (h.state === 'fly') {
      for (let k = 0; k < 3; k++) {
        h.x += h.vx / 3; h.y += h.vy / 3;
        const tx = Math.floor(h.x / TS), ty = Math.floor(h.y / TS);
        if (g.world.solid(tx, ty) || (h.vy < 0 && g.world.platform(tx, ty))) { h.state = 'hold'; g.sfx('block'); break; }
      }
      if (Math.hypot(h.x - cx(this), h.y - cy(this)) > h.range) this.hook = null;
      this.vy = Math.min(FALL, this.vy + GRAV);
      return;
    }
    if (!g.world.solid(Math.floor(h.x / TS), Math.floor(h.y / TS)) && !g.world.platform(Math.floor(h.x / TS), Math.floor(h.y / TS))) { this.hook = null; return; }
    if (io.jumpHit) { this.hook = null; this.vy = Math.min(this.vy, -JUMP * 0.86); this.air = 99; g.sfx('jump'); return; }
    if (dist > 16) { this.vx = (dx / dist) * h.speed * 0.6; this.vy = (dy / dist) * h.speed * 0.6; h.stuck = (h.stuck || 0) + (Math.hypot(this.x - (h.px ?? 1e9), this.y - (h.py ?? 1e9)) < 0.4 ? 1 : 0); h.px = this.x; h.py = this.y; if (h.stuck > 14) { h.hang = true; } }
    if (dist <= 16 || h.hang) { this.vx *= 0.5; this.vy = 0; }
  }
  throwHook(g, aim) {
    const it = this.hookItem && ITEMS[this.hookItem.id].hook;
    if (!it) { g.say('You need a Hookline for that.'); return; }
    const a = Math.atan2(aim.y - (this.y + 12), aim.x - cx(this));
    this.hook = { x: cx(this), y: this.y + 12, vx: Math.cos(a) * it.speed, vy: Math.sin(a) * it.speed, range: it.range, speed: it.speed, state: 'fly' };
    g.sfx('shoot');
  }

  /** Regeneration, buffs, breath and fire. */
  tend(g) {
    const s = this.s;
    let stale = false;
    for (const k in this.buffs) if (--this.buffs[k] <= 0) { delete this.buffs[k]; stale = true; }
    if (stale) this.recalc();
    this.rest++;
    if (this.inv > 0) this.inv--; else this.hurtFlash = false;
    if (this.flameWait > 0) this.flameWait--;
    else this.flame = Math.min(this.flameMax, this.flame + 0.13 * (1 + (s.flameRegen || 0)));
    let heal = (this.rest > 480 ? 0.03 : this.rest > 240 ? 0.012 : 0) + (s.regen || 0) * 0.022;
    if (s.sunmend && (g.light.at(cx(this) / TS, cy(this) / TS) || 0) > 0.6) heal += 0.06;
    this.wax = Math.min(this.waxMax, this.wax + heal);
    // air
    if (this.under && !s.gills) { this.breath = Math.max(0, this.breath - 1 / (900 * (1 + (s.breath || 0)))); if (!this.breath && g.tick % 24 === 0) g.wound(6, 'drown'); }
    else this.breath = Math.min(1, this.breath + 0.02);
    // fire and other slow trouble
    if (this.inMagma && !s.fireproof) { if (g.tick % 20 === 0) g.wound(24, 'magma'); this.addBuff('burning', 180); }
    if (this.wet && !this.inMagma && this.buffs.burning) { delete this.buffs.burning; }
    if (s.fireproof && this.buffs.burning) delete this.buffs.burning;
    for (const k in this.buffs) { const b = BUFFS[k]; if (b.dot && g.tick % 30 === 0) g.wound(Math.round(b.dot / 2), k); }
  }

  /** Multiplier for a damage class: melee, ranged, wick, summon or none. */
  power(g, cls) {
    let m = 1 + this.stat('all') + (cls !== 'none' ? this.stat(cls) : 0);
    if (this.s.duskpower && (g.light.at(cx(this) / TS, cy(this) / TS) || 0) < 0.35) m += this.s.duskpower;
    return m;
  }
  weapon(slot) {
    const w = ITEMS[slot.id].weapon, m = slot.mod ? MODS[slot.mod] : null;
    if (!w) return null;
    return { ...w, dmg: w.dmg * (1 + (m?.dmg || 0)), crit: (w.crit || 0) + (m?.crit || 0) + this.stat('crit'), kb: (w.kb || 0) * (1 + (m?.kb || 0)), reach: (w.reach || 0) * (1 + (m?.reach || 0)),
      use: Math.max(3, Math.round(w.use / (1 + (m?.speed || 0) + this.stat('haste')))), flame: w.flame ? Math.max(1, Math.round(w.flame * (1 + (m?.flame || 0) + this.stat('flameCost')))) : 0 };
  }

  toJSON() {
    const { x, y, dir, combs, wax, flame, sel, bed, slots, armor, charms, hookItem, buffs } = this;
    return { x, y, dir, combs, wax, flame, sel, bed, slots, armor, charms, hookItem, buffs };
  }
  static from(j) {
    const p = Object.assign(new Player(), JSON.parse(JSON.stringify(j)));
    // drop anything an older version knew and this one does not
    const ok = (s) => (s && ITEMS[s.id] ? s : null);
    p.slots = p.slots.map(ok); p.charms = p.charms.map(ok); p.hookItem = ok(p.hookItem);
    for (const k in p.armor) p.armor[k] = ok(p.armor[k]);
    p.recalc(); p.wax = Math.min(j.wax, p.waxMax); p.peak = p.y;
    return p;
  }
}
