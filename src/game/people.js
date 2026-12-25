// Townsfolk: who has arrived, where they stand, and what they will do for glints.
import { TS } from '../world/world.js';
import { ITEMS, MODS } from '../data/items.js';
import { BUFFS } from '../data/creatures.js';
import { PEOPLE, PEOPLE_ORDER } from '../data/people.js';
import { GOALS } from '../data/goals.js';
import { checkHouse, findHouse } from '../world/housing.js';
import { move, hitsSolid, overlap, cx, cy } from '../entities/physics.js';

const rnd = Math.random;
const TALK = 130;          // pixels
const LOOK_IN = 1200;      // ticks between daytime checks for a free room
const SELL = 0.25;

const find = (g, key) => g.people.find((n) => n.key === key);
const lampSpot = (g) => ({ x: g.world.spawn.x, y: g.world.spawn.y });
function anchor(g, n) {
  if (n.key === 'dreg') { const j = g.world.zones.jar; return { x: j.x + 4, y: j.y - 1 }; }
  if (n.home) return n.home;
  const l = lampSpot(g), at = PEOPLE_ORDER.indexOf(n.key);
  return { x: l.x - 1 + (at % 5), y: l.y };
}
/** Stand someone at a tile, on whatever floor is nearest below or above it. */
function stand(g, n, at) {
  const w = g.world;
  n.vx = n.vy = 0; n.x = at.x * TS + 2;
  for (const dy of [0, 1, 2, -1, 3, -2, -3, 4, 5, 6, -4, -5, -6]) {
    n.y = (at.y + dy + 1) * TS - n.h;
    if (!hitsSolid(w, n.x, n.y, n.w, n.h) && w.floorAt(at.x, at.y + dy + 1)) return;
  }
  n.y = (at.y + 1) * TS - n.h;
}
function arrive(g, key, home = null) {
  const n = { key, x: 0, y: 0, w: 12, h: 28, vx: 0, vy: 0, dir: 1, onGround: false, walk: 0, stepLag: 0, home, li: -1, go: 0, wait: Math.floor(rnd() * 120) };
  g.people.push(n);
  stand(g, n, anchor(g, n));
  return n;
}
/** Brindle and Dreg were here before you. */
export function startPeople(g) {
  g.people = g.people || [];
  if (!find(g, 'tinker')) arrive(g, 'tinker');
  if (!find(g, 'dreg') && g.world.zones.jar) arrive(g, 'dreg');
}

// ------------------------------------------------------------ moving in
const taken = (g) => new Set(g.people.filter((n) => n.home).map((n) => n.home.id));
const roomFor = (g) => { const l = lampSpot(g); return findHouse(g.world, taken(g), l.x, l.y); };
/** One newcomer at a time, if somebody is willing and there is a room. Newcomers come before the homeless. */
function moveIn(g) {
  const key = PEOPLE_ORDER.find((k) => !find(g, k) && PEOPLE[k].when(g));
  const cold = g.people.find((n) => !n.home && n.key !== 'dreg');
  if (!key && !cold) return null;
  const home = roomFor(g);
  if (!home) return null;
  if (key) { const n = arrive(g, key, home); g.say(`${PEOPLE[key].name} ${PEOPLE[key].job} has moved in.`); g.sfx('goal'); return n; }
  cold.home = home;
  if (Math.hypot(cx(cold) - cx(g.player), cy(cold) - cy(g.player)) > 420) stand(g, cold, home);
  g.say(`${PEOPLE[cold.key].name} has taken a room.`);
  return cold;
}
export function dawn(g) {
  for (const n of g.people) {
    if (!n.home) continue;
    const h = checkHouse(g.world, n.home.x, n.home.y);
    if (h.ok) { n.home = { ...n.home, id: h.home.id }; continue; }
    n.home = null; stand(g, n, anchor(g, n));
    g.say(`${PEOPLE[n.key].name} has moved out. ${h.why}`);
  }
  moveIn(g);
}

