// Starts everything, keeps time, and looks after saves.
import { Renderer } from './render/renderer.js';
import { buildTileArt } from './render/tileart.js';
import { buildObjectArt } from './render/objectart.js';
import { buildCreatureArt } from './render/creatureart.js';
import { buildIcons } from './render/icons.js';
import { CREATURES } from './data/creatures.js';
import { Input } from './core/input.js';
import { Audio } from './systems/audio.js';
import { generate } from './world/gen.js';
import { putSave, getSave, fromText, store } from './systems/save.js';
import { Game } from './game/game.js';
import { Controls } from './ui/controls.js';
import { UI } from './ui/ui.js';
import { Title } from './ui/title.js';

const STEP = 1000 / 60, CATCH_UP = 4, KEY = 'wickfall.settings';
const DEFAULTS = { sound: 0.7, music: 0.5, shake: true, assist: false, smart: true, bright: 0, zoom: 0 };
const newId = () => 'w' + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36);
const breathe = () => new Promise((r) => setTimeout(r, 0));

class App {
  constructor() {
    let kept = {}; try { kept = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { /* storage blocked */ }
    this.settings = { ...DEFAULTS }; for (const k in DEFAULTS) if (typeof kept[k] === typeof DEFAULTS[k]) this.settings[k] = kept[k];
    this.canvas = document.getElementById('view'); this.game = null; this.busy = false; this.saving = null; this.lag = 0; this.last = 0; this.n = 0; this.sinceSave = 0; this.trouble = 0;
  }
  async boot() {
    try { await Promise.race([Promise.all([document.fonts.load('400 16px Pixelify', 'a1'), document.fonts.load('600 16px Pixelify', 'a1')]), new Promise((r) => setTimeout(r, 1500))]); } catch { /* a fallback font will do */ }
    buildTileArt(); buildObjectArt(); buildCreatureArt(CREATURES); buildIcons();
    this.renderer = new Renderer(this.canvas); this.renderer.userZoom = this.settings.zoom;
    this.input = new Input(this.canvas); this.audio = new Audio(this.settings); this.controls = new Controls(this.input, this.renderer, this.canvas);
    if (matchMedia('(pointer: coarse)').matches) this.input.setPad(true);
    this.ui = new UI(this); this.title = new Title(this, this.ui.root);
    const wake = () => this.audio.start(); addEventListener('pointerdown', wake); addEventListener('keydown', wake);
    document.addEventListener('visibilitychange', () => { if (document.hidden) { this.save(); this.controls.reset(); } this.last = 0; });
    addEventListener('pagehide', () => this.save());
    document.addEventListener('gesturestart', (e) => e.preventDefault());
    requestAnimationFrame((t) => this.frame(t));
    await this.title.show();
  }
  set(key, value) {
    this.settings[key] = value;
    try { localStorage.setItem(KEY, JSON.stringify(this.settings)); } catch { /* kept for this visit only */ }
    if (key === 'sound' || key === 'music') this.audio.volume(); if (key === 'zoom') this.renderer.userZoom = value;
  }
  stored() { return store.ok; }
  fullscreen() {
    const no = () => this.ui.toast('This page is not allowed to do that here.');
    try { const p = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen({ navigationUI: 'hide' }); p?.catch?.(no); } catch { no(); }
  }

  // ------------------------------------------------------------ worlds
  async create({ name, seed, size, mode, keep = true }) {
    if (this.busy) return; this.busy = true;
    try {
      const it = generate(seed, size, name); let r, t = performance.now();
      this.title.progress(0, 'Striking a match'); await breathe();
      while (!(r = it.next()).done) if (performance.now() - t > 24) { this.title.progress(r.value[0], r.value[1]); await breathe(); t = performance.now(); }
      const game = Game.create({ world: r.value, settings: this.settings, audio: this.audio, mode }); if (keep) game.id = newId();
      this.begin(game); this.save();
    } catch (e) { console.error(e); await this.title.show(); this.ui.toast('The world came out wrong. Try another seed.'); } finally { this.busy = false; }
  }
  async play(id) {
    if (this.busy) return; this.busy = true;
    try {
      this.title.progress(0.5, 'Finding your place'); await breathe();
      const save = await getSave(id); if (!save) throw new Error('no such save');
      this.begin(Game.load(save, { settings: this.settings, audio: this.audio }));
    } catch (e) { console.error(e); await this.title.show(); this.ui.toast('That world would not open.'); } finally { this.busy = false; }
  }
  /** Throws a readable error when the code is no good. */
  async importCode(text) {
    const save = await fromText(text); await this.save();
    save.id = newId(); save.played = Date.now(); await putSave(save);
    this.leave(); this.title.shown = true; this.title.el.hidden = false; await this.play(save.id);
  }
  begin(game) {
    this.title.progressEnd(); this.title.hide(); this.game = game; this.lag = 0; this.last = 0; this.sinceSave = 0; this.trouble = 0;
    this.renderer.cx = undefined; this.renderer.setWorld(game.world); game.hooks.onDawn = () => this.save();
    this.ui.bind(game); game.whereAmI(); this.controls.reset();
  }
  /** A game without an id was only for trying things out, and is not kept. */
  async save() {
    const g = this.game; if (!g?.id) return;
    if (this.saving) return this.saving;
    this.sinceSave = 0;
    this.saving = (async () => { try { await putSave(g.toSave()); } catch (e) { console.error(e); this.ui.toast('That save did not take.'); } this.saving = null; })();
    return this.saving;
  }
  leave() { this.game = null; this.ui.bind(null); this.audio.mode = 'title'; }
  async quit() { await this.save(); this.leave(); await this.title.show(); }

  // ------------------------------------------------------------ time
  frame(t) {
    requestAnimationFrame((q) => this.frame(q));
    const dt = this.last ? Math.min(t - this.last, STEP * CATCH_UP) : STEP; this.last = t; this.n++;
    const g = this.game;
    if (!g) { this.title.frame(); return; }
    const c = this.canvas, was = c.width + c.height * 1e5; this.renderer.resize();
    try {
      if (!this.ui.pauses) {
        this.lag += dt; this.sinceSave += dt;
        while (this.lag >= STEP - 0.5 && !this.ui.pauses) { this.lag -= STEP; g.update(this.controls.read(g)); }
        this.lag = Math.max(0, Math.min(this.lag, STEP)); if (this.sinceSave > 60000) this.save();
      }
      if (!this.ui.pauses || this.n % 20 === 0 || was !== c.width + c.height * 1e5) g.frame(this.renderer); // a paused world needs few pictures
      this.ui.frame(g);
    } catch (e) { if (this.trouble++ < 5) console.error(e); if (this.trouble === 1) this.ui.toast('Something slipped. If it keeps happening, save and reload.'); }
  }
}
const app = new App();
// for tools/smoke.mjs, and for poking about in the console
app.boot().then(() => {
  window.wickfall = { app, ui: app.ui, get game() { return app.game; }, quick: ({ seed = 7, size = 'small', mode = 'lantern' } = {}) => app.create({ name: 'Quick', seed, size, mode, keep: false }) };
});
