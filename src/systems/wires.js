// Filament: light treated as current. Pure logic, no drawing.
//
// Touching filament cells form a net. Nets joined by gates, sensors or one big lamp form a circuit,
// and a circuit shares a single supply, so building too much dims all of it.
// A device is wired when filament runs through its own cell. Gates and sensors break the line:
//   gate    reads the nets to its left and right, drives the net below it one beat later
//   sensor  passes current between all its neighbours, but only while it is triggered
import { T, TILES } from '../data/tiles.js';

const PACE = 6;                                    // ticks between updates
const SUPPLY = { waylamp: 12, great_lamp: 8, amber_cell: 4 };
const PER_SHARD = 8, BATTERY = 6, BOOST = 1.5;
const LOAD = { arc_lamp: 1, arc_post: 3 };
const SENSOR = { ear: true, eye: true, plate: true };
const EAR_REACH = 8, EYE_DARK = 0.3;
const COOL = 0.2;                                  // lamps fade instead of snapping off, so fast loops shimmer rather than strobe
const STRIKE_DARK = 120, STRIKE_REST = 300, STRIKE_LEVEL = 0.5;
const LIAR_NET = 12, LIAR_REACH = 40, LIAR_QUIET = 18000, BOOST_TIME = 3600;
const WRONG = 0.3, WRONG_HOLD = 30;                // a flickering net changes its story at most twice a second
const CRACKLE = 5;

/** Gate settings in tapping order. The number after BEAT is one full on-and-off cycle in seconds. */
export const RULES = ['EITHER', 'BOTH', 'NOT', 'ODD', 'HOLD', 'BEAT 0.4', 'BEAT 0.8', 'BEAT 1.6', 'BEAT 3.2'];
const HOLD = 4, BEAT = 5, HALF = [12, 24, 48, 96]; // half cycles in ticks
const SET = 15, HELD = 16;                         // meta layout: low bits are the setting, then the HOLD memory

// What a cell is good for, used to find a cut that somebody would notice.
const SOURCE = 1, DRIVEN = 2, DRAWS = 4, SENSES = 8;

export class Wires {
  constructor(world, lookup = (x, y) => world.def(x, y).key) {
    this.world = world; this.lookup = lookup;
    if (!world.wires) world.wires = new Uint8Array(world.w * world.h);
    if (world.liar === undefined) world.liar = null;
    this.cells = new Set();                        // every wired cell, so rebuilding never scans the world
    for (let i = 0; i < world.wires.length; i++) if (world.wires[i]) this.cells.add(i);
    this.strikes = [];
    this.netOf = new Map(); this.nets = []; this.circuits = [];
    this.gates = new Map(); this.sensors = new Map(); this.sources = [];
    this.glow = new Map(); this.list = [];         // lamp and post state outlives a rebuild
    this.marks = new Map(); this.near = new Set();
    this.dirty = true; this.last = null; this.visible = null; this.knownLiar = null;
    this.quiet = 0; this.boost = null;             // countdowns, so a save does not care where the clock restarts
    this.wrong = false; this.wrongFor = 0;
  }

  // The filament layer itself is saved with the world. This is the rest.
  toJSON() { return { liar: this.world.liar && { ...this.world.liar }, quiet: this.quiet, boost: this.boost && { ...this.boost } }; }
  static from(json, world, lookup) {
    const s = new Wires(world, lookup);
    if (json) { world.liar = json.liar || null; s.quiet = json.quiet || 0; s.boost = json.boost || null; }
    return s;
  }

