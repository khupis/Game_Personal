// One running world. Everything here works without a browser; draw() is only called when there is one.
import { TS, ZONE_NAMES } from '../world/world.js';
import { T, TILES } from '../data/tiles.js';
import { ITEMS } from '../data/items.js';
import { CREATURES } from '../data/creatures.js';
import { RECIPES } from '../data/recipes.js';
import { Light } from '../world/light.js';
import { skyState } from '../render/sky.js';
import { Player } from '../entities/player.js';
import { Particles } from '../entities/particles.js';
import { Ball } from '../entities/ball.js';
import { stepShots } from '../entities/shots.js';
import { spawn, stepEnemies } from '../entities/ai.js';
import { drawBossOver } from '../entities/bosses.js';
import { move, overlap, hitsSolid, cx, cy } from '../entities/physics.js';
import { Read } from '../systems/read.js';
import { Mote } from '../systems/mote.js';
import { Offering } from '../systems/offering.js';
import { Wires } from '../systems/wires.js';
import { stationsNear, canMake } from '../systems/crafting.js';
import { packWorld, unpackWorld } from '../systems/save.js';
import * as combat from './combat.js';
import * as build from './build.js';
import * as people from './people.js';
import * as story from './story.js';
import { stepSpawner, swarm } from './spawner.js';
import { stepMinions } from './minions.js';
import { TUNE } from '../data/tune.js';

export const DAY = 60 * 60 * 12; // ticks in a day and a night together
export const MODES = {
  cosy: { key: 'cosy', name: 'Candlelight', text: 'Softer blows. You keep your glints.', dmg: 0.6, hp: 0.8 },
  lantern: { key: 'lantern', name: 'Lantern', text: 'The way it was meant.', dmg: 1, hp: 1 },
  storm: { key: 'storm', name: 'Storm', text: 'Harder and hungrier. The Dark learns faster.', dmg: 1.5, hp: 1.35 },
};
const SHARDS = ['shard_morning', 'shard_evening', 'shard_noon', 'shard_midnight'];
const TOKEN = { thornback: 'burr_effigy', snuffmother: 'black_candle', index: 'overdue_notice', kilnheart: 'kindling_key' };
const LAMPISH = new Set([T.candle, T.hang_lantern, T.fen_lamp, T.rime_lamp]);
const IDLE = { x: 0, down: false, jump: false, jumpHit: false, guard: false, guardHit: false, use: false, useHit: false, alt: false, altHit: false, tap: null, flare: false, offer: false, hook: false, heal: false, praise: false, scold: false, slot: -1, wheel: 0, touch: false };

