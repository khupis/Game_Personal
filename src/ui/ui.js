// Everything drawn with HTML: the HUD, the panels and the messages. The world itself is the renderer's job.
// The HUD runs every frame, so it only touches the page when a value has changed.
import { ITEMS, SETS, MODS, RARITY, itemName } from '../data/items.js';
import { STATION_NAMES } from '../data/recipes.js';
import { CREATURES, BUFFS } from '../data/creatures.js';
import { PEOPLE } from '../data/people.js';
import { GOALS } from '../data/goals.js';
import { R } from '../data/palette.js';
import { Px } from '../core/px.js';
import { iconUrl } from '../render/icons.js';
import { creatureArt, lamplingSheet } from '../render/creatureart.js';
import { addTo, sortSlots, quickStack } from '../systems/inventory.js';
import { visibleRecipes } from '../systems/crafting.js';
import { CONTEXTS } from '../systems/mote.js';
import { RESPONSES } from '../systems/read.js';
import { COOLDOWN, PIPS } from '../systems/offering.js';
import { weighIn } from '../systems/guard.js';
import { toText } from '../systems/save.js';
import { TS } from '../world/world.js';
import * as people from '../game/people.js';
import { offerBet, placeBet, vaultNear } from '../game/story.js';
import { WorldMap, MapView } from './map.js';

/** h('div.a.b', { onclick }, 'text', node, [more]) */
export function h(tag, props, ...kids) {
  const [name, ...cls] = tag.split('.'), e = document.createElement(name || 'div');
  if (cls.length) e.className = cls.join(' ');
  if (name === 'button') e.type = 'button';
  if (props && (typeof props !== 'object' || props.nodeType || Array.isArray(props))) { kids.unshift(props); props = null; }
  for (const k in props || {}) {
    if (k === 'style') Object.assign(e.style, props[k]); else if (k === 'data') Object.assign(e.dataset, props[k]); else if (k in e) e[k] = props[k]; else e.setAttribute(k, props[k]);
  }
  for (const c of kids.flat(9)) if (c !== null && c !== undefined && c !== false) e.append(c);
  return e;
}
const pic = (url) => (url ? `url(${url})` : 'none');
const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
const amount = (id, n) => ITEMS[id].name + (n > 1 ? ` x${n}` : '');
/** Hints are written for a keyboard. On a phone they talk about thumbs instead. */
const thumbs = (t, touch) => (!touch ? t : t.replace(/ with E\b/g, '').replace(/Press F to throw/g, 'The hook button throws').replace(/Right-click, or tap/g, 'Tap').replace(/Right-click/g, 'Tap').replace(/right-click/g, 'tap'));
const pct = (v) => `${v > 0 ? '+' : ''}${Math.round(v * 100)}%`;

// ------------------------------------------------------------ small pictures for buttons
const draw = {
  bag: (p) => p.rect(6, 2, 8, 6, R.cloth[1]).rect(8, 4, 4, 4, null).ball(10, 12, 8, 6.5, R.cloth).rect(3, 9, 14, 2, R.brass[2]).rect(9, 8, 3, 5, R.brass[4]),
  map: (p) => p.poly([[2, 4], [7, 2], [13, 5], [18, 3], [18, 15], [13, 17], [7, 14], [2, 16]], R.paper[3]).line(7, 3, 7, 13, R.paper[1]).line(13, 6, 13, 16, R.paper[1]).line(4, 12, 9, 9, R.blood[2]).line(9, 9, 12, 11, R.blood[2]).rect(14, 7, 3, 3, R.blood[2]),
  book: (p) => p.rect(4, 2, 13, 16, R.blood[2]).rect(4, 2, 3, 16, R.blood[1]).rect(7, 15, 10, 2, R.paper[4]).rect(9, 5, 6, 1, R.brass[4]).rect(9, 7, 6, 4, R.brass[3]).rect(11, 8, 2, 2, R.amber[4]),
  gear: (p) => p.rect(8, 1, 4, 18, R.brass[2]).rect(1, 8, 18, 4, R.brass[2]).line(4, 4, 16, 16, R.brass[2], 4).line(16, 4, 4, 16, R.brass[2], 4).ball(10, 10, 6.5, 6.5, R.brass).ball(10, 10, 2.6, 2.6, '#150d1b'),
  jump: (p) => p.poly([[10, 1], [18, 10], [13, 10], [13, 18], [7, 18], [7, 10], [2, 10]], R.wax[3]).poly([[10, 1], [10, 18], [7, 18], [7, 10], [2, 10]], R.wax[4]),
  guard: (p) => p.poly([[10, 1], [18, 4], [17, 12], [10, 19], [3, 12], [2, 4]], R.brass[2]).poly([[10, 1], [10, 19], [3, 12], [2, 4]], R.brass[3]).rect(9, 5, 2, 9, R.amber[4]).rect(6, 8, 8, 2, R.amber[4]),
  flare: (p) => { for (const [x, y] of [[10, 1], [10, 19], [1, 10], [19, 10], [4, 4], [16, 16], [4, 16], [16, 4]]) p.line(10, 10, x, y, R.amber[3], 2); p.ball(10, 10, 5, 5, R.amber).ball(10, 10, 2.6, 2.6, '#fffbe0'); },
  good: (p) => p.ball(6.5, 7.5, 4.6, 4.6, R.blood).ball(13.5, 7.5, 4.6, 4.6, R.blood).poly([[2, 9], [18, 9], [10, 18]], R.blood[2]).rect(5, 5, 2, 2, R.blood[4]),
  bad: (p) => p.line(4, 4, 15, 15, R.gloam[3], 4).line(15, 4, 4, 15, R.gloam[3], 4).line(4, 4, 14, 14, R.gloam[4], 1),
};
const glyph = {};
function buildGlyphs() { if (!glyph.bag) for (const k in draw) { const p = new Px(20, 20); draw[k](p); glyph[k] = p.outline('#120c1a').canvas().toDataURL(); } }

const STAT = {
  move: (v) => `${pct(v)} speed`, melee: (v) => `${pct(v)} melee damage`, ranged: (v) => `${pct(v)} ranged damage`, wick: (v) => `${pct(v)} wick damage`, summon: (v) => `${pct(v)} companion damage`, all: (v) => `${pct(v)} damage`,
  crit: (v) => `+${v}% critical chance`, flameMax: (v) => `+${v} flame`, waxMax: (v) => `+${v} wax`, def: (v) => `+${v} defence`, haste: (v) => `${pct(v)} attack speed`, flameRegen: (v) => `flame returns ${Math.round(v * 100)}% faster`, minions: (v) => `+${v} companion`, thorns: (v) => `attackers take ${v}`,
};
const CLS = { melee: 'melee', ranged: 'ranged', wick: 'wick', summon: 'companion', none: 'blast' };
const TYPE = { armor: { head: 'Shade', body: 'Coat', feet: 'Boots' } };
/** Facts about an item, one per line. */
function facts(g, s) {
  const it = ITEMS[s.id], p = g.player, out = [];
  if (it.tool) out.push([it.tool.pick && `Pick power ${it.tool.pick}`, it.tool.axe && `Axe power ${it.tool.axe}`].filter(Boolean).join(', ') + '.');
  if (it.weapon) {
    const w = p.weapon(s) || it.weapon;
    out.push([`${Math.round(w.dmg * p.power(g, w.cls))} ${CLS[w.cls] || ''} damage`, `${(60 / w.use).toFixed(1)} a second`, w.crit && w.cls !== 'summon' ? `${Math.round(w.crit)}% critical` : '', w.flame ? `costs ${Math.round(w.flame)} flame` : ''].filter(Boolean).join(', ') + '.');
  }
  if (it.ammo) out.push(`Adds ${it.ammo.dmg} damage.`);
  if (it.armor) {
    const a = it.armor, worn = Object.values(p.armor).filter((q) => q && ITEMS[q.id].armor.set === a.set).length;
    out.push([`${TYPE.armor[a.slot]}. ${a.def} defence`, ...Object.entries(a.stats || {}).map(([k, v]) => (STAT[k] ? STAT[k](v) : ''))].filter(Boolean).join(', ') + '.');
    out.push(`All three ${SETS[a.set].name} pieces: ${SETS[a.set].text}. You wear ${worn}.`);
  }
  if (it.desc) out.push(thumbs(it.desc, document.body.classList.contains('touch')));
  return out;
}

