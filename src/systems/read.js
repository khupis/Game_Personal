// The Read: the Dark is a small online classifier that learns how the player answers a windup.
// It only ever changes where an attack is aimed, never how much it hurts, so being read is a
// problem the player can solve by changing, not by grinding.

export const RESPONSES = ['toward', 'away', 'up', 'stay', 'guard'];
const N = RESPONSES.length;
const F = 6 + N;                 // bias, side, distance, health, airborne, wall, then last response one-hot
const RATE = 0.15, KEEP = 0.998; // KEEP fades old lessons, so a habit that is dropped is forgotten
const AWAY_BIAS = 1.4;           // just over ln 4: the first guess is already "away" at 50%, so there is no cold start
const STAY_PX = 12;              // less sideways movement than this is standing still
const CONFIDENT = 0.5, UNLIKELY = 0.25;

const num = (v) => (Number.isFinite(+v) ? +v : 0);
const unit = (v) => Math.min(1, Math.max(0, num(v)));

export class Read {
  constructor(rate = RATE) {
    this.w = Array.from({ length: N }, () => new Array(F).fill(0));
    this.w[1][0] = AWAY_BIAS;
    this.rate = rate;
    this.accuracy = 0.3; // running share of windups where the top guess was right
    this.seen = 0;
    this.last = null;    // the latest response, for the next obs.last
  }

  /** obs: { dx: attacker x minus player x, dist: px, hpFrac: 0..1, airborne, wall: wall behind the player, last }. */
  features(obs) {
    const x = [1, Math.sign(num(obs.dx)), unit(num(obs.dist) / 160), unit(obs.hpFrac), obs.airborne ? 1 : 0, obs.wall ? 1 : 0];
    for (const r of RESPONSES) x.push(obs.last === r ? 1 : 0);
    return x;
  }

  /** p follows the order of RESPONSES. top is what the attacker's eye should point at. */
  predict(obs) {
    const x = this.features(obs);
    const z = this.w.map((row) => row.reduce((s, w, i) => s + w * x[i], 0));
    const peak = Math.max(...z), e = z.map((v) => Math.exp(v - peak)), sum = e.reduce((a, b) => a + b, 0);
    const p = e.map((v) => v / sum), conf = Math.max(...p);
    return { p, top: RESPONSES[p.indexOf(conf)], conf };
  }

  /** Where the attack goes. Sampled, not the top guess, so there is never one dodge that is always right. */
  aimFor(pred, rand) {
    let r = rand();
    for (let i = 0; i < N; i++) if ((r -= pred.p[i]) < 0) return RESPONSES[i];
    return pred.top;
  }

  /** One step of softmax regression. Returns true if the top guess was right. Unknown responses teach nothing. */
  learn(obs, y, rate = this.rate) {
    const yi = RESPONSES.indexOf(y);
    if (yi < 0) return false;
    const x = this.features(obs), pred = this.predict(obs), right = pred.top === y;
    for (let k = 0; k < N; k++) {
      const g = rate * ((k === yi ? 1 : 0) - pred.p[k]);
      for (let i = 0; i < F; i++) this.w[k][i] = (this.w[k][i] + g * x[i]) * KEEP;
    }
    this.accuracy += 0.05 * ((right ? 1 : 0) - this.accuracy);
    this.seen++;
    this.last = y;
    return right;
  }

  /**
   * What the player's answer was worth. A misread needs a confident Dark and an answer it thought unlikely,
   * so a habit is never paid by a lucky roll of aimFor. Any other unhurt wrong guess pays a little, because
   * against a player with no habits the Dark is rarely confident and they would otherwise earn nothing.
   */
  judge(pred, y, hurt) {
    const yi = RESPONSES.indexOf(y);
    if (yi < 0) return { misread: false, surprise: 0, mult: 1 };
    const surprise = -Math.log2(Math.max(pred.p[yi], 1e-6));
    if (hurt || y === pred.top) return { misread: false, surprise, mult: 1 };
    const misread = pred.conf >= CONFIDENT && pred.p[yi] <= UNLIKELY;
    return { misread, surprise, mult: 1 + (misread ? Math.min(2, surprise / 2) : Math.min(0.25, surprise / 10)) };
  }

  /**
   * Names what the player did between two snapshots { x, y, vy, onGround, guard }.
   * Take `after` just before the blow lands: knockback looks exactly like a decision.
   */
  static classify(before, after, attackerX) {
    if (after.guard) return 'guard';
    const dx = after.x - before.x, rise = before.y - after.y;
    // Steps rise no faster than they run, so a grounded climb only counts as a jump when it is steep.
    if (after.onGround ? rise >= 24 && rise > Math.abs(dx) : rise > 8 || (before.onGround && after.vy < 0)) return 'up';
    if (Math.abs(dx) < STAY_PX) return 'stay';
    return dx * (attackerX - before.x) > 0 ? 'toward' : 'away';
  }

  /** An independent copy with its own learning rate: slow for lifetime habits, fast for this fight only. */
  fork(rate) {
    const r = Read.from(this.toJSON());
    r.rate = rate;
    return r;
  }

  toJSON() {
    return { w: this.w.map((row) => [...row]), rate: this.rate, accuracy: this.accuracy, seen: this.seen, last: this.last };
  }

  static from(json) {
    const r = new Read();
    if (!json) return r;
    const fits = Array.isArray(json.w) && json.w.length === N && json.w.every((row) => Array.isArray(row) && row.length === F && row.every(Number.isFinite));
    if (!fits) return r; // an older or damaged save starts a fresh mind instead of a broken one
    r.w = json.w.map((row) => [...row]);
    if (json.rate > 0) r.rate = json.rate;
    if (Number.isFinite(json.accuracy)) r.accuracy = unit(json.accuracy);
    r.seen = Math.max(0, num(json.seen));
    r.last = RESPONSES.includes(json.last) ? json.last : null;
    return r;
  }
}
export const classify = Read.classify;

/**
 * Honest odds on a bet that the Dark reads fewer than `need` of the next `of` windups.
 * p is the chance the bettor loses, pays is the profit per glint staked, after a 5% cut and capped at 5.
 */
export function wagerOdds(acc, need = 6, of = 10) {
  const a = unit(acc);
  let p = 0, choose = 1;
  for (let k = 0; k <= of; k++) {
    if (k >= need) p += choose * a ** k * (1 - a) ** (of - k);
    choose = (choose * (of - k)) / (k + 1);
  }
  p = Math.min(1, p);
  return { p, pays: p >= 1 ? 5 : Math.min(5, (0.95 * p) / (1 - p)) };
}