// ------------------------------------------------------------ pottering about
export function stepPeople(g) {
  if (g.tick % LOOK_IN === 0 && g.tick > 0 && g.time < 0.58 && !g.boss) moveIn(g);
  const w = g.world, p = g.player;
  for (const n of g.people) {
    const far = Math.hypot(cx(n) - cx(p), cy(n) - cy(p)), at = anchor(g, n);
    if (far > 900) { if (Math.abs(cx(n) / TS - at.x) > 30 || Math.abs(cy(n) / TS - at.y) > 20) stand(g, n, at); continue; }
    if (far < 64) { n.go = 0; n.dir = Math.sign(cx(p) - cx(n)) || n.dir; n.wait = Math.max(n.wait, 30); }
    const night = g.time > 0.6 && g.time < 0.98, leash = n.key === 'dreg' ? 2 : night ? 2 : 8;
    if (--n.wait <= 0) {
      if (n.go) { n.go = 0; n.wait = 90 + rnd() * 200; } else {
        const off = cx(n) / TS - at.x;
        n.go = Math.abs(off) > leash ? -Math.sign(off) : n.key === 'dreg' && rnd() < 0.6 ? 0 : rnd() < 0.5 ? 1 : -1;
        n.wait = 40 + rnd() * 90;
      }
    }
    const off = cx(n) / TS - at.x, strayed = Math.abs(off) > leash && Math.sign(off) === n.go; // turn back at the end of the leash, not after it
    if (n.go && (strayed || n.hitWall === n.go || drop(w, n, n.go))) { n.go = 0; n.wait = 60; }
    if (n.go) n.dir = n.go;
    n.vx += (n.go * 0.75 - n.vx) * 0.2; if (Math.abs(n.vx) < 0.05) n.vx = 0;
    n.vy = Math.min(8, n.vy + 0.3);
    move(n, w, { step: true });
    n.stepLag *= 0.7; if (Math.abs(n.vx) > 0.1) n.walk += Math.abs(n.vx) * 0.09;
    if (hitsSolid(w, n.x, n.y, n.w, n.h) || n.y > w.h * TS) stand(g, n, at);
  }
}
/** Nobody walks off a ledge taller than they can climb back. */
function drop(w, n, d) {
  const x = Math.floor((cx(n) + d * 12) / TS), y = Math.floor((n.y + n.h + 2) / TS);
  return n.onGround && !w.floorAt(x, y) && !w.floorAt(x, y + 1);
}
/** Whoever is under a point in world pixels, if the player is close enough to be heard. */
export function npcAt(g, x, y) {
  const spot = { x: x - 1, y: y - 1, w: 2, h: 2 }, p = g.player;
  let best = null, bd = Infinity;
  for (const n of g.people) {
    const d = Math.hypot(cx(n) - x, cy(n) - y);
    if (d < bd && overlap(spot, n, 10) && Math.hypot(cx(n) - cx(p), cy(n) - cy(p)) < TALK) { best = n; bd = d; }
  }
  return best;
}

// ------------------------------------------------------------ talking and trading
/** The next thing worth doing, as a sentence or two. */
export function guideLine(g) {
  const q = GOALS.find((o) => !g.goals?.[o.id]);
  return q ? `${q.text}. ${q.hint}` : null;
}
export const priceOf = (id) => Math.max(1, Math.ceil(ITEMS[id].value));
const stock = (g, n) => PEOPLE[n.key].shop.filter(([, when]) => !when || when(g)).map(([id]) => ({ id, price: priceOf(id) }));

export function talk(g, npc) {
  const d = PEOPLE[npc.key];
  npc.li = ((npc.li ?? -1) + 1) % d.lines.length;
  npc.go = 0; npc.wait = 240; npc.dir = Math.sign(cx(g.player) - cx(npc)) || npc.dir;
  if (npc.key === 'dreg' && !g.flags.metDreg) { g.flags.metDreg = true; g.hooks?.meetDreg?.(g); }
  const next = PEOPLE_ORDER.find((k) => !find(g, k));
  const wanted = next && (PEOPLE[next].when(g) ? `${PEOPLE[next].name} would move in if there were a room.` : `${PEOPLE[next].name} ${PEOPLE[next].job} might come. ${PEOPLE[next].hint}.`);
  return {
    npc, name: d.name, job: d.job, lines: d.lines, line: d.lines[npc.li], shop: stock(g, npc),
    can: { heal: !!d.heals, tune: !!d.tunes, rumour: !!d.maps, bets: !!d.bets, bestiary: !!d.bestiary },
    hint: d.tunes ? guideLine(g) : wanted || null,
  };
}
const pay = (g, n) => g.player.glints() >= n && (n <= 0 || g.player.take('glint', n));

export function buy(g, npc, id, n = 1) {
  const e = stock(g, npc).find((s) => s.id === id);
  if (!e || n < 1) return false;
  if (!pay(g, e.price * n)) { g.say('You do not have the glints.'); return false; }
  g.gain(id, n); g.sfx('coin');
  return true;
}
/** What a stack is worth over the counter. Small lots of cheap things are worth nothing at all. */
export const sellPrice = (slot, n = slot.n) => (['coin', 'key'].includes(ITEMS[slot.id].type) ? 0 : Math.floor(ITEMS[slot.id].value * n * SELL));
export function sell(g, i, n) {
  const p = g.player, s = p.slots[i];
  if (!s) return 0;
  n = Math.max(1, Math.min(n ?? s.n, s.n));
  const got = sellPrice(s, n);
  if (!got) { g.say('Nobody will give you a glint for that.'); return 0; }
  s.n -= n; if (!s.n) p.slots[i] = null;
  g.gain('glint', got); g.sfx('coin');
  return got;
}