const DID = { toward: 'step in', away: 'back off', up: 'jump', stay: 'stand still', guard: 'raise your guard' };
const LAST = { toward: 'stepping in', away: 'backing off', up: 'jumping', stay: 'standing still', guard: 'guarding' };
/** What the Dark expects, probed from its own weights and put in words. */
export function mindOf(read) {
  const ask = (o) => read.predict({ dx: 60, dist: 60, hpFrac: 1, airborne: false, wall: false, last: null, ...o });
  const base = ask({ last: read.last }), say = [], sure = (q) => (q.conf > 0.75 ? 'It is sure you will' : q.conf > 0.5 ? 'It expects you to' : q.conf > 0.35 ? 'It leans towards you wanting to' : 'It is guessing you will');
  for (const [o, when] of [[{ hpFrac: 0.15 }, 'When you are nearly out of wax'], [{ airborne: true }, 'When you are in the air'], [{ wall: true }, 'With a wall behind you'], [{ dist: 160 }, 'From far away'], [{ dx: -60 }, 'When it comes from the left']]) {
    const q = ask({ last: read.last, ...o });
    if (q.top !== base.top || q.conf > base.conf + 0.12) say.push(`${when}, it expects you to ${DID[q.top]}. ${Math.round(q.conf * 100)}% sure.`);
  }
  if (read.last) { const q = ask({ last: read.last }), w = RESPONSES.map((r) => [r, ask({ last: r }).p[RESPONSES.indexOf(r)]]).sort((a, b) => b[1] - a[1])[0]; if (w[1] > 0.5 && q) say.push(`After ${LAST[w[0]]} once, it thinks you will do it again.`); }
  return { p: base.p, lead: `${sure(base)} ${DID[base.top]}.`, say };
}
const WHEN = { dark: 'In the dark', fight: 'In a fight', digging: 'While you dig', hurt: 'When you are hurt' };
const DOES = { light: 'it lights something', bite: 'it bites', fetch: 'it fetches things', bait: 'it draws them off', hide: 'it hides' };

export class UI {
  constructor(app) {
    this.app = app; this.game = null; this.cache = {}; this.panel = null; this.sel = null; this.moving = false; this.map = null; this.n = 0; this.feedOf = new Map(); this.later = [];
    this.root = document.getElementById('ui');
    buildGlyphs(); this.buildHud();
    this.layer = h('div.layer'); this.toasts = h('div.toasts', { role: 'status' });
    this.root.append(this.hud, this.layer, this.toasts);
    app.controls.onStick = (f) => this.drawStick(f);
    addEventListener('keydown', (e) => this.key(e));
    addEventListener('resize', () => { this.cache.mini = 0; this.panel?.resize?.(); });
  }
  get isOpen() { return this.panel ? this.panel.name : false; }
  /** Death is the only board the world keeps moving behind. */
  get pauses() { return !!this.panel && this.panel.name !== 'death'; }

  // ============================================================ HUD
  buildHud() {
    const c = this.app.controls, tool = (k, key, label, name) => h('button.tool', { title: label, 'aria-label': label, onclick: () => this.open(name) }, h('div.ic', { style: { backgroundImage: pic(glyph[k]) } }), h('kbd', key));
    const move = (action, key, label, icon, cls = '') => { const e = h('button.move' + cls, { 'aria-label': label, tabIndex: -1 }, h('div.ic', { style: { backgroundImage: pic(icon) } }), h('div.cool'), h('kbd', key)); c.button(e, action); return e; };
    const q = (this.q = {});
    q.body = h('div.body', q.fire = h('div.fire')); q.wax = h('span');
    q.candle = h('div.candle', h('div.ghost', { style: { height: 'calc(100% - 28px)' } }), q.body, h('div.dish'), q.wax);
    q.oil = h('div.oil', q.oilFill = h('div')); q.buffs = h('div.buffs');
    q.air = h('div.air', { hidden: true }, Array.from({ length: 10 }, () => h('u')));
    q.mini = h('canvas'); q.clock = h('canvas', { width: 26, height: 26, style: { width: '39px', height: '39px' } }); q.where = h('div.where'); q.feed = h('div.feed');
    q.tools = h('div.tools', tool('bag', 'E', 'Bag', 'bag'), tool('map', 'M', 'Map', 'map'), tool('book', 'J', 'Ledger', 'ledger'), tool('gear', 'Esc', 'Settings', 'settings'));
    q.goal = h('button.goal', { onclick: () => this.open('ledger') }); q.goal.hidden = true;
    const tell = (a, k, label) => h('button.move', { 'aria-label': label, title: label, onclick: () => { c.in.vHit.add(a); this.verdict(false); } }, h('div.ic', { style: { backgroundImage: pic(glyph[k]) } }));
    q.face = h('button.face', { 'aria-label': 'Mote', title: 'Tell Mote what you thought of that', onclick: () => this.verdict(q.verdict.hidden) }, q.moteIc = h('div.ic'));
    q.verdict = h('div.verdict', { hidden: true }, tell('praise', 'good', 'Praise Mote'), tell('scold', 'bad', 'Scold Mote')); q.line = h('p', { hidden: true });
    q.mote = h('div.mote', { hidden: true }, q.face, q.verdict, q.line);
    q.boss = h('div.boss', { hidden: true }, q.bossName = h('h3'), h('div.track', q.bossHp = h('div')));
    q.banner = h('div.banner'); q.vault = h('div.vault', { hidden: true }, q.vaultText = h('p'), q.vaultNote = h('div.dim.sm'));
    q.slots = Array.from({ length: 10 }, (_, i) => { const e = this.slot({ k: 'bar', i }); e.append(h('i', String((i + 1) % 10))); e.onpointerdown = (ev) => { ev.preventDefault(); if (ev.pointerType === 'touch') c.in.setPad(true); c.slot = i; }; return e; });
    q.bar = h('div.bar', q.slots); q.held = h('div.held', { style: { opacity: 0 } });
    q.flare = move('flare', 'Q', 'Flare. Hold to pour light', glyph.flare); q.offer = move('offer', 'G', 'Offering', iconUrl.candle); q.pips = h('div.pips', Array.from({ length: PIPS }, () => h('u'))); q.offer.append(q.pips);
    q.hook = move('hook', 'F', 'Hook', iconUrl.hookline); q.heal = move('heal', 'H', 'Drink something', iconUrl.mending_draught);
    q.moves = h('div.moves', q.flare, q.offer, q.hook, q.heal, move('guard', 'Shift', 'Guard', glyph.guard, '.big.only-touch'), move('jump', 'Space', 'Jump', glyph.jump, '.big.only-touch'));
    q.stick = h('div.stick', { hidden: true }, q.nub = h('div'));
    this.hud = h('div.hud', { hidden: true }, h('div.vitals', q.candle, q.oil, q.buffs), q.air, h('div.corner', h('div.when', q.where, q.clock), h('div.mini', { onclick: () => this.open('map') }, q.mini), q.tools, q.feed), q.goal, q.mote, q.boss, q.banner, q.vault, q.held, q.bar, q.moves, q.stick);
  }
  /** Run `fn` only when `value` differs from last time. */
  on(key, value, fn) { if (this.cache[key] !== value) { this.cache[key] = value; fn(value); } }

