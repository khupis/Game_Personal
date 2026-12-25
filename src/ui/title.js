// The front page: a small night scene, then the few choices that matter.
import { T } from '../data/tiles.js';
import { SIZES } from '../world/world.js';
import { MODES } from '../game/game.js';
import { Sky, skyState } from '../render/sky.js';
import { objectArt } from '../render/objectart.js';
import { creatureArt, lamplingSheet } from '../render/creatureart.js';
import { hash2, hashString } from '../core/rng.js';
import { listSaves, deleteSave, store } from '../systems/save.js';
import { PEOPLE } from '../data/people.js';
import { h, helpText } from './ui.js';

const FIRST = ['Tallow', 'Low', 'Ember', 'Salt', 'Lantern', 'Hollow', 'Moth', 'Cinder', 'Wick', 'Far', 'Rime', 'Gutter'], LAST = ['mere', ' Reach', 'fold', ' Hollow', 'stead', ' Rest', 'wold', ' End', 'field', 'march'];
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const ago = (t) => { const m = (Date.now() - t) / 60000; return m < 2 ? 'just now' : m < 60 ? `${Math.round(m)} minutes ago` : m < 2880 ? `${Math.round(m / 60)} hours ago` : `${Math.round(m / 1440)} days ago`; };
const awake = (m) => (m < 1.5 ? 'a minute' : m < 60 ? `${Math.round(m)} minutes` : `${Math.floor(m / 60)}h ${Math.round(m % 60)}m`);

export class Title {
  constructor(app, root) {
    this.app = app; this.canvas = h('canvas'); this.front = h('div.front'); this.el = h('div.title', this.canvas, this.front); this.making = null; this.tick = 0; this.shown = false; this.saves = [];
    root.insertBefore(this.el, root.children[1] || null); // above the HUD, below the boards
    this.sky = new Sky(4242); this.sky.sun = (g, W, H, game) => Sky.prototype.sun.call(this.sky, g, W, H, { ...game, time: 0.6 }); // the moon would sit behind the name
    this.world = { w: 4000, surface: new Int16Array(4000), biomeAt: () => ({ key: 'fern' }) };
    this.hero = lamplingSheet({ lamp: 'storm', coat: 'cloth', scarf: 'teal' }, {})[0]; this.dreg = lamplingSheet(PEOPLE.dreg.look, {})[0];
  }
  async show(view = 'home') { this.shown = true; this.el.hidden = false; this.progressEnd(); this.saves = await listSaves(); this.view(view); }
  hide() { this.shown = false; this.el.hidden = true; }
  view(name) {
    if (name === 'worlds' && !this.saves.length) name = 'home';
    this.el.classList.toggle('busy', name !== 'home');
    this.front.replaceChildren(...this[name]().filter(Boolean));
  }
  home() {
    const last = this.saves[0], go = (v) => () => this.view(v);
    return [h('h1.logo', 'Wickfall'), h('p.pitch', 'The sun came down in four pieces. You have a lantern for a head and a long way to dig.'),
      h('div.menu', last && h('button.btn.hot', { onclick: () => this.app.play(last.id) }, `Continue ${last.name}`), h('button.btn' + (last ? '' : '.hot'), { onclick: go('fresh') }, 'New world'), this.saves.length > 0 && h('button.btn', { onclick: go('worlds') }, 'Worlds')),
      h('div.foot', h('button', { onclick: go('help') }, 'How to play'), h('button', { onclick: () => this.app.ui.open('settings') }, 'Settings and save codes')),
      !store.ok && h('p.pitch.sm', 'This browser is not keeping saves here. Copy a save code before you leave.')];
  }
  back(label = 'Back') { return h('button.btn', { onclick: () => this.view('home') }, label); }
  /** What you press sits under the scrolling part, so it is always in sight. */
  box(title, buttons, ...kids) { return [h('div.board', h('div.head', h('h2', title)), h('div.scroll', kids), h('div.row.under', buttons))]; }
  fresh() {
    const st = (this.st = this.st || { size: 'small', mode: 'lantern' }), name = h('input.find', { value: pick(FIRST) + pick(LAST), maxLength: 24, 'aria-label': 'Name' }), seed = h('input.find', { placeholder: 'Leave empty for luck', maxLength: 40, 'aria-label': 'Seed' });
    const about = h('p.dim.sm', { style: { marginTop: '4px' } }), picks = (key, all, text) => { const list = Object.entries(all).map(([k, o]) => h('button.pick', { onclick: () => { st[key] = k; mark(); } }, o.name || o.label)), mark = () => { Object.keys(all).forEach((k, i) => list[i].classList.toggle('on', st[key] === k)); if (text) about.textContent = all[st[key]].text; }; mark(); return h('div.picks', list); };
    const go = () => { const s = seed.value.trim(); this.app.create({ name: name.value.trim() || 'Wickfall', seed: s ? (/^\d{1,9}$/.test(s) ? +s : hashString(s)) : Math.floor(Math.random() * 1e9), size: st.size, mode: st.mode }); };
    return this.box('New world', [h('button.btn.hot', { onclick: go }, 'Wake up'), this.back()], h('div.fields', h('div.field', h('div.lab', 'Name'), name), h('div.field', h('div.lab', 'Seed'), seed), h('div.field', h('div.lab', 'Mood'), picks('mode', MODES, true), about), h('div.field', h('div.lab', 'Size'), picks('size', SIZES))));
  }
  worlds() {
    const row = (s) => {
      const bin = h('button.btn', { onclick: async () => { if (!bin.sure) { bin.sure = true; bin.textContent = 'Really?'; bin.classList.add('bad'); return; } await deleteSave(s.id); this.saves = await listSaves(); this.view('worlds'); } }, 'Delete');
      return h('div.line', h('div.grow', h('div.name', s.name), h('div.sub', `Day ${s.day}, ${s.shards} of 4 shards, ${awake(s.minutes)}. Played ${ago(s.played)}.`)), bin, h('button.btn.hot', { onclick: () => this.app.play(s.id) }, 'Play'));
    };
    return this.box('Worlds', this.back(), this.saves.map(row));
  }
  help() { return this.box('How to play', this.back(), helpText(this.app.input.pad), h('p.dim', { style: { margin: '12px 0' } }, 'The Dark watches how you dodge and aims at where you usually go. Change your mind now and then.')); }