  // ------------------------------------------------------------ laying it
  at(x, y) { return this.world.inside(x, y) ? this.world.idx(x, y) : -1; }
  has(x, y) { const i = this.at(x, y); return i >= 0 && this.world.wires[i] === 1; }
  add(x, y) {
    const i = this.at(x, y);
    if (i < 0 || this.world.wires[i]) return false;
    this.world.wires[i] = 1; this.cells.add(i); this.dirty = true;
    return true;
  }
  remove(x, y) {
    if (!this.has(x, y)) return false;
    const i = this.at(x, y);
    this.world.wires[i] = 0; this.cells.delete(i); this.dirty = true;
    // Ripping the Liar out works too. It earns the peace but not the bonus.
    if (this.isLiar(x, y)) { this.world.liar = null; this.quiet = LIAR_QUIET; }
    return true;
  }
  touch(x, y) {
    if (this.has(x, y) || this.has(x - 1, y) || this.has(x + 1, y) || this.has(x, y - 1) || this.has(x, y + 1)) this.dirty = true;
  }

  // ------------------------------------------------------------ reading it
  /** Brightness of a lamp or post, 0 when it is not wired. */
  level(x, y) {
    const i = this.at(x, y);
    if (i < 0) return 0;
    const l = this.glow.get(this.originOf(i, this.key(i)));
    return l && l.wired ? l.level : 0;
  }
  /** Every wired lamp and post. The same objects each call, updated in place. */
  lamps() { return this.list; }
  /** Is current passing here? Also answers for gates and sensors. */
  live(x, y) {
    const i = this.at(x, y), net = this.netOf.get(i), part = this.gates.get(i) || this.sensors.get(i);
    return net ? net.on : !!part && part.on;
  }
  probe(x, y) {
    const i = this.at(x, y);
    this.settle();
    if (i < 0 || (!this.world.wires[i] && !this.gates.has(i) && !this.sensors.has(i))) return 'none';
    if (this.isLiar(x, y)) return 'liar';
    if (this.near.has(i)) return 'near';
    return this.live(x, y) ? 'live' : 'dead';
  }
  gateRule(x, y) {
    const i = this.at(x, y);
    return i >= 0 && this.key(i) === 'gate' ? RULES[(this.world.meta[i] & SET) % RULES.length] : null;
  }
  cycleGate(x, y) {
    if (!this.gateRule(x, y)) return null;
    const i = this.at(x, y);
    this.world.meta[i] = ((this.world.meta[i] & SET) + 1) % RULES.length; // also forgets what HOLD was holding
    return this.gateRule(x, y);
  }

  // ------------------------------------------------------------ Liars
  isLiar(x, y) { const l = this.world.liar; return !!l && l.x === x && l.y === y; }
  mend(x, y) {
    if (!this.isLiar(x, y)) return false;
    this.world.liar = null; this.dirty = true;
    this.quiet = LIAR_QUIET; this.boost = { x, y, left: BOOST_TIME };
    return true;
  }
  /** A Snuffer at (x, y) sabotages the net it is standing on or beside. */
  plant(x, y, tick, rand) {
    if (this.world.liar || this.quiet > 0 || (this.visible && !this.visible(x, y))) return false;
    this.settle();
    let net = null;
    for (const [dx, dy] of [[0, 0], [0, 1], [0, -1], [-1, 0], [1, 0]]) net = net || this.netOf.get(this.at(x + dx, y + dy));
    if (!net || net.cells.length < LIAR_NET) return false;
    const bits = this.bitsOf(net.cells);
    // A dead or empty net has nothing to lie about.
    if (!(bits & (DRAWS | SENSES)) || !this.sources.some((s) => s.nets[0].circuit === net.circuit)) return false;
    const W = this.world.w;
    const close = net.cells.filter((i) => Math.abs((i % W) - x) + Math.abs(Math.floor(i / W) - y) <= LIAR_REACH);
    const bare = close.filter((i) => !this.marks.get(i)), spots = bare.length ? bare : close;
    const pick = (list) => list[Math.floor(rand() * list.length)];
    const kinds = ['flicker'];
    if (!(bits & SOURCE)) kinds.push('stuck');     // a net with its own source is always on, so nobody would notice
    const cuts = [];
    for (let n = 0; n < 12; n++) { const i = pick(spots); if (this.starves(net, i, bits)) { cuts.push(i); break; } }
    if (cuts.length) kinds.push('cut');
    const kind = pick(kinds), i = kind === 'cut' ? cuts[0] : pick(spots);
    this.world.liar = { x: i % W, y: Math.floor(i / W), kind, since: tick };
    this.wrong = false; this.wrongFor = 0; this.dirty = true;
    return true;
  }
  bitsOf(cells) { let b = 0; for (const i of cells) b |= this.marks.get(i) || 0; return b; }
  /** Would a cut at `cut` leave something without current? */
  starves(net, cut, bits) {
    const fed = bits & (SOURCE | DRIVEN) ? SOURCE | DRIVEN : SENSES, wants = (DRAWS | SENSES) & ~fed;
    const seen = new Set([cut]);
    for (const start of this.around(cut)) {
      if (seen.has(start) || this.netOf.get(start) !== net) continue;
      const side = [start]; seen.add(start);
      for (let k = 0; k < side.length; k++) for (const j of this.around(side[k])) if (!seen.has(j) && this.netOf.get(j) === net) { seen.add(j); side.push(j); }
      const b = this.bitsOf(side);
      if ((b & wants) && !(b & fed)) return true;
    }
    return false;
  }