  bind(game) {
    this.close(); this.game = game; this.cache = {}; this.map = game ? new WorldMap(game.world) : null; this.sel = null;
    this.hud.hidden = !game; this.later = []; this.clearToasts(); this.later = []; this.q.feed.replaceChildren(); this.feedOf.clear(); this.q.line.hidden = true; this.q.verdict.hidden = true; this.q.banner.classList.remove('show');
    if (game) { game.ui = this; game.changed.clear(); }
  }
  frame(game) {
    const q = this.q, p = game.player, n = this.n++, now = performance.now(), on = (k, v, f) => this.on(k, v, f);
    if (game.changed.size) { this.map.drain(game.changed); game.changed.clear(); }
    // the candle
    on('wax', Math.ceil(p.wax), (v) => { q.wax.textContent = v; });
    on('waxh', Math.round((p.wax / p.waxMax) * 100), (v) => { q.body.style.height = `calc((100% - 28px) * ${v / 100})`; q.candle.classList.toggle('low', v < 26 && v > 0); q.fire.hidden = v <= 0; q.candle.title = `${Math.ceil(p.wax)} of ${p.waxMax} wax`; });
    on('waxm', Math.min(1, 0.62 + p.waxMax / 800), (v) => { q.candle.style.setProperty('--tall', v); });
    on('oil', Math.round((p.flame / p.flameMax) * 60), (v) => { q.oilFill.style.height = `calc((100% - 4px) * ${v / 60})`; });
    on('air', p.breath >= 0.995 ? -1 : Math.ceil(p.breath * 10), (v) => { q.air.hidden = v < 0; [...q.air.children].forEach((u, i) => u.classList.toggle('off', i >= v)); });
    // hotbar
    for (let i = 0; i < 10; i++) this.fill(q.slots[i], p.slots[i]);
    on('sel', p.sel, (v) => q.slots.forEach((e, i) => e.classList.toggle('on', i === v)));
    const held = p.held; on('held', p.sel + (held ? held.id + (held.mod || '') : ''), () => { q.held.textContent = held ? itemName(held) : ''; q.held.style.color = held ? RARITY[ITEMS[held.id].rarity] : ''; q.held.style.opacity = 1; this.heldTill = now + 1700; });
    if (this.heldTill && now > this.heldTill) { this.heldTill = 0; q.held.style.opacity = 0; }
    // the four small buttons
    const o = game.offering, wait = Math.ceil((o.wait(game.tick) / COOLDOWN) * 20);
    on('offw', o.bait ? 0 : wait, (v) => { q.offer.children[1].style.height = `${v * 5}%`; });
    on('tempo', o.tempo, (v) => { q.pips.hidden = !v; [...q.pips.children].forEach((u, i) => u.classList.toggle('on', i < v)); q.offer.classList.toggle('ready', v >= PIPS); });
    on('queasy', Math.ceil(((p.buffs.queasy || 0) / 2700) * 20), (v) => { q.heal.children[1].style.height = `${Math.min(20, v) * 5}%`; });
    on('hook', p.hookItem?.id || '', (v) => { q.hook.hidden = !v; if (v) q.hook.firstChild.style.backgroundImage = pic(iconUrl[v]); });
    if (n % 10 === 0) this.slow(game, now);
    if (n % 6 === 0 || !this.cache.mini) this.drawMini(game);
    if (this.lineTill && now > this.lineTill) { this.lineTill = 0; q.line.hidden = true; }
    if (this.bannerTill && now > this.bannerTill) { this.bannerTill = 0; q.banner.classList.remove('show'); }
    const b = game.boss; on('boss', b ? b.d.name : '', (v) => { q.boss.hidden = !v; q.bossName.textContent = v; });
    if (b) on('bosshp', Math.ceil((b.hp / b.hpMax) * 200), (v) => { q.bossHp.style.width = `${Math.max(0, v / 2)}%`; });
    on('quiet', !!game.finale && !game.finale.up, (v) => document.body.classList.toggle('quiet', v));
    if (this.panel?.tick) this.panel.tick();
  }
  /** Things that can wait a sixth of a second. */
  slow(game, now) {
    const q = this.q, p = game.player, on = (k, v, f) => this.on(k, v, f);
    on('buffs', Object.keys(p.buffs).map((k) => k + Math.ceil(p.buffs[k] / 60)).join(), () => q.buffs.replaceChildren(...Object.entries(p.buffs).slice(0, 6).map(([k, t]) => { const s = Math.ceil(t / 60); return h('div.buff', { style: { borderColor: BUFFS[k].color } }, `${BUFFS[k].name} ${s >= 60 ? Math.floor(s / 60) + 'm' : s + 's'}`); })));
    const t = game.time, part = t < 0.06 ? 'dawn' : t < 0.3 ? 'morning' : t < 0.5 ? 'afternoon' : t < 0.62 ? 'evening' : t < 0.95 ? 'night' : 'nearly dawn';
    on('where', `${game.zoneName || ''}|${game.day}|${part}`, () => q.where.replaceChildren(game.zoneName || 'Wickfall', h('em', `Day ${game.day}, ${part}`)));
    on('clock', `${Math.floor(t * 120)}|${game.shards()}`, () => this.drawClock(game));
    if (game.zoneName && game.zoneName !== this.lastZone) { this.lastZone = game.zoneName; if (!game.boss && !game.finale) { q.banner.textContent = game.zoneName; q.banner.classList.add('show'); this.bannerTill = now + 2600; } }
    const goal = GOALS.find((x) => !game.goals[x.id]);
    on('goal', goal && !game.boss && !this.cache.vault ? goal.id : '', (v) => { q.goal.hidden = !v; if (v) q.goal.replaceChildren(goal.text, h('em', 'Next in the Ledger')); });
    const m = game.mote; on('mote', !!m, (v) => { q.mote.hidden = !v; q.moteIc.style.backgroundImage = v ? pic(creatureArt.mote.frames[0].toDataURL()) : 'none'; });
    if (m) on('told', !!(m.now && !m.now.told), (v) => { q.face.classList.toggle('lit', v); if (!v) q.verdict.hidden = true; });
    const best = p.slots.filter((s) => s && ITEMS[s.id].consume?.heal).sort((a, b) => ITEMS[b.id].consume.heal - ITEMS[a.id].consume.heal)[0];
    on('healic', best?.id || '', (v) => { q.heal.firstChild.style.backgroundImage = pic(iconUrl[v || 'mending_draught']); q.heal.style.opacity = v ? '' : 0.45; });
    const v = game.finale ? null : vaultNear(game);
    on('vault', v ? v.text + v.solved : '', () => { q.vault.hidden = !v; if (v) { q.vaultText.textContent = v.text; q.vault.classList.toggle('true', !!v.solved); } });
    if (v) on('lights', v.solved ? -1 : v.lights, (k) => { q.vaultNote.textContent = k < 0 ? 'The vault is open.' : `${plural(k, 'light')} in the porch`; });
  }
  drawClock(game) {
    const g = this.q.clock.getContext('2d'), t = game.time;
    g.clearRect(0, 0, 26, 26); g.fillStyle = '#150d1b'; g.beginPath(); g.arc(13, 13, 13, 0, 7); g.fill();
    g.fillStyle = t > 0.62 && t < 0.95 ? '#251c3d' : '#5b4a86'; g.beginPath(); g.arc(13, 13, 11, 0, 7); g.fill();
    for (let i = 0; i < 4; i++) { // the sun, one quarter for each shard that is home
      const a = (i * Math.PI) / 2, home = game.flags['socket' + i], d = home ? 0 : 1.2;
      g.fillStyle = home ? '#ffdf74' : '#7d5a62'; const x = 13 + Math.cos(a + 0.785) * d, y = 13 + Math.sin(a + 0.785) * d;
      g.beginPath(); g.moveTo(x, y); g.arc(x, y, 5.5, a, a + Math.PI / 2); g.fill();
    }
    const a = -Math.PI / 2 + t * Math.PI * 2; g.fillStyle = '#fff6e2'; g.fillRect(Math.round(13 + Math.cos(a) * 9.6) - 1, Math.round(13 + Math.sin(a) * 9.6) - 1, 3, 3);
  }
  drawMini(game) {
    const c = this.q.mini, small = innerHeight < 520 || innerWidth < 560, w = small ? 104 : 148, ht = small ? 62 : 98;
    if (c.width !== w * 2) { c.width = w * 2; c.height = ht * 2; c.style.width = w + 'px'; c.style.height = ht + 'px'; }
    this.cache.mini = 1; this.map.drawMini(c.getContext('2d'), w * 2, ht * 2, 2, game);
  }
  drawStick(f) {
    const q = this.q; q.stick.hidden = !f; if (!f) return;
    q.stick.style.left = f.x0 + 'px'; q.stick.style.top = f.y0 + 'px';
    const dx = f.x - f.x0, dy = f.y - f.y0, k = Math.min(1, 46 / (Math.hypot(dx, dy) || 1)); q.nub.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
  }
  verdict(show) { this.q.verdict.hidden = !show; if (show) this.q.line.hidden = true; }