export class Game {
  constructor(world, { settings, audio = null, mode = 'lantern' }) {
    this.world = world; this.settings = settings; this.audio = audio; this.mode = scaled(MODES[mode] || MODES.lantern);
    this.player = new Player(); this.people = []; this.drops = []; this.minions = []; this.enemies = []; this.shots = [];
    this.fx = new Particles(); this.light = new Light(); this.time = 0.04; this.day = 1; this.tick = 0; this.hush = 0; this.minutes = 0;
    this.flags = {}; this.stats = { misreads: 0, vaults: 0, deaths: 0, kills: {}, reads: 0 }; this.goals = {};
    this.read = new Read(mode === 'storm' ? 0.22 : undefined); this.mote = null; this.moteBody = null; this.offering = new Offering(); this.wires = new Wires(world); this.ball = null;
    this.bet = null; this.finale = null; this.ui = null; this.boss = null; this.death = null; this.zone = 'surface'; this.look = { x: 0, y: 0 };
    this.nightEye = 0.04; this.vignette = 0; this.flash = 0; this.ghosts = []; this.beams = []; this.bolts = []; this.changed = new Set(); this.rumble = 0;
    this.town = { x: world.spawn.x, y: world.spawn.y };
    this.hooks = { meetDreg: story.meetDreg, relight: build.relight, interact: build.interact, onDawn: null, onDeath: null };
    this.sky = skyState(this.time, 0, 0);
    world.onChange = (x, y) => { this.wires.touch(x, y); this.changed.add(world.idx(x, y)); };
  }
  static create({ world, settings, audio, mode }) {
    const g = new Game(world, { settings, audio, mode }), p = g.player;
    p.x = world.spawn.x * TS + 2; p.y = (world.spawn.y + 1) * TS - p.h; p.peak = p.y;
    for (const [id, n] of [['pine_pick', 1], ['pine_hatchet', 1], ['pine_cudgel', 1], ['candle', 12], ['mending_draught', 3]]) p.give(id, n);
    p.recalc(); people.startPeople(g); g.relight(world.spawn.x - 40, world.spawn.y - 30, 80, 60);
    return g;
  }
  static load(save, { settings, audio }) {
    const j = save.game, g = new Game(unpackWorld(save.world), { settings, audio, mode: j.mode });
    Object.assign(g, { time: j.time, day: j.day, tick: j.tick, minutes: j.minutes, flags: j.flags, goals: j.goals, id: save.id });
    Object.assign(g.stats, j.stats);
    g.player = Player.from(j.player); g.read = Read.from(j.read); g.mote = j.mote ? Mote.from(j.mote) : null; g.offering = Offering.from(j.offering); g.offering.owner = g.player;
    g.wires = Wires.from(j.wires, g.world); g.ball = j.ball ? Ball.from(j.ball) : null; g.world.shardsHome = g.shards();
    g.world.onChange = (x, y) => { g.wires.touch(x, y); g.changed.add(g.world.idx(x, y)); };
    g.drops = (j.drops || []).filter((d) => ITEMS[d.id]).map((d) => ({ ...d, w: 10, h: 10, vx: 0, vy: 0, seed: 0 }));
    people.loadPeople(g, j.people); story.loadStory(g, j.story); g.player.guard.reset();
    if (!(g.player.wax > 0)) { g.player.wax = Math.round(g.player.waxMax * 0.6); g.goHome(); }
    if (TOKEN[j.fighting]) g.gain(TOKEN[j.fighting]);
    const tx = Math.floor(g.player.x / TS), ty = Math.floor(g.player.y / TS); g.relight(tx - 40, ty - 30, 80, 60);
    return g;
  }
  toSave() {
    const p = this.player, { id, time, day, tick, minutes, flags, goals, stats } = this;
    return { id, played: Date.now(), world: packWorld(this.world), game: JSON.parse(JSON.stringify({
      time, day, tick, minutes, flags, goals, stats, mode: this.mode.key, shards: this.shards(), player: p, read: this.read, mote: this.mote, offering: this.offering, wires: this.wires, drops: this.drops.map(({ id, n, mod, x, y, t }) => ({ id, n, mod, x, y, t })), fighting: this.boss && !this.boss.dead && !this.boss.leaving ? this.boss.key : null, ball: this.ball, people: people.savePeople(this), story: story.storyJSON(this) })) };
  }

  // ------------------------------------------------------------ small services
  sfx(name) { this.audio?.play(name); }
  shake(n) { this.rumble = Math.max(this.rumble, n); }
  say(text) { this.ui?.toast(text); }
  moteSay(line, ticks = 200) { if (line) this.ui?.moteLine(line, ticks); this.lastMoteLine = line || this.lastMoteLine; }
  openPanel(name, data) { this.ui?.open(name, data); }
  shards() { let n = 0; for (let i = 0; i < 4; i++) if (this.flags['socket' + i]) n++; return n; }
  countLit() { return this.world.waylamps.filter((l) => l.lit).length; }
  townsfolk() { return this.people.filter((n) => n.key !== 'dreg').length; }
  strike(e, dmg, o) { return combat.strike(this, e, dmg, o); }
  hitPlayer(hit) { return combat.hitPlayer(this, hit); }
  wound(n, why) { combat.wound(this, n, why); }
  snuff(x, y, quiet) { return build.snuff(this, x, y, quiet); }
  explode(x, y, r, dmg) { return build.explode(this, x, y, r, dmg); }
  nearestEnemy(x, y, r) {
    let best = null, bd = r;
    for (const e of this.enemies) { if (e.dead || e.leaving) continue; const d = Math.hypot(cx(e) - x, cy(e) - y) - e.w / 3; if (d < bd) { bd = d; best = e; } }
    return best;
  }
  drop(id, n, x, y, mod) {
    if (n <= 0) return null;
    for (const d of this.drops) if (d.id === id && !mod && !d.mod && Math.abs(d.x - x) < 20 && Math.abs(d.y - y) < 20) { d.n += n; return d; }
    const d = { id, n, mod, x: x - 5, y: y - 5, w: 10, h: 10, vx: (Math.random() - 0.5) * 2.4, vy: -2 - Math.random(), t: 0, seed: (Math.random() * 100) | 0 };
    this.drops.push(d); if (this.drops.length > 220) { const i = this.drops.findIndex((q) => ITEMS[q.id].type !== 'key'); this.drops.splice(Math.max(0, i), 1); }
    return d;
  }
  /** Straight into the bag; whatever does not fit lands at the player's feet. */
  gain(id, n = 1, mod) {
    const left = this.player.give(id, n, mod);
    if (left) this.drop(id, left, cx(this.player), cy(this.player), mod);
    if (id === 'blast_jar') this.flags.gotBlast = true;
    return n - left;
  }

