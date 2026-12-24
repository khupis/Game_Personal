// The Offering: set down a piece of your own wax as bait, then punish whatever eats it.
import { overlap, cx, cy } from '../entities/physics.js';

export const COST = 0.15;        // share of maximum wax
export const FLOOR = 0.25;       // refuses below this share
export const COOLDOWN = 480;
export const RIPE = 240;         // untouched this long, it can be picked up again
export const LIFE = 480;
export const LURE = 192;         // pixels
export const CHEW = 108;
export const OPEN = 150;
export const OPEN_MULT = 1.6;
export const PIPS = 5;
export const DOUBLE = 72;

export class Offering {
  constructor() {
    this.bait = null;
    this.ready = 0;              // tick when another can be placed
    this.tempo = 0;
    this.double = 0;             // enemies lose their turn until this tick
    this.owner = null;           // whoever paid, not saved
  }

  /** Ticks left before place() works again. */
  wait(tick) {
    const left = this.ready - tick;
    return left > 0 && left <= COOLDOWN ? left : 0; // a longer wait means the clock was reset
  }

  place(player, tick) {
    if (this.bait || this.wait(tick) || player.wax < player.waxMax * FLOOR) return null;
    const cost = Math.round(player.waxMax * COST);
    player.wax -= cost;
    this.owner = player;
    this.ready = tick + COOLDOWN;
    // vx and vy let the caller drop it with physics.move
    this.bait = { x: cx(player) - 5, y: player.y + player.h - 14, w: 10, h: 14, vx: 0, vy: 0, cost, since: tick, light: [1.05, 0.78, 0.42] };
    return this.bait;
  }

  /** True once the bait has sat long enough to take back. */
  ripe(tick) { return !!this.bait && tick - this.bait.since >= RIPE; }

  /** Take back untouched bait. Returns the wax regained. */
  pickup(player, tick) {
    return this.ripe(tick) && overlap(player, this.bait, 8) ? this.refund(player, 1) : 0;
  }

  refund(player, share) {
    const n = player ? Math.min(Math.round(this.bait.cost * share), Math.max(0, player.waxMax - player.wax)) : 0;
    if (n) player.wax += n;
    this.bait = null;
    return n;
  }

  /** Once per tick, before creatures move. Returns null, { type: 'take', creature } or { type: 'expire', wax }. */
  step(tick, creatures, player = this.owner) {
    for (const c of creatures) {
      if (c.chew && tick >= c.chew) { c.chew = 0; c.open = tick + OPEN; }
    }
    let out = null;
    const b = this.bait, age = b ? tick - b.since : 0;
    if (b && (age >= LIFE || age < 0)) out = { type: 'expire', wax: this.refund(player, 0.5) };

    let taker = null, best = Infinity;
    for (const c of creatures) {
      c.lure = null;
      if (!this.bait || !tempted(c, tick)) continue;
      const d = Math.hypot(cx(c) - cx(b), cy(c) - cy(b));
      if (d > LURE) continue;
      c.lure = { x: cx(b), y: cy(b) };
      if (d < best && overlap(c, b)) { taker = c; best = d; }
    }
    if (!taker) return out;

    this.bait = null;
    for (const c of creatures) c.lure = null;
    taker.stun = Math.max(taker.stun || 0, CHEW);
    taker.chew = tick + CHEW;
    this.gain(2);
    return { type: 'take', creature: taker };
  }

  gain(n) { this.tempo = Math.min(PIPS, this.tempo + n); }
  /** Call once per player hit with how many creatures it staggered. */
  staggered(count) { if (count >= 2) this.gain(1); }
  /** Five pips buy a Double Move: skip every enemy's turn while frozen(tick) is true. */
  spend(tick) {
    if (this.tempo < PIPS) return false;
    this.tempo = 0;
    this.double = tick + DOUBLE;
    return true;
  }
  frozen(tick) { return this.double > tick && this.double - tick <= DOUBLE; }

  toJSON() { return { bait: this.bait, ready: this.ready, tempo: this.tempo, double: this.double }; }
  static from(json) {
    const o = new Offering(), j = json || {};
    o.bait = j.bait ? { ...j.bait } : null;
    o.ready = j.ready || 0; o.tempo = j.tempo || 0; o.double = j.double || 0;
    return o;
  }
}

/** Overextended: the caller multiplies damage by OPEN_MULT and ignores defence. */
export const isOpen = (c, tick) => !!c.open && c.open > tick;

function tempted(c, tick) {
  if (c.dead || c.hp <= 0 || c.chew || isOpen(c, tick)) return false;
  return !c.wary || c.blind > tick;
}