  // ============================================================ messages
  toast(text, cls = '') {
    if (!text) return;
    const last = this.toasts.lastElementChild;
    if (last && last.textContent === text) { last.kill(); }
    const busy = this.pauses, e = h('div.toast' + cls, text), ms = busy ? 1600 : Math.max(2600, text.length * 62);
    let a, b; e.kill = () => { clearTimeout(a); clearTimeout(b); e.remove(); };
    a = setTimeout(() => e.classList.add('out'), ms); b = setTimeout(() => e.remove(), ms + 420);
    this.toasts.append(e); while (this.toasts.children.length > (busy ? 1 : this.app.input.pad ? 2 : 3)) this.toasts.firstElementChild.kill();
  }
  moteLine(text, ticks = 200) { const q = this.q; q.verdict.hidden = true; q.line.textContent = text; q.line.hidden = false; this.lineTill = performance.now() + Math.max(ticks * 16.7, text.length * 60); }
  goal(goal) { const t = `${goal.text}: ${goal.reward.map(([id, n]) => amount(id, n)).join(', ')}`; if (this.pauses) this.later.push(t); else this.toast(t, '.done'); }
  /** Picked something up: a running total beside the map. */
  picked(id, n, mod) {
    let f = this.feedOf.get(id);
    if (!f) { f = { n: 0, e: h('div') }; this.feedOf.set(id, f); this.q.feed.append(f.e); if (this.q.feed.children.length > 4) { const [k, o] = this.feedOf.entries().next().value; clearTimeout(o.t); o.e.remove(); this.feedOf.delete(k); } }
    f.n += n; f.e.textContent = `+${f.n} ${itemName({ id, mod })}`; f.e.style.color = RARITY[ITEMS[id].rarity];
    clearTimeout(f.t); f.t = setTimeout(() => { f.e.remove(); this.feedOf.delete(id); }, 2400);
  }

  // ============================================================ boards
  key(e) {
    if (e.repeat || (!this.game && !this.panel)) return;
    const typing = e.target.matches?.('input:not([type=range]),textarea');
    if (this.panel) {
      const own = { bag: ['KeyE', 'Tab'], chest: ['KeyE', 'Tab'], talk: ['KeyE'], map: ['KeyM'], ledger: ['KeyJ'] }[this.panel.name] || [];
      if (this.panel.name === 'ending' || this.panel.name === 'death') return;
      if (e.code === 'Escape' || (!typing && own.includes(e.code))) { e.preventDefault(); this.close(); return; }
      if (!typing && this.panel.name === 'bag' && this.sel && /^Digit/.test(e.code)) { this.move(this.sel, { k: 'bag', i: (+e.code.slice(5) + 9) % 10 }); this.sel = null; this.refresh(); }
      return;
    }
    const to = { KeyE: 'bag', Tab: 'bag', KeyM: 'map', KeyJ: 'ledger', Escape: 'settings' }[e.code];
    if (to && !this.game.player.dead) { e.preventDefault(); this.open(to); }
    if (e.code === 'KeyC') { this.app.set('smart', !this.app.settings.smart); this.toast(this.app.settings.smart ? 'Smart aim is on.' : 'Smart aim is off.'); }
  }
  open(name, data) {
    if (name === 'menu') name = 'settings';
    if (this.game?.finale && name !== 'settings' && name !== 'ending') return;
    const make = { bag: 'bagPanel', chest: 'chestPanel', talk: 'talkPanel', map: 'mapPanel', ledger: 'ledgerPanel', settings: 'settingsPanel', death: 'deathPanel', ending: 'endingPanel' }[name];
    if (!make) return;
    this.close(true); this.clearToasts(); this.sel = null; this.moving = false; this.app.controls.reset();
    this.panel = { name, ...this[make](data) };
    this.layer.replaceChildren(this.panel.el); document.body.classList.toggle('panel', name !== 'death');
    this.refresh(); this.panel.ready?.();
  }
  clearToasts() { for (const e of [...this.toasts.children]) { if (e.classList.contains('done')) this.later.push(e.textContent); e.kill(); } }
  close(swap = false) {
    if (!this.panel) return;
    const was = this.panel; this.panel = null; was.closed?.(); this.layer.replaceChildren(); document.body.classList.remove('panel'); this.app.controls.reset();
    if (!swap) { this.clearToasts(); for (const t of this.later.splice(0)) this.toast(t, '.done'); }
  }
  refresh() { this.panel?.draw?.(); }
  ending(game, data) { this.open('ending', data); }
  /** A board with a title, optional tabs and a way out. */
  board(title, cls, body, tabs = null) {
    const el = h('div.board' + cls, { role: 'dialog', 'aria-label': title }, h('div.head', h('h2', title), tabs, h('button.x', { 'aria-label': 'Close', onclick: () => this.close() })), body);
    return h('div.scrim', { onpointerdown: (e) => { if (e.target === e.currentTarget) this.close(); } }, el);
  }
  tabs(names, get, set) {
    const list = Object.entries(names).map(([k, label]) => h('button.tab', { onclick: () => { set(k); mark(); this.refresh(); } }, label)), mark = () => list.forEach((b, i) => b.classList.toggle('on', Object.keys(names)[i] === get()));
    mark(); return h('div.tabs', list);
  }