  // ------------------------------------------------------------ bag work
  stations() { const p = this.player; return stationsNear(this.world, Math.floor(cx(p) / TS), Math.floor(cy(p) / TS)); }
  craft(r, times = 1) {
    if (typeof r === 'number') r = RECIPES[r];
    const p = this.player, near = this.stations(); let made = 0;
    while (made < times && canMake(r, (id) => p.count(id), near)) { for (const id in r.need) p.take(id, r.need[id]); this.gain(r.out, r.n); made++; }
    if (made) { this.flags['made_' + r.out] = true; this.sfx('craft'); }
    return made;
  }
  equip(i) {
    const p = this.player, s = p.slots[i], it = s && ITEMS[s.id];
    if (!it) return false;
    if (it.type === 'armor') { const k = it.armor.slot; p.slots[i] = p.armor[k]; p.armor[k] = s; }
    else if (it.type === 'charm') {
      if (p.charms.some((c) => c && c.id === s.id)) { this.say('Wearing two of those does nothing extra.'); return false; }
      let k = p.charms.indexOf(null); if (k < 0) k = 0;
      p.slots[i] = p.charms[k]; p.charms[k] = s;
    } else if (it.type === 'hook') { p.slots[i] = p.hookItem; p.hookItem = s; }
    else return false;
    p.recalc(); this.sfx('click'); return true;
  }
  unequip(kind, i) {
    const p = this.player, s = kind === 'armor' ? p.armor[i] : kind === 'charm' ? p.charms[i] : p.hookItem;
    if (!s) return false;
    if (p.give(s.id, s.n, s.mod)) { this.say('No room in the bag.'); return false; }
    if (kind === 'armor') p.armor[i] = null; else if (kind === 'charm') p.charms[i] = null; else p.hookItem = null;
    p.recalc(); this.sfx('click'); return true;
  }
  useSlot(i) {
    const s = this.player.slots[i], t = s && ITEMS[s.id].type;
    return t === 'consumable' ? combat.consume(this, i) : this.equip(i);
  }

  // ------------------------------------------------------------ going places
  put(x, y) { const p = this.player; p.x = x; p.y = y; p.vx = p.vy = 0; p.hook = null; p.peak = y; p.inv = Math.max(p.inv, 60); this.minions.forEach((m) => { m.x = x; m.y = y; }); if (this.moteBody) { this.moteBody.x = x; this.moteBody.y = y - 10; } }
  goHome() {
    const p = this.player, w = this.world, b = p.bed;
    if (b && w.def(b.x, b.y).bed) this.put((b.x + 1) * TS, (b.y + 2) * TS - p.h); else { if (b) { p.bed = null; } this.put(w.spawn.x * TS + 2, (w.spawn.y + 1) * TS - p.h); }
    this.fx.burst(cx(p), cy(p), 24, ['#ffdf74', '#fff3c4'], { glow: true, speed: 2 });
  }
  travel(i) {
    const l = this.world.waylamps[i];
    if (!l || !l.lit) return false;
    if (this.boss) { this.say('Not while that is looking at you.'); return false; }
    this.put(l.x * TS + 10, (l.y + 4) * TS - this.player.h); this.sfx('flare');
    this.fx.burst(cx(this.player), cy(this.player), 30, ['#ffdf74', '#fff3c4'], { glow: true, speed: 2.4 });
    return true;
  }