  // ------------------------------------------------------------ working out what is joined to what
  key(i) { return this.lookup(i % this.world.w, Math.floor(i / this.world.w)); }
  around(i) {
    const w = this.world.w, x = i % w, out = [];
    if (x > 0) out.push(i - 1);
    if (x < w - 1) out.push(i + 1);
    if (i >= w) out.push(i - w);
    if (i + w < w * this.world.h) out.push(i + w);
    return out;
  }
  /** Top-left cell of a wide object, so a Waylamp crossed by four cells still counts once. */
  originOf(i, key) {
    const d = TILES[T[key]];
    if (!d || d.w * d.h === 1) return i;
    const m = this.world.meta[i] & 63;
    return i - (m % d.w) - Math.floor(m / d.w) * this.world.w;
  }
  conducts(i) {
    if (!this.world.wires[i]) return false;
    const l = this.world.liar, k = this.key(i);
    return k !== 'gate' && !SENSOR[k] && !(l && l.kind === 'cut' && this.world.idx(l.x, l.y) === i);
  }
  settle() { if (this.dirty || this.knownLiar !== this.world.liar) this.rebuild(); }
  rebuild() {
    const w = this.world, before = this.netOf, things = new Map();
    const gates = new Map(), sensors = new Map(), mark = (i, b) => { if (this.netOf.has(i)) this.marks.set(i, (this.marks.get(i) || 0) | b); };
    this.dirty = false; this.knownLiar = w.liar;
    this.netOf = new Map(); this.nets = []; this.marks = new Map();
    for (const i of this.cells) {
      if (this.netOf.has(i) || !this.conducts(i)) continue;
      // Remember whether it was live, or every edit would make gates hiccup for a beat.
      const was = before.get(i), net = { cells: [i], on: !!was && was.on, fed: false, up: null, circuit: null };
      this.netOf.set(i, net); this.nets.push(net);
      for (let k = 0; k < net.cells.length; k++) for (const j of this.around(net.cells[k])) {
        if (!this.netOf.has(j) && this.conducts(j)) { this.netOf.set(j, net); net.cells.push(j); }
      }
    }
    for (const [i, net] of this.netOf) {
      const key = this.key(i);
      if (SUPPLY[key] || LOAD[key]) {
        const o = this.originOf(i, key), d = things.get(o) || { i: o, key, nets: [] };
        if (!d.nets.includes(net)) d.nets.push(net);
        things.set(o, d); mark(i, LOAD[key] ? DRAWS : SOURCE);
      }
      for (const j of this.around(i)) {
        const k = this.key(j), x = j % w.w, y = Math.floor(j / w.w);
        if (k === 'gate' && !gates.has(j)) {
          const l = this.at(x - 1, y), r = this.at(x + 1, y), down = this.at(x, y + 1), was2 = this.gates.get(j);
          gates.set(j, { i: j, left: this.netOf.get(l), right: this.netOf.get(r), to: this.netOf.get(down), on: !!was2 && was2.on, next: false });
          mark(l, DRAWS); mark(r, DRAWS); mark(down, DRIVEN);
        } else if (SENSOR[k]) {
          const s = sensors.get(j) || { x, y, kind: k, nets: [], on: !!this.sensors.get(j) && this.sensors.get(j).on };
          if (!s.nets.includes(net)) s.nets.push(net);
          sensors.set(j, s); mark(i, SENSES);
        }
      }
    }
    this.gates = gates; this.sensors = sensors;
    this.group([...[...things.values()].map((d) => d.nets), ...[...gates.values()].map((g) => [g.left, g.right, g.to].filter(Boolean)), ...[...sensors.values()].map((s) => s.nets)]);

    this.sources = []; this.list = [];
    for (const l of this.glow.values()) l.wired = false;
    for (const d of things.values()) {
      if (SUPPLY[d.key]) { this.sources.push(d); continue; }
      let l = this.glow.get(d.i);
      if (!l || l.kind !== d.key) l = { x: d.i % w.w, y: Math.floor(d.i / w.w), level: 0, kind: d.key, dark: 0, rest: l ? l.rest : 0 };
      l.wired = true; l.nets = d.nets;
      this.glow.set(d.i, l); this.list.push(l);
    }
    this.near = new Set();
    if (w.liar) {
      let edge = [w.idx(w.liar.x, w.liar.y)];
      for (let n = 0; n < CRACKLE; n++) {
        edge = edge.flatMap((i) => this.around(i)).filter((j) => this.conducts(j) && !this.near.has(j));
        for (const j of edge) this.near.add(j);
      }
    }
  }
  group(links) {
    const root = (n) => { while (n.up) n = n.up; return n; };
    for (const nets of links) for (const n of nets) { const a = root(nets[0]), b = root(n); if (a !== b) b.up = a; }
    this.circuits = [];
    for (const n of this.nets) {
      const r = root(n);
      if (!r.circuit) this.circuits.push(r.circuit = { supply: 0, load: 0 });
      n.circuit = r.circuit;
    }
  }