  // ------------------------------------------------------------ slots
  slot(ref, cls = '') { const e = h('button.slot' + cls, h('div.ic'), h('b'), h('div.rare')); e.ref = ref; e.was = null; return e; }
  fill(e, s) {
    const key = s ? `${s.id}|${s.n}|${s.mod || ''}` : '';
    if (e.was === key) return;
    e.was = key; const [ic, n, rare] = e.children, it = s && ITEMS[s.id];
    ic.style.backgroundImage = s ? pic(iconUrl[s.id]) : 'none'; n.textContent = s && s.n > 1 ? (s.n > 9999 ? Math.floor(s.n / 1000) + 'k' : s.n) : '';
    rare.style.background = it && it.rarity ? RARITY[it.rarity] : 'none'; e.classList.toggle('full', !!s); e.title = s ? itemName(s) : ''; e.setAttribute('aria-label', s ? itemName(s) + (s.n > 1 ? ', ' + s.n : '') : 'Empty');
  }
  at(r) { const p = this.game.player; return !r ? null : r.k === 'bag' || r.k === 'bar' ? p.slots[r.i] : r.k === 'armor' ? p.armor[r.i] : r.k === 'charm' ? p.charms[r.i] : r.k === 'hook' ? p.hookItem : r.list[r.i]; }
  list(r) { return r.k === 'bag' ? this.game.player.slots : r.list || null; }
  /** Put what is in one slot into another: merge, swap, wear or take off. */
  move(a, b) {
    const g = this.game, A = this.list(a), B = this.list(b), s = this.at(a), t = this.at(b);
    if (!s || (a.k === b.k && a.i === b.i)) return;
    if (!A && !B) return;
    if (!B) { if (a.k === 'bag') g.equip(a.i); return; }
    if (!A) { g.unequip(a.k, a.i); return; }
    if (t && t.id === s.id && !t.mod && !s.mod) { const k = Math.min(s.n, ITEMS[s.id].stack - t.n); if (k > 0) { t.n += k; s.n -= k; if (!s.n) A[a.i] = null; g.sfx('click'); return; } }
    A[a.i] = t; B[b.i] = s; g.sfx('click');
  }
  /** Taps select. Mouse drags move. `tap(ref, event)` handles the tap. */
  wire(el, tap) {
    let from = null;
    el.addEventListener('pointerdown', (e) => { const s = e.target.closest('.slot'); from = s && e.pointerType !== 'touch' && s.ref && this.at(s.ref) ? s : null; });
    el.addEventListener('pointerup', (e) => { const s = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('.slot'); if (from && s && s !== from && s.ref) { this.move(from.ref, s.ref); this.sel = null; this.refresh(); } from = null; });
    el.addEventListener('click', (e) => { const s = e.target.closest('.slot'); if (s && s.ref) tap(s.ref, e); });
    return el;
  }

  // ------------------------------------------------------------ bag and crafting
  bagPanel(data) {
    const g = this.game, p = g.player, st = { tab: data?.craft ? 'craft' : 'carry', show: data?.station || 'now', query: '' };
    const slots = p.slots.map((_, i) => this.slot({ k: 'bag', i })), wear = [['head', 'Shade'], ['body', 'Coat'], ['feet', 'Boots']].map(([i, hint]) => { const e = this.slot({ k: 'armor', i }, '.wear'); e.dataset.hint = hint; return e; });
    for (let i = 0; i < 5; i++) { const e = this.slot({ k: 'charm', i }, '.wear'); e.dataset.hint = 'Charm'; wear.push(e); }
    const hk = this.slot({ k: 'hook' }, '.wear'); hk.dataset.hint = 'Hook'; wear.push(hk);
    const info = h('div.info'), stats = h('div.stats'), chips = h('div.chips'), rows = h('div.scroll');
    const find = h('input.find', { type: 'search', placeholder: 'Find something to make', 'aria-label': 'Find something to make', oninput: () => { st.query = find.value; list(); } });
    const tap = (r, e) => {
      if (this.moving && this.sel) { this.move(this.sel, r); this.moving = false; this.sel = null; }
      else if (e.shiftKey || e.detail === 2) { this.primary(r); this.sel = null; }
      else if (this.sel && this.at(this.sel) && !this.at(r)) { this.move(this.sel, r); this.sel = null; }
      else this.sel = this.at(r) && !(this.sel && this.sel.k === r.k && this.sel.i === r.i) ? r : null;
      this.refresh();
    };
    const carry = this.wire(h('div.col.carry', h('div.scroll', h('div.cap', 'Hotbar'), h('div.grid.ten', slots.slice(0, 10)), h('div.cap', 'Bag'), h('div.grid', slots.slice(10))), h('div.worn', h('div.cap', 'Wearing'), h('div.wearing', wear), stats), info), tap);
    const craft = h('div.col.craft', find, chips, rows);
    const near = g.stations(), names = { now: 'Can make', ...Object.fromEntries([...near].map((k) => [k, STATION_NAMES[k] || k])), hand: 'By hand', all: 'Everything' };
    if (!names[st.show]) st.show = 'now';
    const chip = Object.entries(names).map(([k, label]) => h('button.tab', { onclick: () => { st.show = k; list(); } }, label)); chips.append(...chip);
    const list = () => {
      Object.keys(names).forEach((k, i) => chip[i].classList.toggle('on', k === st.show));
      const count = (id) => p.count(id), all = st.show !== 'now', at = rows.scrollTop;
      let out = visibleRecipes(count, near, { all, query: st.query, names: (id) => ITEMS[id].name });
      if (!st.query) out = out.filter((e) => (st.show === 'now' ? e.ok : st.show === 'hand' ? !e.r.station : st.show === 'all' || e.r.station === st.show));
      rows.replaceChildren(...(out.length ? out.map((e) => this.recipe(e, count)) : [h('div.empty', st.query ? 'Nothing by that name.' : 'Nothing you can make right now. Everything shows what each thing needs.')]));
      rows.scrollTop = at;
    };
    const box = h('div.two', carry, craft), tabs = this.tabs({ carry: 'Carry', craft: 'Craft' }, () => st.tab, (k) => { st.tab = k; el.firstChild.dataset.tab = k; });
    const el = this.board('Bag', '.bag', box, tabs); el.firstChild.dataset.tab = st.tab;
    return { el, draw: () => {
      slots.forEach((e, i) => { this.fill(e, p.slots[i]); e.classList.toggle('on', this.sel?.k === 'bag' && this.sel.i === i); });
      wear.forEach((e) => { this.fill(e, this.at(e.ref)); e.classList.toggle('on', !!this.sel && this.sel.k === e.ref.k && this.sel.i === e.ref.i); });
      const def = p.stat('def'); stats.textContent = `${def} defence. Fights as a ${weighIn(def, 1).you}.${p.set ? ` ${SETS[p.set].name} set: ${SETS[p.set].text}.` : ''} ${plural(p.glints(), 'glint')}.`;
      this.drawInfo(info); list();
    } };
  }
  recipe({ r, ok, near }, count) {
    const g = this.game, most = ok ? Math.min(...Object.keys(r.need).map((id) => Math.floor(count(id) / r.need[id])), 99) : 0, five = most >= 5 && ITEMS[r.out].stack > 1;
    const make = (n) => { const k = g.craft(r, n); if (k) this.toast(`Made ${k * r.n > 1 ? k * r.n + ' ' : ''}${ITEMS[r.out].name}.`); this.refresh(); };
    const need = Object.entries(r.need).flatMap(([id, n], i) => { const c = count(id); return [i ? ', ' : '', h(c >= n ? 'b' : 's', `${ITEMS[id].name} ${Math.min(c, 9999)}/${n}`)]; });
    const s = this.slot(null); this.fill(s, { id: r.out, n: r.n });
    return h('div.line' + (ok ? '' : '.off'), { title: facts(g, { id: r.out, n: 1 }).join(' ') }, s, h('div.grow', h('div.name', { style: { color: ok ? RARITY[ITEMS[r.out].rarity] : '' } }, ITEMS[r.out].name), h('div.sub', need, near ? '' : `. Needs ${STATION_NAMES[r.station]}`)),
      five && h('button.btn', { onclick: () => make(5) }, 'x5'), h('button.btn' + (ok ? '.hot' : ''), { disabled: !ok, onclick: () => make(1) }, 'Make'));
  }
  primary(r) {
    const g = this.game;
    if (r.k === 'bag') { const s = this.at(r); if (s && ['consumable', 'armor', 'charm', 'hook'].includes(ITEMS[s.id].type)) { const home = ITEMS[s.id].consume?.home || ITEMS[s.id].consume?.boss; if (g.useSlot(r.i) && home) this.close(); } } else if (r.k !== 'chest') g.unequip(r.k, r.i);
  }
  drawInfo(box) {
    const r = this.sel, s = this.at(r), g = this.game;
    if (!s) { this.sel = null; box.replaceChildren(h('div.row', h('span.dim.sm.grow', 'Tap something to read about it.'), h('button.btn', { onclick: () => { sortSlots(g.player.slots, 10); g.sfx('click'); this.refresh(); } }, 'Sort'))); return; }
    const it = ITEMS[s.id], act = { consumable: 'Use', armor: 'Wear', charm: 'Wear', hook: 'Fit' }[it.type], bag = r.k === 'bag';
    const bin = h('button.btn', { onclick: () => { if (bin.sure || (!it.rarity && it.stack > 1)) { g.player.slots[r.i] = null; g.sfx('low'); this.sel = null; this.refresh(); } else { bin.sure = true; bin.textContent = 'Really?'; bin.classList.add('bad'); } } }, 'Bin it');
    box.replaceChildren(h('h3', { style: { color: RARITY[it.rarity] } }, itemName(s), s.n > 1 ? h('span', ` ${s.n}`) : ''), ...facts(g, s).map((t) => h('p', t)), h('div.row',
      bag && act ? h('button.btn.hot', { onclick: () => { this.primary(r); this.sel = null; this.refresh(); } }, act) : null,
      !bag ? h('button.btn.hot', { onclick: () => { this.primary(r); this.sel = null; this.refresh(); } }, 'Take off') : null,
      bag ? h('button.btn' + (this.moving ? '.hot' : ''), { onclick: () => { this.moving = !this.moving; this.refresh(); } }, this.moving ? 'Now tap a slot' : 'Move') : null,
      bag && s.n > 1 ? h('button.btn', { onclick: () => { const to = g.player.slots.findIndex((q, i) => !q && i >= 10), at = to < 0 ? g.player.slots.indexOf(null) : to; if (at < 0) { this.toast('No empty slot to split into.'); return; } const k = Math.floor(s.n / 2); s.n -= k; g.player.slots[at] = { ...s, n: k }; this.refresh(); } }, 'Split') : null,
      bag ? bin : null));
  }