  // ------------------------------------------------------------ bosses
  callBoss(key) {
    const p = this.player, up = this.world.zoneAt(cx(p) / TS, cy(p) / TS) === 'surface';
    if (this.boss) { this.say('One at a time.'); return false; }
    if (key === 'thornback' && !up) { this.say('He will not come down here for it.'); return false; }
    if (key === 'snuffmother' && (!up || !this.sky.night)) { this.say('It only burns on the surface, at night.'); return false; }
    return this.spawnBoss(key);
  }
  spawnBoss(key, x, y) {
    if (this.boss) return false;
    const p = this.player, side = Math.random() < 0.5 ? -1 : 1;
    if (x === undefined) {
      if (CREATURES[key].fly) { x = cx(p) + side * 120; y = p.y - 190; }
      else { const d = CREATURES[key]; x = Math.max(d.w, Math.min(this.world.w * TS - d.w, cx(p) + side * 230)); const tx = Math.floor(x / TS); y = Math.floor(p.y / TS) - 14; while (y < this.world.h && !this.world.solid(tx, y)) y++; while (y > 3 && hitsSolid(this.world, x - d.w / 2, y * TS - d.h, d.w, d.h)) y--; y *= TS; }
    }
    this.boss = spawn(this, key, x, y);
    this.sfx('roar'); this.shake(12); this.say(CREATURES[key].name + ' has noticed you.');
    if (this.mote) this.moteSay(this.mote.say('boss', Math.random));
    return true;
  }
  bossLeft(e) { if (this.boss === e) this.boss = null; }
  bossFell(e) {
    this.boss = null; this.say(e.d.name + ' is finished.');
    if (e.key === 'index' && !this.flags.solaceSeeded) { this.flags.solaceSeeded = true; build.seedSolace(this); this.say('Deep in the shale, something has started to shine.'); }
  }
  /** Set a carried shard into the Great Lamp. */
  setShard() {
    for (let i = 0; i < 4; i++) if (!this.flags['socket' + i] && this.player.count(SHARDS[i])) {
      this.player.take(SHARDS[i], 1); this.flags['socket' + i] = true; this.world.shardsHome = this.shards(); this.wires.dirty = true;
      this.sfx('shard'); this.shake(10); this.fx.burst((this.world.lampAt.x + 2.5) * TS, (this.world.lampAt.y + 3) * TS, 70, ['#ffdf74', '#fff3c4', ITEMS[SHARDS[i]].icon[1][3]], { speed: 4, glow: true, life: 70 });
      this.say(['', 'A quarter of the sun is home. The day already looks better.', 'Half a sun. The shadows have edges again.', 'Three quarters. You can feel your own face.', 'All of it.'][this.shards()]);
      if (this.shards() === 4) story.startFinale(this);
      return true;
    }
    return false;
  }

  // ------------------------------------------------------------ the Read reports back
  onRead(right) { this.stats.reads++; story.onRead(this, right); }
  misread(e, v) {
    this.stats.misreads++; this.sfx('goal');
    this.fx.text(cx(e), e.y - 14, 'MISREAD', '#d9c8ff', true);
    this.ghosts.push({ x: v.x, y: v.ghostY, dir: this.player.dir, t: 0 });
    if (this.mote) this.moteSay(this.mote.say('misread', Math.random));
  }

