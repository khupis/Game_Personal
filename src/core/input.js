// Keyboard, mouse and touch, reduced to one shape the game reads each tick.
export const KEYS = {
  left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'], up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'], jump: ['Space', 'KeyW', 'ArrowUp'],
  guard: ['ShiftLeft', 'ShiftRight'], flare: ['KeyQ'], hook: ['KeyF'], heal: ['KeyH'], bag: ['KeyE', 'Tab'], map: ['KeyM'], ledger: ['KeyJ'], smart: ['KeyC'], offer: ['KeyG'], praise: ['KeyR'], scold: ['KeyT'],
};
export class Input {
  constructor(canvas) {
    this.down = new Set(); this.hit = new Set(); this.mx = innerWidth / 2; this.my = innerHeight / 2; this.use = false; this.useHit = false; this.alt = false; this.altHit = false; this.wheel = 0;
    this.touch = false; this.stick = { x: 0, y: 0 }; this.aim = null; this.virtual = new Set(); this.vHit = new Set(); this.pad = false;
    addEventListener('keydown', (e) => {
      if (e.target.matches?.('input,textarea') || document.body.classList.contains('panel')) return; // panels do their own keys
      if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
      if (!e.repeat) this.hit.add(e.code);
      this.down.add(e.code);
    });
    addEventListener('keyup', (e) => this.down.delete(e.code));
    addEventListener('blur', () => { this.down.clear(); this.use = this.alt = false; });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch') return;
      this.setPad(false); this.mx = e.clientX; this.my = e.clientY;
      if (e.button === 0) { this.use = true; this.useHit = true; } if (e.button === 2) { this.alt = true; this.altHit = true; }
    });
    addEventListener('pointermove', (e) => { if (e.pointerType !== 'touch') { this.mx = e.clientX; this.my = e.clientY; } });
    addEventListener('pointerup', (e) => { if (e.pointerType === 'touch') return; if (e.button === 0) this.use = false; if (e.button === 2) this.alt = false; });
    canvas.addEventListener('wheel', (e) => { this.wheel += Math.sign(e.deltaY); e.preventDefault(); }, { passive: false });
  }
  setPad(on) { if (this.pad !== on) { this.pad = on; document.body.classList.toggle('touch', on); } }
  is(a) { return KEYS[a].some((k) => this.down.has(k)) || this.virtual.has(a); }
  was(a) { return KEYS[a].some((k) => this.hit.has(k)) || this.vHit.has(a); }
  digit() { for (let i = 0; i < 10; i++) if (this.hit.has('Digit' + ((i + 1) % 10))) return i; return -1; }
  end() { this.hit.clear(); this.vHit.clear(); this.useHit = this.altHit = false; this.wheel = 0; }
}