  // ------------------------------------------------------------ chests
  chestPanel(data) {
    const p = this.game.player, list = data.slots, note = h('div.dim.sm.grow', 'Tap to move a stack across.');
    const top = list.map((_, i) => this.slot({ k: 'chest', list, i })), low = p.slots.map((_, i) => this.slot({ k: 'bag', i }));
    const send = (r) => { const s = this.at(r); if (!s) return; const A = this.list(r), name = itemName(s), left = addTo(r.k === 'bag' ? list : p.slots, s.id, s.n, s.mod); note.textContent = left ? `No room for all of the ${name}.` : `${name}${s.n > 1 ? ` (${s.n})` : ''} moved.`; if (left) s.n = left; else A[r.i] = null; this.game.sfx('click'); this.refresh(); };
    const all = () => { for (let i = 0; i < list.length; i++) if (list[i]) { const left = addTo(p.slots, list[i].id, list[i].n, list[i].mod); if (left) list[i].n = left; else list[i] = null; } this.game.sfx('pick'); this.refresh(); };
    const body = this.wire(h('div.col.grow', h('div.pair', h('div.scroll', h('div.grid', top)), h('div.scroll', h('div.cap', 'Your bag'), h('div.grid', low.slice(10)), h('div.cap', 'Hotbar'), h('div.grid.ten', low.slice(0, 10)))),
      h('div.row.under', note, h('button.btn', { onclick: all }, 'Take all'), h('button.btn', { onclick: () => { const n = quickStack(p.slots, list); this.toast(n ? `Stacked ${n}.` : 'Nothing in the bag matches.'); this.refresh(); } }, 'Stack'), h('button.btn', { onclick: () => { sortSlots(list, 0); this.refresh(); } }, 'Sort'))), send);
    return { el: this.board(data.name || 'Chest', '.slim.box', body), draw: () => { top.forEach((e, i) => this.fill(e, list[i])); low.forEach((e, i) => this.fill(e, p.slots[i])); } };
  }