  // ------------------------------------------------------------ one tick
  update(io = IDLE) {
    io = { ...IDLE, ...io, aim: io.aim || { x: cx(this.player) + this.player.dir * 40, y: cy(this.player) } };
    const p = this.player, w = this.world;
    this.tick++; this.minutes += 1 / 3600; this.aim = io.aim; this.touch = io.touch; this.exact = io.exact;
    this.passTime();
    io = story.stepFinale(this, io) || { ...IDLE, aim: io.aim }; // also restarts a finale that was saved halfway
    if (io.slot >= 0) p.sel = io.slot; if (io.wheel) p.sel = (p.sel + io.wheel + 10) % 10;

    if (p.dead) this.melted(); else {
      if (io.guardHit) { const r = p.guard.press(this.tick); if (r.fresh && !r.saved) this.sfx('swing'); } else if (io.guard && !p.guard.held) p.guard.press(this.tick);
      if (!io.guard) p.guard.release();
      p.move(this, io); p.tend(this);
      if (io.tap) this.tapAt(io.tap); else if (io.altHit) this.tapAt(io.aim);
      if (io.hook) { if (p.hook) p.hook = null; else p.throwHook(this, io.aim); }
      if (io.heal) combat.healUp(this); if (io.offer) combat.offer(this);
      if (io.praise) story.praise(this); if (io.scold) story.scold(this);
    }
    combat.flameWork(this, io); combat.useHeld(this, io);
    this.stepBait();
    swarm(this); stepEnemies(this); stepMinions(this); stepShots(this); story.stepMote(this); combat.settleGuard(this);
    this.stepBall(); this.stepDrops(); people.stepPeople(this); build.stepWorld(this); this.stepWires();
    if (!this.finale) stepSpawner(this, this.viewW || 420, this.viewH || 260);
    story.stepVaults(this);
    if (this.boss && this.boss.dead) this.boss = null;
    if (this.tick % 30 === 0) { const done = story.checkGoals(this); if (done) { this.sfx('goal'); this.ui?.goal?.(done); } this.whereAmI(); }
    this.fx.update(w);
    this.vignette = Math.max(0, this.vignette - 0.02, p.wax < p.waxMax * 0.25 && !p.dead ? 0.16 + 0.08 * Math.sin(this.tick * 0.1) : 0); this.flash *= 0.86;
    this.ghosts = this.ghosts.filter((q) => ++q.t < 46); this.beams = this.beams.filter((q) => ++q.t < 6); this.bolts = this.bolts.filter((q) => ++q.t < 14);
    this.nightEye = (p.stat('owleye') ? 0.42 : 0.045) + (this.settings.bright || 0) * 0.12;
  }
  passTime() {
    const before = this.time;
    this.time += 1 / DAY;
    if (this.time >= 1) { this.time -= 1; this.day++; people.dawn(this); if (this.mote) this.moteSay(this.mote.say('dawn', Math.random)); this.hooks.onDawn?.(this); }
    if (before < 0.62 && this.time >= 0.62 && this.mote) this.moteSay(this.mote.say('night', Math.random));
    this.sky = skyState(this.time, this.shards(), this.hush);
  }
  melted() {
    const p = this.player;
    if (p.dead === 1) { this.ui?.open('death', this.death); this.hooks.onDeath?.(this); }
    if (++p.dead < 200) return;
    p.dead = 0; p.recalc(); p.wax = Math.round(p.waxMax * 0.6); p.flame = p.flameMax; p.breath = 1; p.guard.reset(); p.lastHurt = null; this.goHome(); p.inv = 150;
    this.enemies = this.enemies.filter((e) => e.boss || e.d.part || Math.hypot(cx(e) - cx(p), cy(e) - cy(p)) > 300);
    if (this.ui?.isOpen === 'death') this.ui.close();
  }
  tapAt(q) {
    const n = people.npcAt(this, q.x, q.y);
    if (n && Math.hypot(cx(n) - cx(this.player), cy(n) - cy(this.player)) < 90) { this.openPanel('talk', n); this.talking = n; return true; }
    if (this.ball && overlap({ x: q.x - 6, y: q.y - 6, w: 12, h: 12 }, this.ball, 6) && Math.hypot(this.ball.x - this.player.x, this.ball.y - this.player.y) < 80) { this.gain('cork_ball'); this.ball = null; this.sfx('pick'); return true; }
    return build.interact(this, Math.floor(q.x / TS), Math.floor(q.y / TS));
  }
  whereAmI() {
    const p = this.player, tx = Math.floor(cx(p) / TS), ty = Math.floor(cy(p) / TS), z = this.world.zoneAt(tx, ty), biome = this.world.biomeAt(tx);
    this.zone = z; this.zoneName = z === 'surface' ? biome.name : ZONE_NAMES[z];
    if (z === 'archive') this.flags.sawArchive = true; if (z === 'kiln') this.flags.sawKiln = true;
    if (this.audio) this.audio.mode = this.boss ? 'boss' : z === 'surface' ? (this.sky.night ? 'night' : biome.key) : z;
    this.reveal();
  }
  /** Anything bright enough to see goes on the map. */
  reveal() {
    const L = this.light, w = this.world;
    for (let j = 0; j < L.h; j++) for (let i = 0; i < L.w; i++) {
      const n = j * L.w + i; if (L.r[n] < 0.14 && L.g[n] < 0.14 && L.b[n] < 0.16) continue;
      const x = L.x + i, y = L.y + j; if (!w.inside(x, y)) continue;
      const k = w.idx(x, y); if (w.seen[k]) continue;
      w.seen[k] = 1; this.changed.add(k); if (w.tiles[k] === T.violane_ore) this.flags.seen_violane_ore = true;
    }
  }
  stepBait() {
    const o = this.offering, b = o.bait;
    if (b) { b.vy = Math.min(7, (b.vy || 0) + 0.3); move(b, this.world); }
    const r = o.step(this.tick, this.enemies, this.player);
    if (r?.type === 'take') { this.fx.text(cx(r.creature), r.creature.y - 10, 'IT TOOK IT', '#ffb45a'); this.sfx('eat'); }
  }
  stepBall() {
    const b = this.ball; if (!b) return;
    const knock = b.step(this.world); if (knock > 2.5) this.sfx('wood');
    if (b.speed > 2) for (const e of this.enemies) if (!e.dead && !e.hidden && overlap(b, e) && this.tick - (e.ballT2 || -99) > 16) { e.ballT2 = this.tick; this.strike(e, b.damage(), { cls: 'ball', kb: 3, dir: Math.sign(b.vx) || 1, crit: 0 }); if (b.volley) this.fx.text(cx(e), e.y - 16, 'VOLLEY ' + (b.volley + 1), '#8fd6c0'); b.bounceOff(e); }
  }
  stepDrops() {
    const p = this.player, R = p.stat('magnet') ? 170 : 46, keep = [];
    for (const d of this.drops) {
      d.t++; const dx = cx(p) - cx(d), dy = cy(p) - cy(d), dist = Math.hypot(dx, dy);
      if (!p.dead && d.t > 24 && dist < R && !d.full) {
        const v = Math.min(8, 2 + (R - dist) * 0.06); d.vx = (dx / dist) * v; d.vy = (dy / dist) * v; d.x += d.vx; d.y += d.vy;
        if (dist < 14) {
          const left = p.give(d.id, d.n, d.mod);
          if (left < d.n) { this.sfx(d.id === 'glint' ? 'coin' : 'pick'); this.ui?.picked?.(d.id, d.n - left, d.mod); if (d.id === 'blast_jar') this.flags.gotBlast = true; }
          if (!left) continue; d.n = left; d.full = 120;
        }
      } else { if (d.full) d.full--; if (!d.rest || d.t % 20 === 0) { d.vy = Math.min(7, d.vy + 0.25); d.vx *= d.onGround ? 0.7 : 0.99; move(d, this.world); d.rest = d.onGround && Math.abs(d.vx) < 0.1; } }
      if (d.t < 60 * 60 * 6 || ITEMS[d.id].type === 'key') keep.push(d);
    }
    this.drops = keep;
  }
  stepWires() {
    const w = this.world, things = () => [this.player, ...this.enemies, ...this.people, ...this.drops, ...(this.ball ? [this.ball] : [])];
    this.wires.step(this.tick, {
      rand: Math.random, battery: null,
      creatureNear: (x, y, r) => this.enemies.some((e) => !e.dead && Math.hypot(cx(e) / TS - x, cy(e) / TS - y) < r),
      lightAt: (x, y) => this.light.at(x, y),
      weightAt: (x, y) => things().some((e) => !e.dead && e.x < (x + 1) * TS && e.x + e.w > x * TS && Math.abs(e.y + e.h - (y + 1) * TS) < 5),
      visible: (x, y) => this.light.at(x, y) !== null,
    });
    for (const s of this.wires.strikes.splice(0)) {
      this.fx.burst(s.x * TS + 8, s.y * TS + 8, 16, ['#fff3c4', '#9fdcff'], { glow: true, speed: 3 }); this.sfx('zap');
      for (const e of this.enemies) if (e.d.dark && Math.hypot(cx(e) / TS - s.x, cy(e) / TS - s.y) < 9) { e.stun = Math.max(e.stun, e.boss ? 20 : 60); this.strike(e, 34, { cls: 'wire' }); }
    }
    for (const l of this.wires.lamps()) {
      if (l.kind === 'arc_lamp') { if (l.level > 0.3) this.flags.wired = true; continue; }
      if (l.level <= 0.1 || this.tick % Math.round(36 / l.level) !== 0) continue;
      const e = this.nearestEnemy(l.x * TS + 8, l.y * TS + 8, 200);
      if (e) { this.bolts.push({ pts: [{ x: l.x * TS + 8, y: l.y * TS + 4 }, { x: cx(e), y: cy(e) }], t: 6 }); this.strike(e, 16 + this.shards() * 10, { cls: 'wire', dir: Math.sign(cx(e) - l.x * TS) }); }
    }
    if (this.tick % 12 === 0 && w.liar) for (const i of this.wires.near) if (Math.random() < 0.1) this.fx.add((i % w.w) * TS + 8, ((i / w.w) | 0) * TS + 8, (Math.random() - 0.5) * 2, -1, 14, '#b97ee0', { glow: true });
  }