  /** A candle that burns down while the world is made. */
  progress(p, label) {
    if (!this.making) {
      const q = (this.making = { body: h('div.body', h('div.fire')), say: h('p') });
      q.el = h('div.making', h('div', h('div.candle', h('div.ghost', { style: { height: 'calc(100% - 38px)' } }), q.body, h('div.dish')), q.say));
      this.front.replaceChildren(); this.el.append(q.el);
    }
    this.making.body.style.height = `calc((100% - 38px) * ${Math.max(0.03, 1 - p)})`; this.making.say.textContent = label;
  }
  progressEnd() { this.making?.el.remove(); this.making = null; }

  frame() {
    if (!this.shown || this.making || this.tick++ % 2) return;
    const dpr = Math.min(devicePixelRatio || 1, 3), W = innerWidth * dpr, H = innerHeight * dpr, z = Math.max(2, Math.round(Math.min(W / 300, H / 200))), w = Math.ceil(W / z), ht = Math.ceil(H / z), c = this.canvas, tall = ht > w;
    if (c.width !== w || c.height !== ht) { c.width = w; c.height = ht; }
    const g = c.getContext('2d'), t = this.tick; g.imageSmoothingEnabled = false;
    const floor = Math.round(ht * (tall ? 0.5 : 0.8)), cam = { x: 9000 + t * 0.06, y: -floor };
    const time = 0.635, fake = { sky: skyState(time, 0, 0), time, tick: t, hush: 0, shards: () => 0, world: this.world };
    this.sky.draw(g, w, ht, cam, fake);
    // the hill in front, with a grass edge
    const top = (x) => floor + Math.round(Math.sin(x * 0.021 + 1) * 5 + Math.sin(x * 0.06) * 2);
    const lx = Math.round(w * (tall ? 0.5 : 0.7)) - 40, base = top(lx + 40), art = objectArt[T.great_lamp];
    for (let x = 0; x < w; x++) {
      const y = top(x), lit = 1 - Math.min(1, Math.abs(x - lx - 40) / 130);
      g.fillStyle = '#1a1024'; g.fillRect(x, y, 1, ht - y); g.fillStyle = lit > 0.6 ? '#8a7a3c' : lit > 0.25 ? '#4d5a3a' : '#2b3a38'; g.fillRect(x, y - (hash2(x, 3) > 0.6 ? 2 : 1), 1, 3);
      if (lit > 0.1) { g.fillStyle = `rgba(200,120,60,${lit * 0.28})`; g.fillRect(x, y + 2, 1, 5 + ((hash2(x, 9) * 6) | 0)); }
    }
    const glow = (x, y, r, a) => { const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, `rgba(255,196,104,${a})`); q.addColorStop(0.4, `rgba(255,176,90,${a * 0.42})`); q.addColorStop(0.72, `rgba(255,160,80,${a * 0.11})`); q.addColorStop(1, 'rgba(255,150,70,0)'); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); };
    const f = 0.9 + Math.sin(t * 0.09) * 0.05 + Math.sin(t * 0.23) * 0.04; g.globalCompositeOperation = 'lighter'; glow(lx + 40, base - 76, 130, 0.42 * f); g.globalCompositeOperation = 'source-over';
    g.drawImage(Array.isArray(art) ? art[0] : art, lx, base - 110);
    const hx = lx - 34, dx = lx + 86; g.drawImage(this.hero, hx, top(hx + 16) - 41); g.save(); g.translate(dx + 32, top(dx + 16) - 41); g.scale(-1, 1); g.drawImage(this.dreg, 0, 0); g.restore();
    g.globalCompositeOperation = 'lighter'; glow(lx + 40, base - 74, 34, 0.7 * f); glow(hx + 16, top(hx + 16) - 30, 22, 0.4); glow(dx + 16, top(dx + 16) - 30, 20, 0.35); g.globalCompositeOperation = 'source-over';
    const moth = creatureArt.lampmoth;
    for (let i = 0; i < 3; i++) { const a = t * (0.016 + i * 0.004) + i * 2.2, x = lx + 40 + Math.cos(a) * (46 + i * 14), y = base - 84 + Math.sin(a * 1.7) * 20; g.drawImage(moth.frames[(t >> 2) % moth.frames.length], (x - moth.w / 2) | 0, (y - moth.h / 2) | 0); }
  }
}
