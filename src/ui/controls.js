// Turns keys, mouse and fingers into the one io object the game reads each tick.
//
// Touch: the lower left of the screen is a floating stick. Anywhere else, a quick tap interacts,
// a drag aims and uses what is in hand, and a held finger digs or places on the exact spot under it.
import { cx, cy } from '../entities/physics.js';

const DEAD = 0.22, STICK = 46, SLOP = 13, TAP = 230, NEAR = 26, FAR = 92;

export class Controls {
  constructor(input, renderer, canvas) {
    this.in = input; this.r = renderer; this.canvas = canvas;
    this.stick = null; this.aim = null; this.tap = null; this.slot = -1; this.usedBefore = false;
    this.last = { x: 1, y: 0 };
    this.onStick = null; // the HUD draws the stick
    canvas.addEventListener('pointerdown', (e) => this.start(e));
    addEventListener('pointermove', (e) => this.moved(e));
    addEventListener('pointerup', (e) => this.lift(e));
    addEventListener('pointercancel', (e) => this.lift(e, true));
    canvas.style.touchAction = 'none';
  }
  /** Drop every held finger, as when a panel opens over the game. */
  reset() {
    this.stick = this.aim = this.tap = null; this.slot = -1;
    const n = this.in; n.down.clear(); n.virtual.clear(); n.end(); n.use = n.alt = false; n.stick.x = n.stick.y = 0;
    this.onStick?.(null);
  }
  start(e) {
    if (e.pointerType !== 'touch') return;
    e.preventDefault(); this.in.setPad(true);
    const left = e.clientX < innerWidth * 0.42 && e.clientY > innerHeight * 0.34;
    const f = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, t: performance.now(), far: false };
    if (left && !this.stick) { this.stick = f; this.onStick?.(f); } else if (!this.aim) { f.mode = 'wait'; this.aim = f; }
  }
  moved(e) {
    const s = this.stick, a = this.aim;
    if (s && e.pointerId === s.id) {
      s.x = e.clientX; s.y = e.clientY;
      let dx = s.x - s.x0, dy = s.y - s.y0; const d = Math.hypot(dx, dy);
      if (d > SLOP * 0.6) s.far = true;
      if (d > STICK * 1.5) { s.x0 += dx * (1 - (STICK * 1.5) / d); s.y0 += dy * (1 - (STICK * 1.5) / d); dx = s.x - s.x0; dy = s.y - s.y0; } // the stick follows a long drag
      const k = Math.max(1, Math.hypot(dx, dy) / STICK);
      this.in.stick.x = dx / STICK / k; this.in.stick.y = dy / STICK / k;
      this.onStick?.(s);
    } else if (a && e.pointerId === a.id) {
      a.x = e.clientX; a.y = e.clientY;
      if (a.mode === 'wait' && Math.hypot(a.x - a.x0, a.y - a.y0) > SLOP) a.mode = 'drag';
    }
  }
  lift(e, cancelled) {
    for (const k of ['stick', 'aim']) {
      const f = this[k];
      if (!f || f.id !== e.pointerId) continue;
      const quick = performance.now() - f.t < TAP && !f.far && (k === 'stick' || f.mode === 'wait');
      if (quick && !cancelled) this.tap = this.r.toWorld(f.x, f.y);
      this[k] = null;
      if (k === 'stick') { this.in.stick.x = this.in.stick.y = 0; this.onStick?.(null); }
    }
  }
  /** Wire up an on-screen button. Held buttons act like a key; tapped ones fire once. */
  button(el, action) {
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault(); e.stopPropagation();
      if (e.pointerType === 'touch') this.in.setPad(true);
      el.setPointerCapture?.(e.pointerId); el.classList.add('down');
      this.in.virtual.add(action); this.in.vHit.add(action);
    });
    const up = () => { el.classList.remove('down'); this.in.virtual.delete(action); };
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(n, up);
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  read(game) {
    const n = this.in, p = game.player, a = this.aim, st = n.stick;
    let x = (n.is('right') ? 1 : 0) - (n.is('left') ? 1 : 0), use = n.use, aim;
    if (!x && Math.abs(st.x) > DEAD) x = Math.sign(st.x) * Math.min(1, (Math.abs(st.x) - DEAD) / 0.5);
    const flick = this.stick && st.y < -0.82, flickHit = flick && !this.flicked; this.flicked = flick; // stick pushed right up also jumps
    if (a && a.mode === 'wait' && performance.now() - a.t > TAP) a.mode = 'hold';
    if (a && a.mode === 'hold') { aim = this.r.toWorld(a.x, a.y); use = true; }
    else if (a && a.mode === 'drag') {
      const dx = a.x - a.x0, dy = a.y - a.y0, d = Math.hypot(dx, dy) || 1, k = Math.min(1, d / 78);
      if (d > 6) this.last = { x: dx / d, y: dy / d };
      aim = { x: cx(p) + this.last.x * (NEAR + k * (FAR - NEAR)), y: cy(p) + this.last.y * (NEAR + k * (FAR - NEAR)) };
      use = d > 9;
    } else if (n.pad) aim = { x: cx(p) + p.dir * 60, y: cy(p) };
    else aim = this.r.toWorld(n.mx, n.my);
    const io = {
      x, down: n.is('down') || st.y > 0.7, jump: n.is('jump') || flick, jumpHit: n.was('jump') || flickHit,
      guard: n.is('guard'), guardHit: n.was('guard'), use, useHit: n.useHit || (use && !this.usedBefore),
      alt: n.alt, altHit: n.altHit, aim, tap: this.tap || (n.altHit ? aim : null),
      flare: n.is('flare'), offer: n.was('offer'), hook: n.was('hook'), heal: n.was('heal'), praise: n.was('praise'), scold: n.was('scold'),
      slot: this.slot >= 0 ? this.slot : n.digit(), wheel: Math.sign(n.wheel), touch: n.pad,
      exact: !!a && a.mode === 'hold', // the finger is on the very tile it means
    };
    this.usedBefore = use; this.tap = null; this.slot = -1;
    n.end();
    return io;
  }
}
