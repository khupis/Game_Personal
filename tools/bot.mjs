// Simulated players. A bot sees roughly what a person sees and presses the same buttons.
import { cx, cy } from '../src/entities/physics.js';
import { ITEMS } from '../src/data/items.js';

export const SKILLS = {
  new: { react: 20, roll: 0.12, vary: 0.15, watch: 0.1, heal: 0.3, press: 0.55 },
  steady: { react: 13, roll: 0.35, vary: 0.45, watch: 0.45, heal: 0.42, press: 0.75 },
  sharp: { react: 8, roll: 0.7, vary: 0.8, watch: 0.85, heal: 0.5, press: 0.9 },
};
const MOVES = ['away', 'up', 'toward', 'guard', 'stay'];

export class Bot {
  constructor(skill, rand = Math.random) { this.k = SKILLS[skill] || skill; this.rand = rand; this.plan = null; this.habit = 'away'; this.t = 0; }
  slotOf(g, kinds) { return g.player.slots.findIndex((s, i) => i < 10 && s && kinds.includes(ITEMS[s.id].weapon?.kind) && ITEMS[s.id].type === 'weapon'); }
  io(g) {
    const p = g.player, k = this.k, r = this.rand, io = { x: 0, aim: { x: cx(p) + 40, y: cy(p) }, slot: -1 };
    this.t++;
    if (p.dead) return io;
    const foes = g.enemies.filter((e) => !e.dead && !e.leaving), foe = foes.sort((a, b) => Math.hypot(cx(a) - cx(p), cy(a) - cy(p)) - Math.hypot(cx(b) - cx(p), cy(b) - cy(p)))[0];
    if (!foe) return io;
    const boss = g.boss, mark = foe.d.part || !boss || Math.hypot(cx(foe) - cx(p), cy(foe) - cy(p)) < 70 ? foe : boss;
    const dx = cx(mark) - cx(p), dy = cy(mark) - cy(p), dist = Math.hypot(dx, dy) - mark.w / 2;
    io.aim = { x: cx(mark), y: cy(mark) };
    // answer a wind-up once it has been noticed
    const wind = foes.find((e) => e.wind && !e.wind.silent && Math.hypot(cx(e) - cx(p), cy(e) - cy(p)) < 300);
    if (wind && (!this.plan || this.plan.w !== wind.wind)) {
      let move = r() < k.vary ? MOVES[Math.floor(r() * MOVES.length)] : this.habit;
      if (r() < k.watch) { const top = wind.wind.pred.top, open = MOVES.filter((m) => m !== top && m !== 'stay'); move = open[Math.floor(r() * open.length)]; }
      this.plan = { w: wind.wind, e: wind, move, at: this.t + k.react, until: this.t + wind.wind.left + 30, roll: r() < k.roll };
    }
    const pl = this.plan;
    if (pl && this.t > pl.until) this.plan = null;
    const side = Math.sign(cx(pl?.e || mark) - cx(p)) || 1;
    if (pl && this.t >= pl.at) {
      if (pl.move === 'toward') io.x = side; else if (pl.move === 'away') io.x = -side; else if (pl.move === 'up') { io.jump = true; io.jumpHit = p.onGround; } else if (pl.move === 'guard') { io.guard = true; }
    } else {
      const melee = this.slotOf(g, ['swing', 'thrust']), far = this.slotOf(g, ['shoot', 'cast']), reach = melee >= 0 ? ITEMS[p.slots[melee].id].weapon.reach : 30;
      if (dist < reach + 4 || far < 0) { io.slot = melee; if (dist > reach - 6) io.x = Math.sign(dx); else if (dist < 6) io.x = -Math.sign(dx) * 0.6; } else { io.slot = far; io.x = Math.abs(dx) > 170 ? Math.sign(dx) : Math.abs(dx) < 60 ? -Math.sign(dx) : 0; }
      if (dy < -50 && dist < 110 && p.onGround && r() < 0.06) { io.jump = true; io.jumpHit = true; }
      io.use = r() < k.press; io.useHit = io.use;
    }
    // step out of the lines the Index draws, once they have been on screen long enough to notice
    const bar = (g.boss?.bars || []).find((b) => b.t > k.react && b.t < 46 && (b.v ? Math.abs(cx(p) - b.x) : Math.abs(cy(p) - b.y)) < 30);
    if (bar && r() < 0.35 + k.watch * 0.6) { if (bar.v) io.x = Math.sign(cx(p) - bar.x) || 1; else { io.jump = true; io.jumpHit = p.onGround; } }
    // roll what is about to touch us
    const near = g.shots.find((s) => s.bad && Math.hypot(s.x - cx(p), s.y - cy(p)) < 34) || foes.find((e) => e.state === 'act' && Math.hypot(e.vx, e.vy) > 3 && Math.hypot(cx(e) - cx(p), cy(e) - cy(p)) < e.w / 2 + 34);
    if (near && !this.guardT && r() < k.roll * 0.5) this.guardT = 7;
    if (this.guardT) { this.guardT--; io.guard = true; io.use = false; }
    if (p.wax < p.waxMax * k.heal && !p.buffs.queasy) io.heal = true;
    if (p.flame > 60 && foe.d.dark && dist < 70 && r() < 0.03) this.flare = 3;
    if (this.flare) { this.flare--; io.flare = this.flare > 0; }
    return io;
  }
}