  // ------------------------------------------------------------ people
  talkPanel(data) {
    const g = this.game; let d = data.line ? data : people.talk(g, data), tab = 'talk', stake = 10, told = null;
    const npc = d.npc, line = h('p'), body = h('div.scroll'), purse = h('span.dim'), look = lamplingSheet(PEOPLE[npc.key].look, {})[0], face = h('canvas', { width: 26, height: 26 });
    const f = face.getContext('2d'); f.imageSmoothingEnabled = false; f.drawImage(look, 3, 1, 26, 26, 0, 0, 26, 26);
    const names = { talk: 'Talk', ...(d.shop.length ? { buy: 'Buy' } : {}), sell: 'Sell', ...(d.can.tune ? { tune: 'Tune' } : {}), ...(d.can.bets ? { bet: 'Bet' } : {}) };
    const row = (id, name, sub, ...btn) => { const s = this.slot(null); this.fill(s, id); return h('div.line', s, h('div.grow', h('div.name', { style: { color: RARITY[ITEMS[id.id].rarity] } }, name), h('div.sub', sub)), btn); };
    const views = {
      talk: () => [h('div.row', h('button.btn', { onclick: () => { d = people.talk(g, npc); this.refresh(); } }, 'Go on'),
        d.can.heal && h('button.btn.hot', { disabled: !people.healPrice(g), onclick: () => { people.heal(g); this.refresh(); } }, people.healPrice(g) ? `Patch me up, ${plural(people.healPrice(g), 'glint')}` : 'Nothing to patch'),
        d.can.rumour && h('button.btn.hot', { onclick: () => { const r = people.rumour(g); if (r) told = r; this.refresh(); } }, `Buy a rumour, ${people.rumourPrice(g)} glints`),
        d.can.bestiary && h('button.btn', { onclick: () => this.open('ledger', { tab: 'beasts' }) }, 'Read the bestiary')),
      told && h('div.bet', told.text, h('div.row', { style: { marginTop: '6px' } }, h('button.btn', { onclick: () => this.open('map', { at: told }) }, 'Show me'))), d.hint && h('p.dim', { style: { marginTop: '12px' } }, thumbs(d.hint, this.app.input.pad))],
      buy: () => d.shop.map(({ id, price }) => row({ id, n: 1 }, ITEMS[id].name, h('span', `${plural(price, 'glint')}. `, facts(g, { id, n: 1 })[0] || ''), ITEMS[id].stack > 1 && h('button.btn', { disabled: g.player.glints() < price * 10, onclick: () => { people.buy(g, npc, id, 10); this.refresh(); } }, 'x10'), h('button.btn.hot', { disabled: g.player.glints() < price, onclick: () => { people.buy(g, npc, id, 1); this.refresh(); } }, 'Buy'))),
      sell: () => { const list = g.player.slots.map((s, i) => [s, i]).filter(([s]) => s && people.sellPrice(s) > 0); return list.length ? list.map(([s, i]) => row(s, itemName(s), `${plural(people.sellPrice(s), 'glint')} for ${s.n > 1 ? 'all ' + s.n : 'it'}`, s.n > 1 && h('button.btn', { disabled: !people.sellPrice(s, Math.ceil(s.n / 2)), onclick: () => { people.sell(g, i, Math.ceil(s.n / 2)); this.refresh(); } }, 'Half'), h('button.btn.hot', { onclick: () => { people.sell(g, i); this.refresh(); } }, 'Sell'))) : [h('div.empty', 'You have nothing anyone would pay for.')]; },
      tune: () => { const list = g.player.slots.map((s, i) => [s, i]).filter(([s]) => people.canTune(s)); return list.length ? list.map(([s, i]) => row(s, itemName(s), facts(g, s)[0], h('button.btn.hot', { disabled: g.player.glints() < people.tunePrice(s), onclick: () => { const m = people.tune(g, i); if (m) this.toast(`It came out ${MODS[m].name}.`); this.refresh(); } }, `${people.tunePrice(s)} glints`))) : [h('div.empty', 'Bring something with an edge on it.')]; },
      bet: () => {
        const b = g.bet, o = offerBet(g);
        if (b) return [h('div.bet', h('p', `${plural(b.stake, 'glint')} on the table. The Dark has called ${b.reads} of ${b.n} so far. If it calls ${b.need} of ${b.of}, Dreg keeps them.`))];
        if (!o.ready) return [h('div.bet', h('p', o.why))];
        stake = Math.max(1, Math.min(stake, o.max)); const say = h('b'), range = h('input', { type: 'range', min: 1, max: Math.max(1, o.max), value: stake, 'aria-label': 'Stake', oninput: () => { stake = +range.value; show(); } }), show = () => { say.textContent = `${plural(stake, 'glint')} down, ${plural(Math.max(1, Math.round(stake * o.pays)), 'glint')} to win.`; };
        show(); return [h('div.bet', h('p', o.text), h('p.dim', { style: { margin: '6px 0' } }, `The Dark has been right about you ${Math.round(g.read.accuracy * 100)}% of the time.`), o.max < 1 ? h('p', 'You have nothing to put down.') : [range, h('div.row', h('span.grow', say), h('button.btn.hot', { onclick: () => { if (placeBet(g, stake)) this.toast('Dreg puts the glints in the jar.'); this.refresh(); } }, 'Take the bet'))])];
      },
    };
    const el = this.board(d.name, '.slim', h('div.col.grow', h('div.who', face, h('div.grow', line, purse)), this.tabs(names, () => tab, (k) => { tab = k; body.scrollTop = 0; }), body));
    return { el, draw: () => { line.textContent = d.line; purse.textContent = `You have ${plural(g.player.glints(), 'glint')}.`; body.replaceChildren(...views[tab]().flat(3).filter(Boolean)); }, closed: () => { g.talking = null; } };
  }

  // ------------------------------------------------------------ map
  mapPanel(data) {
    const g = this.game, travel = !!data?.travel, canvas = h('canvas'); let view = null;
    const go = (i) => { this.close(); g.travel(i); };
    const lit = g.world.waylamps.map((l, i) => ({ l, i })).filter((q) => q.l.lit && q.i !== data?.from);
    const list = travel && h('div.maplist.scroll', h('div.cap', 'Step through to'), lit.length ? lit.map(({ l, i }) => h('button.line.pickme', { onclick: () => go(i) }, h('div.grow', h('div.name', l.name), h('div.sub', where(g, l))))) : h('div.empty', 'No other lamp is lit yet.'));
    const key = (t, label, f) => h('button.btn', { 'aria-label': label, onclick: f }, t);
    const el = this.board(travel ? 'Waylamps' : 'Map', '.tall', h('div.mapwrap', h('div', { style: { position: 'relative', flex: 1, minWidth: 0, minHeight: 0 } }, canvas, h('div.mapkeys', key('+', 'Closer', () => { view.zoom(1.4); view.draw(); }), key('-', 'Further', () => { view.zoom(1 / 1.4); view.draw(); }), key('Me', 'Centre on me', () => view.home()))), list));
    return { el, ready: () => { view = new MapView(canvas, this.map, g, { travel, pick: go }); if (data?.at) view.look(data.at.x, data.at.y); }, resize: () => view?.draw() };
  }

  // ------------------------------------------------------------ ledger
  ledgerPanel(data) {
    const g = this.game, body = h('div.scroll'); let tab = data?.tab || 'goals';
    const views = {
      goals: () => { const next = GOALS.find((q) => !g.goals[q.id]), known = GOALS.filter((q, i) => g.goals[q.id] || i <= GOALS.indexOf(next) + 2); return [next ? null : h('div.empty', 'Every line is crossed out.'), ...known.sort((a, b) => !!g.goals[a.id] - !!g.goals[b.id]).map((q) => { const done = g.goals[q.id]; return h('div.goalrow' + (done ? '.done' : q === next ? '.next' : ''), h('div.tick'), h('div.grow', h('h3', q.text), !done && h('p.dim', thumbs(q.hint, this.app.input.pad)), !done && h('p.sm.dim', 'Pays ' + q.reward.map(([id, n]) => amount(id, n)).join(', ')))); })]; },
      mind: () => {
        const r = g.read, m = mindOf(r), t = g.mote, out = [];
        out.push(h('p', r.seen < 6 ? 'The Dark has hardly met you. It assumes you are the sort who backs away.' : `The Dark has watched you answer ${r.seen} blows. Lately it guesses right ${Math.round(r.accuracy * 100)}% of the time.`), h('p', { style: { color: 'var(--violet)', marginTop: '8px' } }, m.lead));
        out.push(h('div.lean', RESPONSES.map((k, i) => [h('span', { step: 0 }, { toward: 'Step in', away: 'Back off', up: 'Jump', stay: 'Stand still', guard: 'Guard' }[k]), h('div', h('u', { style: { width: `${Math.round(m.p[i] * 100)}%` } })), h('span.dim', `${Math.round(m.p[i] * 100)}%`)])));
        if (m.say.length) out.push(h('ul', m.say.slice(0, 4).map((s) => h('li', s))));
        out.push(h('p.dim', `Do something it thinks is unlikely and the blow lands where you are not. You have managed it ${plural(g.stats.misreads || 0, 'time')}.`));
        if (t) { const known = CONTEXTS.filter((c) => Math.max(...t.q[c]) > 0.05); out.push(h('div.cap', { style: { marginTop: '18px' } }, 'And Mote'), h('p', t.lessons ? `${plural(t.lessons, 'lesson')} so far.` : 'Nobody has told Mote anything yet. Tap its portrait after it does something.'), known.length ? h('ul', known.map((c) => h('li', `${WHEN[c]}, ${DOES[t.best(c)]}.`))) : null); }
        return [h('div.mind', out)];
      },
      beasts: () => Object.values(CREATURES).filter((c) => !c.part).map((c) => { const n = g.stats.kills[c.key] || 0, a = creatureArt[c.key]; if (!a) return null; const src = a.frames[0], k = Math.min(2, 72 / src.width, 64 / src.height), cv = h('canvas', { width: src.width, height: src.height, style: { width: src.width * k + 'px', height: src.height * k + 'px' } }), x = cv.getContext('2d'); x.drawImage(src, 0, 0); if (!n) { x.globalCompositeOperation = 'source-in'; x.fillStyle = '#4b3459'; x.fillRect(0, 0, src.width, src.height); } return h('div.beast', cv, h('div', h('h3', n ? c.name : 'Something'), h('p.dim', n ? `${c.lore} ${c.boss ? '' : `You have put out ${n}.`}` : 'You have not put one out yet.'))); }),
    };
    return { el: this.board('Ledger', '.slim.tall', body, this.tabs({ goals: 'Goals', mind: 'The Dark', beasts: 'Beasts' }, () => tab, (k) => { tab = k; body.scrollTop = 0; })), draw: () => body.replaceChildren(...views[tab]().filter(Boolean)) };
  }