  // ------------------------------------------------------------ running it
  step(tick, env) {
    if (this.last !== null && tick >= this.last && tick - this.last < PACE) return;
    const dt = this.last === null || tick < this.last ? PACE : tick - this.last;
    this.last = tick; this.visible = env.visible;
    this.quiet = Math.max(0, this.quiet - dt);
    if (this.boost && (this.boost.left -= dt) <= 0) this.boost = null;
    this.settle();

    // All gates read the last beat before any of them writes this one.
    for (const g of this.gates.values()) g.next = this.decide(g, tick);
    for (const g of this.gates.values()) g.on = g.next;
    for (const s of this.sensors.values()) s.on = this.sense(s, env);

    for (const c of this.circuits) c.supply = c.load = 0;
    for (const n of this.nets) n.fed = false;
    for (const s of this.sources) {
      s.nets[0].circuit.supply += SUPPLY[s.key] + (s.key === 'great_lamp' ? PER_SHARD * (this.world.shardsHome || 0) : 0);
      for (const n of s.nets) n.fed = true;
    }
    const hand = env.battery && this.netOf.get(this.at(env.battery.x, env.battery.y));
    if (hand) { hand.circuit.supply += BATTERY; hand.fed = true; }
    const mended = this.boost && this.netOf.get(this.at(this.boost.x, this.boost.y));
    if (mended) mended.circuit.supply *= BOOST;
    for (const g of this.gates.values()) if (g.on && g.to) g.to.fed = true;
    this.flow(dt, env.rand);
    this.shine(dt);
  }
  decide(g, tick) {
    const meta = this.world.meta, set = (meta[g.i] & SET) % RULES.length;
    const l = !!g.left && g.left.on, r = !!g.right && g.right.on;
    if (set >= BEAT) return (l || r || (!g.left && !g.right)) && Math.floor(tick / HALF[set - BEAT]) % 2 === 0;
    if (set === HOLD) {                            // left sets, right clears, and clearing wins
      if (r) meta[g.i] &= ~HELD; else if (l) meta[g.i] |= HELD;
      return !!(meta[g.i] & HELD);
    }
    // NOT listens on the left. With nothing there it listens on the right, otherwise the right may bring power.
    return [l || r, l && r, g.left ? !l : !r, l !== r][set];
  }
  sense(s, env) {
    if (s.kind === 'ear') return !!env.creatureNear(s.x, s.y, EAR_REACH);
    if (s.kind === 'plate') return !!env.weightAt(s.x, s.y);
    const light = env.lightAt(s.x, s.y);
    if (light === null || light === undefined) return s.on; // outside the lit box, so keep the last answer
    if (light < EYE_DARK) return true;
    // An Eye looks past arc lamps. Otherwise it would see the lamp it just lit and put it out again, forever.
    let own = 0;
    for (const l of this.list) if (l.kind === 'arc_lamp') own = Math.max(own, l.level * 1.1 * 0.92 ** (Math.abs(l.x - s.x) + Math.abs(l.y - s.y)));
    return light <= own + 0.05;
  }
  flow(dt, rand) {
    const l = this.world.liar, liar = l && l.kind !== 'cut' ? this.netOf.get(this.world.idx(l.x, l.y)) : null;
    this.spread(liar && l.kind === 'stuck' ? liar : null, true);
    if (liar && l.kind === 'flicker') {
      if ((this.wrongFor -= dt) <= 0) { this.wrong = rand() < WRONG; this.wrongFor = WRONG_HOLD; }
      if (this.wrong) this.spread(liar, !liar.on);
    }
    for (const n of this.nets) if (!n.circuit.supply) n.on = false;
  }
  /** Push current through closed sensors. `liar` says `claim` whatever its neighbours think. */
  spread(liar, claim) {
    const open = [];
    for (const n of this.nets) { n.on = n === liar ? claim : n.fed; if (n.on) open.push(n); }
    const shut = [...this.sensors.values()].filter((s) => s.on && s.nets.length > 1);
    while (open.length) {
      const n = open.pop();
      for (const s of shut) if (s.nets.includes(n)) for (const m of s.nets) if (!m.on && m !== liar) { m.on = true; open.push(m); }
    }
  }
  shine(dt) {
    const fed = (l) => l.nets.find((n) => n.on);
    for (const l of this.list) { const n = fed(l); if (n) n.circuit.load += LOAD[l.kind]; }
    for (const [i, l] of this.glow) {
      l.rest = Math.max(0, l.rest - dt);
      if (!l.wired) { l.level = 0; l.dark = 0; if (!l.rest) this.glow.delete(i); continue; } // rewiring a lamp must not refresh its Strike
      const n = fed(l), want = n ? Math.min(1, n.circuit.supply / n.circuit.load) : 0;
      if (want > 0) {
        if (l.kind === 'arc_lamp' && l.dark >= 0 && l.dark + dt >= STRIKE_DARK && !l.rest && want >= STRIKE_LEVEL) { this.strikes.push({ x: l.x, y: l.y }); l.rest = STRIKE_REST; }
        l.dark = -1;                               // -1 while lit
      } else l.dark = l.dark < 0 ? 0 : l.dark + dt;
      l.level = l.kind === 'arc_lamp' ? Math.max(want, Math.min(1, l.level) - COOL, 0) : want;
    }
  }
}