  // ------------------------------------------------------------ light
  relight(x0, y0, w, h) {
    const p = this.player, src = [], put = (x, y, c) => src.push({ x: x / TS, y: y / TS, c }), t = this.tick;
    if (!p.dead) {
      const k = 0.86 + 0.34 * (p.flame / p.flameMax) + (p.pourT ? 0.5 : 0) + 0.02 * Math.sin(t * 0.2);
      put(cx(p), p.y + 5, [0.92 * k, 0.76 * k, 0.52 * k]);
      const hl = p.held && ITEMS[p.held.id].holdLight; if (hl) put(cx(p) + p.dir * 8, cy(p), hl);
    }
    if (this.flash > 0.08) put(cx(p), cy(p), [2.4 * this.flash, 2.1 * this.flash, 1.5 * this.flash]);
    for (const n of this.people) put(cx(n), n.y + 5, [0.6, 0.46, 0.28]);
    for (const s of this.shots) if (s.light) put(s.x, s.y, s.light);
    for (const d of this.drops) { const l = ITEMS[d.id].holdLight; if (l) put(cx(d), cy(d), l.map((v) => v * 0.6)); }
    for (const m of this.minions) if (m.light) put(cx(m), cy(m), m.light);
    if (this.moteBody) { const b = this.moteBody, k = b.glow > 0 ? 1.15 : 0.42; put(b.x + 6, b.y + 6, [k, k * 0.85, k * 0.6]); }
    if (this.offering.bait) put(cx(this.offering.bait), cy(this.offering.bait), this.offering.bait.light);
    for (const l of this.wires.lamps()) if (l.level > 0 && l.kind === 'arc_lamp') put(l.x * TS + 8, l.y * TS + 8, [1.1 * l.level, 1.02 * l.level, 0.86 * l.level]);
    for (const e of this.enemies) { if (e.dots.burning || e.d.burns) put(cx(e), cy(e), [0.5, 0.25, 0.08]); if (e.key === 'kilnheart') put(cx(e), cy(e), [1.2, 0.7, 0.3]); else if (e.boss) put(cx(e), cy(e), [0.7, 0.62, 0.9]); }
    for (const b of this.beams) for (let d = 0; d < b.len; d += 24) put(b.x + Math.cos(b.ang) * d, b.y + Math.sin(b.ang) * d, [1.1, 0.95, 0.55]);
    this.light.update(this.world, x0, y0, w, h, this.sky.light, src);
  }

