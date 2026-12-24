// The Roll: one Guard button, judged by timing. Every blow the player could answer goes through here.
// Call order each tick: press/release, then queue for each blow, then settle.

export const ROLL = 8, ROLL_ASSIST = 16; // last tick of the perfect window
export const GLANCE = 12;                // ticks of near miss after it
export const GRACE = 5;                  // a press this late still counts
export const COUNTER = 40, STAGGER = 24;
export const SHIELD_FLAME = 8, SHIELD_MOVE = 0.45;
// The 24-tick recharge starts once the Glance closes. Counting it from the press would let
// a steady drumming of the button cover almost every tick.
export const RECHARGE = ROLL + GLANCE + 1 + 24;

const NONE = Object.freeze([]);
const NO_BONUS = { window: 0, counter: 0, coins: 0 };
const cut = (dmg, keep) => (dmg > 0 ? Math.max(1, Math.round(dmg * keep)) : 0);

export class Guard {
  constructor() { this.reset(); }

  /** Forget everything. Use on respawn and on load, since none of this is worth saving. */
  reset() {
    this.held = false;
    this.openedAt = -Infinity; // press that opened the current window
    this.readyAt = -Infinity;
    this.wait = null;          // the one blow still inside its grace period
    this.done = [];
    this.counter = 1;
    this.counterUntil = -Infinity;
  }

  /** Returns { fresh, saved }: whether a window opened, and whether it rescued a blow that had already landed. */
  press(tick) {
    if (this.held) return { fresh: false, saved: false }; // key repeat is not a new press
    this.held = true;
    if (tick < this.readyAt) return { fresh: false, saved: false };
    this.openedAt = tick;
    this.readyAt = tick + RECHARGE;
    const saved = this.late(tick);
    if (saved) {
      const hit = this.wait;
      this.wait = null;
      this.done.push({ ...hit, ...this.roll(tick, hit.bonus) });
    }
    return { fresh: true, saved };
  }

  // The window outlives the button, so a quick tap is as good as a hold.
  release() { this.held = false; }

  /** Is a blow waiting that a fresh press on this tick would still turn into a Roll? */
  late(tick) { return !!this.wait && tick - this.wait.tick <= GRACE; }

  /** 'roll', 'glance', 'shield' or 'none'. Also useful for posing the player and slowing them down. */
  stance(tick, assist = false, bonus = NO_BONUS) {
    const age = tick - this.openedAt, last = (assist ? ROLL_ASSIST : ROLL) + bonus.window;
    if (age >= 0 && age <= last) return 'roll';
    if (age >= 0 && age <= last + GLANCE) return 'glance';
    return this.held ? 'shield' : 'none';
  }

  /**
   * Judge one blow now. `dir` is the way the blow travels (its knockback): 1 moves right, -1 left, 0 straight up or down.
   * Optional: bonus from weighIn, flameLeft (a shield you cannot pay for does not hold).
   */
  resolve({ dmg, dir = 0, facing = 1, tick, assist = false, bonus = NO_BONUS, flameLeft = Infinity }) {
    const stance = this.stance(tick, assist, bonus);
    if (stance === 'roll') return this.roll(tick, bonus);
    if (stance === 'glance') {
      this.openCounter(tick, 1.5 + bonus.counter);
      return this.outcome('glance', cut(dmg, 0.25));
    }
    if (stance === 'shield' && dir !== facing && flameLeft >= SHIELD_FLAME) {
      return { ...this.outcome('shield', cut(dmg, 0.4)), flame: SHIELD_FLAME };
    }
    return this.outcome('hit', dmg);
  }

  /**
   * Take a blow. Extra fields (src, proj) come back untouched from settle. An unanswered blow waits out its grace;
   * until then others are ignored, or touching one creature would land five times. Returns whether it was taken.
   */
  queue(hit) {
    if (this.wait) return false;
    const out = { ...hit, ...this.resolve(hit) };
    if (out.result === 'hit') this.wait = out;
    else this.done.push(out);
    return true;
  }

  /** Blows whose outcome is final this tick, each the queued hit plus its outcome. */
  settle(tick) {
    if (this.wait && tick - this.wait.tick >= GRACE) { this.done.push(this.wait); this.wait = null; }
    if (!this.done.length) return NONE;
    const out = this.done;
    this.done = [];
    return out;
  }

  counterMult(tick) { return tick <= this.counterUntil ? this.counter : 1; }

  /** Take the counter for one swing or shot. Without this, fast weapons would cash it in many times. */
  spendCounter(tick) {
    const mult = this.counterMult(tick);
    this.counter = 1;
    this.counterUntil = -Infinity;
    return mult;
  }

  // ---- internals
  roll(tick, bonus = NO_BONUS) {
    this.readyAt = tick; // a clean Roll recharges at once, so combinations can be answered
    this.openCounter(tick, 2.2 + bonus.counter);
    return { ...this.outcome('roll', 0), stagger: STAGGER, reflect: true };
  }
  openCounter(tick, mult) {
    if (this.counterMult(tick) > mult) return; // a Glance never spoils a better counter
    this.counter = mult;
    this.counterUntil = tick + COUNTER;
  }
  outcome(result, dmg) {
    return { result, dmg, stagger: 0, reflect: false, flame: 0, counterUntil: this.counterUntil };
  }
}

// ---------------------------------------------------------------- weigh-in
export const CLASSES = ['Taper', 'Candle', 'Pillar', 'Beacon'];
const classOf = (v, tops) => { const i = tops.findIndex((t) => v < t); return i < 0 ? tops.length : i; };

/** Worn armour against creature wax. Fighting above your class pays; fighting below it costs nothing. */
export function weighIn(def, hpMax) {
  const a = classOf(def, [8, 15, 26]), b = classOf(hpMax, [50, 120, 1000]), up = Math.max(0, b - a);
  return { you: CLASSES[a], them: CLASSES[b], up, bonus: { window: up * 2, counter: up * 0.25, coins: up * 0.5 } };
}
