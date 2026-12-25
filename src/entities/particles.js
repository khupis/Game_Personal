// Particles and floating numbers.
export class Particles {
  constructor() { this.list = []; this.texts = []; this.max = 700; }
  add(x, y, vx, vy, life, color, o = {}) {
    if (this.list.length >= this.max) this.list.splice(0, 40);
    this.list.push({ x, y, vx, vy, life, t: 0, color, size: o.size || 1, g: o.g ?? 0.12, glow: !!o.glow, drag: o.drag ?? 0.98, solid: !!o.solid });
  }
  burst(x, y, n, colors, o = {}) {
    const sp = o.speed || 2;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = sp * (0.3 + Math.random() * 0.7);
      this.add(x + (Math.random() - 0.5) * (o.spread || 4), y + (Math.random() - 0.5) * (o.spread || 4), Math.cos(a) * v, Math.sin(a) * v - (o.up || 0), (o.life || 30) * (0.6 + Math.random() * 0.7), colors[(Math.random() * colors.length) | 0], { ...o, size: o.size || (Math.random() < 0.3 ? 2 : 1) });
    }
  }
  text(x, y, s, color = '#fff', big = false) {
    if (this.texts.length > 60) this.texts.shift();
    this.texts.push({ x: x + (Math.random() - 0.5) * 8, y, s: String(s), color, big, t: 0, vy: -1.5 });
  }
  update(world) {
    let k = 0;
    for (const p of this.list) {
      p.t++;
      if (p.t >= p.life) continue;
      p.vx *= p.drag; p.vy = p.vy * p.drag + p.g;
      p.x += p.vx; p.y += p.vy;
      if (p.solid && world.solid(Math.floor(p.x / 16), Math.floor(p.y / 16))) { p.x -= p.vx; p.y -= p.vy; p.vx *= 0.5; p.vy *= -0.3; }
      this.list[k++] = p;
    }
    this.list.length = k;
    k = 0;
    for (const q of this.texts) { q.t++; q.y += q.vy; q.vy *= 0.93; if (q.t < 52) this.texts[k++] = q; }
    this.texts.length = k;
  }
}
