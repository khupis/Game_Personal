// World storage and tile rules. Pure data, no rendering.
import { T, W, TILES, WALLS } from '../data/tiles.js';

export const TS = 16;
export const SIZES = {
  small: { w: 900, h: 460, label: 'Small' },
  medium: { w: 1400, h: 600, label: 'Medium' },
  large: { w: 2000, h: 760, label: 'Large' },
};
export const WATER = 0, MAGMA = 1;

export class World {
  constructor(w, h, seed, name = 'Duskmere') {
    this.w = w; this.h = h; this.seed = seed; this.name = name;
    const n = w * h;
    this.tiles = new Uint8Array(n);
    this.walls = new Uint8Array(n);
    this.meta = new Uint8Array(n);      // object cell offset, plant stage, tree info
    this.liq = new Uint8Array(n);       // 0..255
    this.liqType = new Uint8Array(n);   // WATER or MAGMA
    this.seen = new Uint8Array(n);      // explored map
    this.wires = new Uint8Array(n);     // filament, 1 where laid
    this.liar = null;                   // the one sabotaged cell, if any
    this.vaults = [];
    this.shardsHome = 0;
    this.surface = new Int16Array(w);
    this.biome = new Uint8Array(w);     // index into BIOMES
    this.chests = new Map();            // origin index -> slots
    this.zones = { archive: null, fens: [], kilnY: h, furnace: null, isles: [] };
    this.spawn = { x: 0, y: 0 };
    this.lampAt = { x: 0, y: 0 };
    this.horizon = Math.floor(h * 0.36); // no sky below this row
    this.dirty = new Set();              // liquid cells to process
    this.onChange = null;
    this.damage = new Map();
  }
  idx(x, y) { return y * this.w + x; }
  inside(x, y) { return x >= 0 && y >= 0 && x < this.w && y < this.h; }
  tile(x, y) { return this.inside(x, y) ? this.tiles[y * this.w + x] : (y < 0 ? 0 : T.basalt); }
  wall(x, y) { return this.inside(x, y) ? this.walls[y * this.w + x] : 0; }
  def(x, y) { return TILES[this.tile(x, y)]; }
  solid(x, y) {
    if (x < 0 || x >= this.w || y >= this.h) return true;
    if (y < 0) return false;
    return TILES[this.tiles[y * this.w + x]].solid;
  }
  platform(x, y) { const d = this.def(x, y); return d.platform || !!d.top; }
  liquid(x, y) { return this.inside(x, y) ? this.liq[y * this.w + x] : 0; }

  /** Raw set. Keeps liquids awake and tells listeners (map, light) that something changed. */
  set(x, y, id, meta = 0) {
    if (!this.inside(x, y)) return;
    const i = y * this.w + x;
    this.tiles[i] = id;
    this.meta[i] = meta;
    if (TILES[id].solid) this.liq[i] = 0;
    this.wake(x, y);
    this.damage.delete(i);
    if (this.onChange) this.onChange(x, y);
  }
  setWall(x, y, id) {
    if (!this.inside(x, y)) return;
    this.walls[y * this.w + x] = id;
    if (this.onChange) this.onChange(x, y);
  }
  wake(x, y) {
    const i = y * this.w + x, d = this.dirty;
    d.add(i);
    if (x > 0) d.add(i - 1);
    if (x < this.w - 1) d.add(i + 1);
    if (y > 0) d.add(i - this.w);
    if (y < this.h - 1) d.add(i + this.w);
  }

  /** Top-left cell of the object covering (x, y). */
  origin(x, y) {
    const d = this.def(x, y);
    if (d.w === 1 && d.h === 1) return { x, y, d };
    const m = this.meta[this.idx(x, y)] & 63;
    return { x: x - (m % d.w), y: y - Math.floor(m / d.w), d };
  }
  putObject(x, y, id) {
    const d = TILES[id];
    for (let j = 0; j < d.h; j++) for (let i = 0; i < d.w; i++) this.set(x + i, y + j, id, i + j * d.w);
  }
  clearObject(x, y) {
    const o = this.origin(x, y), id = this.tile(x, y);
    for (let j = 0; j < o.d.h; j++) for (let i = 0; i < o.d.w; i++) {
      if (this.tile(o.x + i, o.y + j) === id) this.set(o.x + i, o.y + j, 0);
    }
    return o;
  }

