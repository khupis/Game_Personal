// The Burl: a cork ball that anything can kick. Also carries larger round things, such as a curled-up boss.
import { TS } from '../world/world.js';
import { hitsSolid, standing } from './physics.js';

export const GRAVITY = 0.28, BOUNCE = 0.62, FRICTION = 0.985, TOP_SPEED = 14, MAX_VOLLEY = 4;
const CURL = 0.02;       // sideways pull per unit of spin
const LIFT = 0.5;        // against GRAVITY this floats cork a little over half under
const DRAG = 0.94;       // in liquid
const KICK_GAP = 8;      // ticks, so one swing is one kick
const NAP = 15;          // how often a resting ball checks that its floor is still there

export class Ball {
  constructor(x, y, size = 12) {
    this.x = x; this.y = y; this.w = this.h = size;
    this.vx = 0; this.vy = 0; this.spin = 0;
    this.turn = 0;         // drawn rotation
    this.volley = 0;       // kicks since it last touched a floor, after the first
    this.aloft = false;    // kicked and not yet landed
    this.onGround = false;
    this.resting = false;
    this.sinceKick = KICK_GAP; this.nap = 0;
  }
  get speed() { return Math.hypot(this.vx, this.vy); }

  /** Send it off at `ang` radians. spin runs -1..1 and bends the flight. Returns false if it was only just kicked. */
  kick(ang, power, spin = 0) {
    if (this.sinceKick < KICK_GAP) return false;
    this.volley = this.aloft ? Math.min(MAX_VOLLEY, this.volley + 1) : 0;
    const p = Math.min(TOP_SPEED, power);
    this.vx = Math.cos(ang) * p; this.vy = Math.sin(ang) * p;
    this.spin = Math.max(-1, Math.min(1, spin));
    this.aloft = true; this.onGround = false; this.resting = false; this.sinceKick = 0;
    return true;
  }

  damage() { return Math.round(3 * this.speed * (1 + 0.25 * this.volley)); }

  /** Come back off a creature with a little hop, high enough to be volleyed. */
  bounceOff(body) {
    const away = Math.sign(this.x + this.w / 2 - (body.x + body.w / 2)) || -Math.sign(this.vx) || 1;
    this.vx = away * Math.max(1.5, Math.abs(this.vx) * BOUNCE);
    this.vy = Math.min(-2.5, -Math.abs(this.vy) * BOUNCE);
    this.resting = false; this.onGround = false;
  }

  /** One tick. Returns the speed of the hardest knock against terrain, 0 if none. */
  step(world) {
    if (this.resting) {
      if (++this.nap % NAP) return 0;
      if (this.settled(world)) return 0;
      this.resting = false;
    }
    this.sinceKick++;
    if (hitsSolid(world, this.x, this.y, this.w, this.h)) { // someone built on it: work upward until free
      this.vx = this.vy = 0; this.y -= 4;
      return 0;
    }
    const wet = this.submerged(world), pull = CURL * this.spin, vx = this.vx;
    this.vx -= pull * this.vy;
    this.vy += pull * vx + GRAVITY - LIFT * wet;
    if (wet) { this.vx *= DRAG; this.vy *= DRAG; }
    this.spin *= FRICTION;
    const over = this.speed / TOP_SPEED;
    if (over > 1) { this.vx /= over; this.vy /= over; }

    this.onGround = false;
    let knock = 0;
    const n = Math.max(1, Math.ceil(this.speed / 6));
    for (let i = 0; i < n; i++) knock = Math.max(knock, this.slideX(world, this.vx / n), this.slideY(world, this.vy / n));

    if (this.onGround) { this.vx *= FRICTION; this.aloft = false; this.volley = 0; }
    this.turn += this.vx / (this.w / 2);
    if (this.speed < 0.08 && this.settled(world)) {
      this.vx = this.vy = this.spin = 0;
      this.resting = true; this.aloft = false; this.volley = 0; this.sinceKick = KICK_GAP; this.nap = 0;
    }
    return knock;
  }

  // ---- internals
  slideX(world, dx) {
    if (!dx) return 0;
    const nx = this.x + dx;
    if (!hitsSolid(world, nx, this.y, this.w, this.h)) { this.x = nx; return 0; }
    this.x = dx > 0 ? Math.floor((nx + this.w - 0.01) / TS) * TS - this.w : Math.floor(nx / TS) * TS + TS;
    const v = Math.abs(this.vx);
    this.vx *= -BOUNCE; this.spin *= BOUNCE;
    return v;
  }
  slideY(world, dy) {
    if (!dy) return 0;
    const ny = this.y + dy, v = Math.abs(this.vy);
    if (dy > 0) {
      // Walkways and tabletops hold the ball too, but only when it crosses their top edge going down.
      const edge = Math.ceil((this.y + this.h - 0.01) / TS) * TS;
      const lands = edge <= ny + this.h && standing({ x: this.x, y: edge - this.h, w: this.w, h: this.h }, world);
      if (!lands) { this.y = ny; return 0; }
      this.y = edge - this.h; this.onGround = true;
      this.vy = v * BOUNCE < 0.6 ? 0 : -v * BOUNCE;
    } else {
      if (!hitsSolid(world, this.x, ny, this.w, this.h)) { this.y = ny; return 0; }
      this.y = Math.floor(ny / TS) * TS + TS;
      this.vy = v * BOUNCE;
    }
    this.spin *= BOUNCE;
    return v;
  }
  /** How much of the ball is under liquid, 0..1, measured down its middle. */
  submerged(world) {
    const tx = Math.floor((this.x + this.w / 2) / TS), foot = this.y + this.h;
    let deep = 0;
    for (let ty = Math.floor(this.y / TS); ty * TS < foot; ty++) {
      const base = (ty + 1) * TS, top = base - (world.liquid(tx, ty) / 255) * TS;
      deep += Math.max(0, Math.min(foot, base) - Math.max(this.y, top));
    }
    return deep / this.h;
  }
  settled(world) {
    if (hitsSolid(world, this.x, this.y, this.w, this.h)) return false;
    const pull = GRAVITY - LIFT * this.submerged(world);
    return Math.abs(pull) < 0.04 || (pull > 0 && standing(this, world));
  }

  toJSON() {
    const { x, y, vx, vy, spin, volley, aloft, w } = this;
    return { x, y, vx, vy, spin, volley, aloft, size: w };
  }
  static from(j) {
    const { x, y, size, ...rest } = j;
    return Object.assign(new Ball(x, y, size), rest);
  }
}