  // ------------------------------------------------------------ drawing
  frame(R) {
    this.viewW = R.w; this.viewH = R.h;
    R.shake = Math.max(R.shake, this.rumble); this.rumble = 0;
    R.camera(this);
    const pad = 12, x0 = Math.floor(R.camX / TS) - pad, y0 = Math.floor(R.camY / TS) - pad;
    if (this.tick !== this.litAt) { this.litAt = this.tick; this.relight(x0, y0, Math.ceil(R.w / TS) + pad * 2 + 1, Math.ceil(R.h / TS) + pad * 2 + 1); }
    this.R = R; R.draw(this);
  }
  drawUnder(l, ox, oy) {
    const R = this.R, b = this.offering.bait;
    if (b) R.drawShot(l, { x: cx(b), y: cy(b), vx: 1, vy: 0, t: 0, icon: 'candle', size: 0.8 }, ox, oy);
    if (this.ball) R.drawShot(l, { x: cx(this.ball), y: cy(this.ball), vx: 1, vy: 0, t: this.ball.turn, spin: 1, icon: 'cork_ball', size: 0.72 }, ox, oy);
    if (this.moteBody && !this.moteBody.hidden) R.drawCreature(l, this.moteBody, 'mote', ox, oy);
  }
  drawWires(l, x0, y0, x1, y1, ox, oy) {
    const W = this.wires, held = this.player.held && ITEMS[this.player.held.id], show = held && (held.type === 'wire' || TILES[T[held.place]]?.part);
    if (!W.cells.size) return;
    l.lineWidth = 2; l.lineCap = 'round';
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      if (!W.has(x, y) || (!show && this.world.solid(x, y))) continue;
      const on = W.live(x, y), px = x * TS + 8 - ox, py = y * TS + 8 - oy;
      l.globalAlpha = show ? 1 : 0.55; l.strokeStyle = on ? '#ffdf74' : '#8a5a3e'; l.beginPath(); let any = false;
      for (const [dx, dy] of [[1, 0], [0, 1]]) if (W.has(x + dx, y + dy)) { l.moveTo(px, py); l.lineTo(px + dx * TS, py + dy * TS); any = true; }
      if (any) l.stroke();
      l.fillStyle = on ? '#fff3c4' : '#c08a5e'; l.fillRect(px - 1, py - 1, 3, 3);
    }
    l.globalAlpha = 1;
  }
  drawOver(c, ox, oy) {
    const R = this.R, p = this.player;
    // where the Dark thought you would be
    for (const q of this.ghosts) {
      c.globalAlpha = 0.6 * (1 - q.t / 46); c.fillStyle = '#b99cf0';
      const x = q.x - ox, y = q.y - oy; c.fillRect((x - 6) | 0, (y - 14) | 0, 12, 10); c.fillRect((x - 5) | 0, (y - 3) | 0, 10, 17); c.fillStyle = '#1b1430'; c.fillRect((x - 3) | 0, (y - 10) | 0, 2, 3); c.fillRect((x + 2) | 0, (y - 10) | 0, 2, 3);
    }
    c.globalAlpha = 1;
    // an eye over anything winding up, looking where it expects you
    for (const e of this.enemies) if (e.wind && !e.wind.silent && !e.hidden) {
      const pr = e.wind.pred, x = Math.round(cx(e) - ox), y = Math.round(e.y - 14 - oy), side = Math.sign(e.wind.obs.dx) || 1, look = { toward: [side * 3, 0], away: [-side * 3, 0], up: [0, -2], stay: [0, 0], guard: [0, 0] }[pr.top];
      c.globalAlpha = 0.35 + 0.65 * pr.conf; c.fillStyle = '#120c1a'; c.fillRect(x - 8, y - 4, 16, 8); c.fillRect(x - 6, y - 5, 12, 10);
      if (pr.top === 'guard') { c.fillStyle = '#d9c8ff'; c.fillRect(x - 6, y, 12, 1); } else { c.fillStyle = '#d9c8ff'; c.fillRect(x - 6, y - 3, 12, 6); c.fillStyle = '#4a2a7a'; c.fillRect(x - 2 + look[0], y - 2 + look[1], 4, 4); }
      c.globalAlpha = 1;
    }
    c.globalCompositeOperation = 'lighter';
    for (const b of this.beams) { c.strokeStyle = '#ffdf74'; c.globalAlpha = 0.5 * (1 - b.t / 6); c.lineWidth = 9; c.beginPath(); c.moveTo(b.x - ox, b.y - oy); c.lineTo(b.x + Math.cos(b.ang) * b.len - ox, b.y + Math.sin(b.ang) * b.len - oy); c.stroke(); c.lineWidth = 3; c.strokeStyle = '#fff'; c.stroke(); }
    for (const b of this.bolts) { c.globalAlpha = 1 - b.t / 14; c.strokeStyle = '#cfe6ff'; c.lineWidth = 2; c.beginPath(); b.pts.forEach((q, i) => { if (!i) { c.moveTo(q.x - ox, q.y - oy); return; } const a = b.pts[i - 1]; for (let k = 1; k < 6; k++) c.lineTo(a.x + (q.x - a.x) * k / 6 + (Math.random() - 0.5) * 9 - ox, a.y + (q.y - a.y) * k / 6 + (Math.random() - 0.5) * 9 - oy); c.lineTo(q.x - ox, q.y - oy); }); c.stroke(); }
    c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;
    drawBossOver(this, c, ox, oy, R.h, R.w);
    // what the hand is about to do
    if (!p.dead && this.aim && !this.finale) {
      const s = p.held, it = s && ITEMS[s.id], smart = this.settings.smart || this.touch; let q = null;
      if (it && ['block', 'furniture', 'wall', 'seed', 'wire'].includes(it.type)) q = build.placeSpot(this, s, this.aim, smart);
      else if (it?.type === 'tool') { const t = build.pickTarget(this, this.aim, smart, this.exact); if (t) q = { ...t, w: 1, h: 1, ok: true }; }
      if (q) { c.globalAlpha = 0.5 + 0.2 * Math.sin(this.tick * 0.12); c.strokeStyle = q.ok ? '#ffdf74' : '#e4647a'; c.lineWidth = 1; c.strokeRect(q.x * TS - ox + 0.5, q.y * TS - oy + 0.5, (q.w || 1) * TS - 1, (q.h || 1) * TS - 1); c.globalAlpha = 1; }
    }
    const st = p.guard.stance(this.tick, this.settings.assist);
    if (!p.dead && st !== 'none') { c.globalAlpha = st === 'roll' ? 0.9 : 0.45; c.strokeStyle = st === 'roll' ? '#8fd6c0' : st === 'glance' ? '#dcb45a' : '#ffb45a'; c.lineWidth = st === 'roll' ? 2 : 1; c.beginPath(); c.arc(cx(p) - ox, cy(p) - oy, 19, 0, 7); c.stroke(); c.globalAlpha = 1; }
  }
}
const scaled = (m) => ({ ...m, dmg: m.dmg * TUNE.dmg, hp: m.hp * TUNE.hp });
export { LAMPISH };