  /** Something an object can stand on. */
  floorAt(x, y) { return this.solid(x, y) || this.platform(x, y); }

  /** Is there room and support for `id` with its top-left at (x, y)? */
  canPlace(x, y, id) {
    const d = TILES[id];
    for (let j = 0; j < d.h; j++) for (let i = 0; i < d.w; i++) {
      const c = this.def(x + i, y + j);
      if (!this.inside(x + i, y + j) || (c.id !== 0 && !c.soft)) return false;
      if (d.solid && d.tex && this.liquid(x, y) > 0 && this.liqType[this.idx(x, y)] === MAGMA) return false;
      if (d.object && !d.solid && this.liquid(x + i, y + j) > 100 && this.liqType[this.idx(x + i, y + j)] === MAGMA) return false;
    }
    if (id === T.candle && this.liquid(x, y) > 60) return false;
    return this.supported(x, y, id);
  }
  supported(x, y, id) {
    const d = TILES[id];
    if (d.anchor === 'floor') {
      for (let i = 0; i < d.w; i++) if (!this.floorAt(x + i, y + d.h)) return false;
      return true;
    }
    if (d.anchor === 'ceil') {
      const up = this.def(x, y - 1);
      return up.solid || up.platform || up.id === id;
    }
    if (d.anchor === 'wall') {
      for (let j = 0; j < d.h; j++) for (let i = 0; i < d.w; i++) if (!this.wall(x + i, y + j)) return false;
      return true;
    }
    if (d.anchor === 'any' || d.solid) {
      if (this.wall(x, y)) return true;
      return this.floorAt(x, y + 1) || this.solid(x, y - 1) || this.solid(x - 1, y) || this.solid(x + 1, y) ||
        this.platform(x - 1, y) || this.platform(x + 1, y) || !!this.def(x, y - 1).platform;
    }
    return true;
  }

  /** Soil a plant is standing on, as a tile key. */
  soilKey(x, y) { return this.def(x, y + 1).key; }

  biomeAt(x) { return BIOMES[this.biome[Math.max(0, Math.min(this.w - 1, x | 0))]]; }

  /** Named place for music, spawns and the map label. */
  zoneAt(tx, ty) {
    tx = Math.max(0, Math.min(this.w - 1, tx | 0)); ty = Math.max(0, Math.min(this.h - 1, ty | 0));
    const z = this.zones;
    if (ty > z.kilnY) return 'kiln';
    const a = z.archive;
    if (a && tx >= a.x && tx < a.x + a.w && ty >= a.y && ty < a.y + a.h && WALLS[this.walls[this.idx(tx, ty)]].key === 'archive_wall') return 'archive';
    for (const f of z.fens) {
      const dx = (tx - f.x) / f.rx, dy = (ty - f.y) / f.ry;
      if (dx * dx + dy * dy < 1.05) return 'fen';
    }
    if (ty < this.surface[tx] - 60 && ty < this.h * 0.14) return 'sky';
    if (ty > this.surface[tx] + 12) return 'cave';
    return 'surface';
  }
}

export const BIOMES = [
  { key: 'fern', name: 'Fernreach', soil: 'loam', turf: 'fernturf', wall: 'loam_wall', tree: 'trunk_pine', grass: 'fernblade', herb: 'bellroot' },
  { key: 'salt', name: 'The Saltpan', soil: 'salt', turf: 'salt', under: 'saltrock', wall: 'salt_wall', tree: 'trunk_spire', grass: null, herb: 'saltbloom' },
  { key: 'rime', name: 'Rimewood', soil: 'rime', turf: 'rime', under: 'ice', wall: 'rime_wall', tree: 'trunk_pale', grass: 'rimeblade', herb: 'rimecap' },
  { key: 'ember', name: 'Ember Orchard', soil: 'ash', turf: 'emberturf', wall: 'ash_wall', tree: 'trunk_char', grass: 'emberblade', herb: 'emberleaf' },
];
export const ZONE_NAMES = { cave: 'The Underdark', fen: 'Glimmerfen', archive: 'The Hollow Archive', kiln: 'The Kiln', sky: 'The High Drift' };