const ills = (p) => Object.keys(p.buffs).filter((k) => !BUFFS[k].good && k !== 'queasy');
export function healPrice(g) { const p = g.player; return Math.ceil((p.waxMax - p.wax) * 0.2) + ills(p).length * 4; }
export function heal(g) {
  const p = g.player, cost = healPrice(g);
  if (!cost) { g.say('There is nothing to patch.'); return false; }
  if (!pay(g, cost)) { g.say('You do not have the glints.'); return false; }
  p.wax = p.waxMax; for (const k of ills(p)) delete p.buffs[k];
  p.recalc(); g.sfx('eat');
  return true;
}

export const canTune = (slot) => !!slot && !!ITEMS[slot.id].weapon && ITEMS[slot.id].stack === 1;
export const tunePrice = (slot) => (canTune(slot) ? Math.max(10, Math.round(ITEMS[slot.id].value * 0.35)) : 0);
const ODDS = { radiant: 0.5, dull: 0.7, clumsy: 0.7 };
/** Rerolls the weapon's tuning. Returns the new mod key, or null. */
export function tune(g, i) {
  const s = g.player.slots[i];
  if (!canTune(s)) { g.say('That cannot be tuned.'); return null; }
  if (!pay(g, tunePrice(s))) { g.say('You do not have the glints.'); return null; }
  const w = ITEMS[s.id].weapon;
  const pool = Object.keys(MODS).filter((k) => k !== s.mod && !(MODS[k].reach && !w.reach) && !(MODS[k].flame && !w.flame));
  let r = rnd() * pool.reduce((a, k) => a + (ODDS[k] || 1), 0);
  s.mod = pool.find((k) => (r -= ODDS[k] || 1) < 0) || pool[0];
  g.sfx('craft');
  return s.mod;
}

export const rumourPrice = (g) => 25 + 15 * (g.flags.rumours || 0);
/** A place worth going, marked on the map. Returns { text, x, y } or null. */
export function rumour(g) {
  const w = g.world, l = lampSpot(g), z = w.zones, near = (a, b) => Math.hypot(a.x - l.x, a.y - l.y) - Math.hypot(b.x - l.x, b.y - l.y);
  const fresh = (o) => !w.seen[w.idx(o.x, o.y)];
  const leads = [
    ...w.waylamps.filter((o) => !o.lit && fresh(o)).sort(near).slice(0, 3).map((o) => ({ x: o.x, y: o.y, what: `A cold Waylamp called ${o.name}` })),
    ...w.vaults.filter((o) => !o.solved && fresh({ x: o.ix, y: o.iy })).sort(near).slice(0, 2).map((o) => ({ x: o.ix, y: o.iy, what: 'A sealed vault with writing on the wall' })),
    ...(z.tower && fresh(z.tower) ? [{ ...z.tower, what: 'A tower of dark blue brick' }] : []),
    ...z.fens.map((f) => ({ x: Math.floor(f.x), y: Math.floor(f.y) })).filter(fresh).sort(near).slice(0, 1).map((o) => ({ ...o, what: 'A glowing marsh' })),
  ];
  if (!leads.length) { g.say('Quill has nothing you have not already seen.'); return null; }
  if (!pay(g, rumourPrice(g))) { g.say('You do not have the glints.'); return null; }
  g.flags.rumours = (g.flags.rumours || 0) + 1;
  const o = leads[Math.floor(rnd() * leads.length)], dx = o.x - l.x, dy = o.y - l.y;
  for (let j = -6; j <= 6; j++) for (let i = -8; i <= 8; i++) if (w.inside(o.x + i, o.y + j) && i * i + j * j * 1.6 < 60) { w.seen[w.idx(o.x + i, o.y + j)] = 1; w.onChange?.(o.x + i, o.y + j); }
  const text = `${o.what}, ${Math.abs(dx)} steps ${dx < 0 ? 'west' : 'east'} of the Great Lamp${Math.abs(dy) > 8 ? ` and ${Math.abs(dy)} ${dy > 0 ? 'down' : 'up'}` : ''}. It is on your map.`;
  g.sfx('coin');
  return { text, x: o.x, y: o.y };
}

// ------------------------------------------------------------ saving
export const savePeople = (g) => g.people.map(({ key, x, y, dir, home, li }) => ({ key, x, y, dir, home: home && { ...home }, li }));
export function loadPeople(g, json) {
  g.people = [];
  for (const j of json || []) {
    if (!PEOPLE[j.key] || find(g, j.key)) continue;
    const n = arrive(g, j.key, j.home || null);
    if (Number.isFinite(j.x) && Number.isFinite(j.y) && !hitsSolid(g.world, j.x, j.y, n.w, n.h)) { n.x = j.x; n.y = j.y; }
    n.dir = j.dir || 1; n.li = j.li ?? -1;
  }
  startPeople(g);
}