  // ------------------------------------------------------------ settings
  settingsPanel() {
    const app = this.app, s = app.settings, g = this.game;
    const row = (label, small, ctl) => h('div.setting', h('div', label, small && h('small', small)), ctl);
    const slide = (k, label, max, step, small) => { const e = h('input', { type: 'range', min: 0, max, step, 'aria-label': label, oninput: () => app.set(k, +e.value), onchange: () => app.audio.play('pick') }); e.value = s[k]; return row(label, small, e); };
    const flip = (k, label, small) => { const say = h('span', s[k] ? 'On' : 'Off'), e = h('button.flip' + (s[k] ? '.on' : ''), { role: 'switch', 'aria-label': label, 'aria-checked': String(!!s[k]), onclick: () => { app.set(k, !s[k]); e.classList.toggle('on', s[k]); say.textContent = s[k] ? 'On' : 'Off'; e.setAttribute('aria-checked', String(s[k])); app.audio.play('click'); } }, h('u'), say); return row(label, small, e); };
    const zoomSay = h('span', { style: { minWidth: '56px', textAlign: 'center' } }), zoom = (d) => { app.set('zoom', Math.max(-2, Math.min(3, s.zoom + d))); show(); }, show = () => { zoomSay.textContent = s.zoom ? (s.zoom > 0 ? '+' : '') + s.zoom : 'Normal'; }; show();
    const code = h('textarea.find', { placeholder: 'Paste a save code here', spellcheck: false, 'aria-label': 'Save code' }), note = h('p.dim.sm', 'A save code carries a whole world to another browser.');
    const copy = async () => {
      note.textContent = 'Folding the world up...'; const text = await toText(g.toSave()); code.value = text;
      try { await navigator.clipboard.writeText(text); note.textContent = `Copied. ${Math.ceil(text.length / 1024)} KB of world.`; } catch { code.focus(); code.select(); let ok = false; try { ok = document.execCommand('copy'); } catch { /* not allowed here */ } note.textContent = ok ? 'Copied.' : 'The code is in the box. Select it and copy it yourself.'; }
    };
    const load = async () => { try { if (!code.value.trim()) throw new Error('The box is empty.'); await app.importCode(code.value); } catch (e) { note.textContent = /Wickfall|damaged|empty/.test(e.message) ? e.message : 'That save code is damaged.'; } };
    const out = g && h('div.row', { style: { marginBottom: '8px' } }, h('button.btn.hot', { onclick: () => this.close() }, 'Carry on'), h('button.btn', { onclick: async () => { await app.save(); this.toast(app.stored() ? 'Saved.' : 'This browser will not keep saves. Copy a save code instead.'); } }, 'Save'), h('button.btn', { onclick: () => app.quit() }, 'Save and leave'));
    const body = h('div.scroll', out, slide('sound', 'Sound', 1, 0.05), slide('music', 'Music', 1, 0.05), slide('bright', 'Cave brightness', 1, 0.1), row('Zoom', null, h('div.row.tight', h('button.btn', { 'aria-label': 'Zoom out', onclick: () => zoom(-1) }, '-'), zoomSay, h('button.btn', { 'aria-label': 'Zoom in', onclick: () => zoom(1) }, '+'))),
      flip('shake', 'Screen shake'), flip('assist', 'Longer guard window', 'A perfect guard is easier to time.'), flip('smart', 'Smart aim', 'Tools pick the block in the way. Always on for touch.'),
      document.fullscreenEnabled && row('Full screen', null, h('button.btn', { style: { justifySelf: 'start' }, onclick: () => app.fullscreen() }, 'Switch')),
      h('div.cap', 'Save code'), code, h('div.row', { style: { margin: '6px 0' } }, g && h('button.btn', { onclick: copy }, 'Copy this world'), h('button.btn', { onclick: load }, 'Load this code')), note,
      h('div.cap', 'How to play'), helpText(app.input.pad));
    return { el: this.board('Settings', '.slim', body) };
  }

  // ------------------------------------------------------------ endings, small and large
  deathPanel(d) { return { el: h('div.fallen', h('h2', 'You melted'), h('p', d?.why ? `Put out by ${d.why}.` : 'It happens to candles.'), d?.lost ? h('p', `${plural(d.lost, 'glint')} ran off with the wax.`) : null) }; }
  endingPanel(d) {
    const g = this.game, box = h('div.scroll', h('div.end', h('h2', d.title), d.lines.map((l) => h('p', l)), h('div.tally', [['Days', d.day], ['Time awake', `${Math.floor(d.minutes / 60)}h ${Math.floor(d.minutes % 60)}m`], ['Times you surprised the Dark', d.misreads], ['Lessons Mote remembers', d.lessons]].map(([a, b]) => [h('span', a), h('b', String(b))])), h('div.row', h('button.btn.hot', { onclick: () => this.close() }, 'Stay a while'), h('button.btn', { onclick: () => this.app.quit() }, 'Save and leave'))));
    this.app.save(); if (g) g.sfx('shard');
    return { el: h('div.scrim', h('div.board.slim', { role: 'dialog', 'aria-label': d.title }, box)) };
  }
}
const where = (g, l) => { const dx = l.x - g.player.x / TS, dy = l.y - g.player.y / TS, a = Math.abs(dx), b = Math.abs(dy); return `${a < 6 ? 'right here' : Math.round(a) + (dx < 0 ? ' west' : ' east')}${b > 12 ? `, ${Math.round(b)} ${dy < 0 ? 'up' : 'down'}` : ''}`; };
export function helpText(touch) {
  const rows = touch
    ? [['Walk', 'Drag on the lower left'], ['Dig or build', 'Press and hold on a tile'], ['Fight', 'Drag on the right to aim. It keeps swinging'], ['Open, talk, light', 'Tap it'], ['Guard', 'Tap just before a blow lands'], ['Flare', 'Tap to stun dark things. Hold to relight lamps'], ['Offering', 'Leaves bait. Hit whatever eats it']]
    : [['Walk and jump', 'A, D and Space'], ['Dig, build, fight', 'Left mouse'], ['Open, talk, light', 'Right mouse'], ['Guard', 'Shift, just before a blow lands'], ['Flare', 'Q. Hold to relight lamps'], ['Offering', 'G leaves bait. Hit whatever eats it'], ['Hook and drink', 'F and H'], ['Praise or scold Mote', 'R or T'], ['Smart aim', 'C']];
  return h('div.help', rows.map(([a, b]) => [h('b', a), h('span', b)]));
}
