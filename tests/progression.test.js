// Tries to prove the game cannot be finished, using only the data files and generated worlds.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ITEMS } from '../src/data/items.js';
import { TILES, T } from '../src/data/tiles.js';
import { CREATURES } from '../src/data/creatures.js';
import { RECIPES } from '../src/data/recipes.js';
import { CHESTS, JAR_LOOT } from '../src/data/loot.js';
import { PEOPLE } from '../src/data/people.js';
import { GOALS } from '../src/data/goals.js';
import { BIOMES } from '../src/world/world.js';
import { generate } from '../src/world/gen.js';
import { stepLiquids } from '../src/world/liquid.js';

const START = ['pine_pick', 'pine_hatchet', 'pine_cudgel', 'candle'];
const BOSSES = ['thornback', 'snuffmother', 'index', 'kilnheart'];
const SUMMON = { thornback: 'burr_effigy', snuffmother: 'black_candle', index: 'overdue_notice', kilnheart: 'kindling_key' };
// Rules the data files do not state. The engine has to honour every one of these.
const ENGINE = {
  treeFruit: { trunk_pine: 'glowpod' },   // felling a Lanternpine also drops glowpods
  soilOf: { glazestone: 'fused' },        // made where magma meets water
  afterIndex: ['solace_ore'],             // seeded into deep shale when the Index falls
};

const worlds = new Map();
function world(seed) {
  if (!worlds.has(seed)) {
    const it = generate(seed, 'small');
    let r; do r = it.next(); while (!r.done);
    const count = {};
    for (const id of r.value.tiles) count[TILES[id].key] = (count[TILES[id].key] || 0) + 1;
    worlds.set(seed, { w: r.value, count });
  }
  return worlds.get(seed);
}
const best = (items, kind) => Math.max(0, ...[...items].map((id) => ITEMS[id].tool?.[kind] || 0));

/** Everything a player can ever hold. Returns { items: Map(id -> how), flags, people }. Quantities are ignored here. */
function explore({ start = START, bosses = BOSSES, chests = true, jars = true, shops = true, ban = [], tiles = world(7).count } = {}) {
  const items = new Map(start.map((id) => [id, 'start'])), flags = {}, people = new Set(), stations = new Set([null]);
  let grew = true;
  const get = (id, how) => { if (!items.has(id) && !ban.includes(id)) { items.set(id, how); grew = true; } };
  while (grew) {
    grew = false;
    const pick = best(items.keys(), 'pick'), axe = best(items.keys(), 'axe');
    for (const id of items.keys()) {
      const st = TILES[T[ITEMS[id].place]]?.station;
      if (st && !stations.has(st)) { stations.add(st); grew = true; }
    }
    for (const t of TILES) {
      const fused = ENGINE.soilOf[t.key] === 'fused', late = ENGINE.afterIndex.includes(t.key) && flags.index;
      if (!tiles[t.key] && !fused && !late) continue;
      if (t.fixed || (t.tool === 'axe' ? !axe : pick < Math.max(1, t.power))) continue;
      if (ITEMS[t.drop]) get(t.drop, 'dig ' + t.key);
      if (t.fiber) get('fiber', 'cut ' + t.key);
      if (t.herb) get(t.key, 'pick ' + t.key);
      if (ENGINE.treeFruit[t.key]) get(ENGINE.treeFruit[t.key], 'fell ' + t.key);
      if (t.jar && jars) for (const pool of Object.values(JAR_LOOT)) for (const e of pool) get(e[1], 'jar');
    }
    for (const id of items.keys()) if (ITEMS[id].type === 'seed') get(ITEMS[id].place, 'grow ' + id);
    for (const c of Object.values(CREATURES)) {
      if (!c.where) continue;
      for (const [id, chance] of c.drops) if (chance > 0) get(id, 'hunt ' + c.key);
      if (c.coins[1] > 0) get('glint', 'hunt ' + c.key);
    }
    if (chests) for (const [k, c] of Object.entries(CHESTS)) for (const id of [...c.main, ...c.extra.map((e) => e[1])]) get(id, k + ' chest');
    for (const r of RECIPES) if (stations.has(r.station) && Object.keys(r.need).every((id) => items.has(id))) get(r.out, 'make at ' + (r.station || 'hand'));
    for (const b of bosses) {
      if (flags[b] || !items.has(SUMMON[b])) continue;
      const c = CREATURES[b];
      flags[b] = true; grew = true;
      for (const id of [c.shard, ...c.drops.map((d) => d[0]), ...c.oneOf, ...c.bonus]) get(id, 'beat ' + b);
    }
    if (items.has('blast_jar')) flags.gotBlast = true;
    const g = { flags, player: { waxMax: items.has('waxcomb') ? 120 : 100 }, countLit: () => 3 };
    if (shops && items.has('glint')) for (const [k, p] of Object.entries(PEOPLE)) {
      if (!p.when(g)) continue;
      people.add(k);
      for (const [id, when] of p.shop) if (!when || when(g)) get(id, 'buy from ' + p.name);
    }
  }
  return { items, flags, people, stations };
}
const STRICT = { chests: false, jars: false, shops: false }; // no luck, no money

/** Raw materials for a shopping list, crafting everything that has a recipe and is not in `raw`. */
function bill(list, raw) {
  const need = {}, spare = {};
  const want = (id, n) => {
    const s = Math.min(spare[id] || 0, n);
    if (s) { spare[id] -= s; n -= s; }
    if (!n) return;
    const r = raw.has(id) ? null : RECIPES.find((q) => q.out === id);
    if (!r) { need[id] = (need[id] || 0) + n; return; }
    const times = Math.ceil(n / r.n);
    spare[id] = (spare[id] || 0) + times * r.n - n;
    for (const k in r.need) want(k, r.need[k] * times);
  };
  for (const [id, n] of list) want(id, n);
  return need;
}
const RAW = new Set(['pine_plank', 'charcoal', 'tallow', 'fiber', 'glowpod']);
const PATH = [['workbench', 1], ['smelter', 1], ['forge', 1], ['alembic', 1], ['verdite_pick', 1], ['greyiron_pick', 1], ['violane_pick', 1],
  ['burr_effigy', 1], ['black_candle', 1], ['overdue_notice', 1], ['kindling_key', 1]];

/** Cells reachable from spawn if you may dig anything a pick of this power can break. -1 means no digging. */
function flood(w, power) {
  const seen = new Uint8Array(w.w * w.h), stack = [w.idx(w.spawn.x, w.spawn.y)];
  seen[stack[0]] = 1;
  while (stack.length) {
    const i = stack.pop(), x = i % w.w, y = (i / w.w) | 0;
    for (const [X, Y] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
      if (!w.inside(X, Y) || seen[w.idx(X, Y)]) continue;
      const d = w.def(X, Y);
      if (d.solid && d.power > power) continue;
      seen[w.idx(X, Y)] = 1; stack.push(w.idx(X, Y));
    }
  }
  return seen;
}

test('every id in drops, chests, jars, shops and rewards is a real item', () => {
  const bad = [], see = (id, where) => { if (!ITEMS[id]) bad.push(`${id} (${where})`); };
  for (const c of Object.values(CREATURES)) for (const id of [...c.drops.map((d) => d[0]), ...(c.oneOf || []), ...(c.bonus || []), ...(c.shard ? [c.shard] : [])]) see(id, c.key);
  for (const [k, c] of Object.entries(CHESTS)) { for (const id of [...c.main, ...c.extra.map((e) => e[1])]) see(id, k); assert.ok(TILES[T[c.tile]].chest, k + ' chest tile'); }
  for (const [k, pool] of Object.entries(JAR_LOOT)) for (const e of pool) see(e[1], k + ' jar');
  for (const [k, p] of Object.entries(PEOPLE)) for (const [id] of p.shop) see(id, k);
  for (const g of GOALS) for (const [id] of g.reward) see(id, 'goal ' + g.id);
  for (const id in ITEMS) if (ITEMS[id].place && T[ITEMS[id].place] === undefined) bad.push(`${id} places unknown tile`);
  assert.deepEqual(bad, []);
});

test('every ordinary creature has somewhere to appear', () => {
  const zones = ['surface', 'cave', 'archive', 'kiln', 'fen', 'sky'], biomes = BIOMES.map((b) => b.key);
  const bad = Object.values(CREATURES).filter((c) => (c.where ? !zones.includes(c.where.zone) || !(c.where.weight > 0) || (c.where.biome && !biomes.includes(c.where.biome)) : c.drops.length && !c.boss));
  assert.deepEqual(bad.map((c) => c.key), []);
});

test('each pick can be earned with the one before it, without luck or money', () => {
  const ladder = ['pine_pick', 'verdite_pick', 'greyiron_pick', 'violane_pick', 'cinder_pick'];
  for (let i = 1; i < ladder.length; i++) {
    const later = Object.keys(ITEMS).filter((id) => (ITEMS[id].tool?.pick || 0) >= ITEMS[ladder[i]].tool.pick && id !== ladder[i]);
    assert.ok(explore({ ...STRICT, ban: later }).items.has(ladder[i]), `${ladder[i]} cannot be made from ${ladder[i - 1]}`);
  }
});

test('the bosses fall in order, each reachable from the ones before, without luck or money', () => {
  BOSSES.forEach((b, i) => {
    const before = explore({ ...STRICT, bosses: BOSSES.slice(0, i) });
    assert.ok(before.items.has(SUMMON[b]), `${SUMMON[b]} is out of reach before ${b}`);
  });
  const end = explore(STRICT);
  for (const b of BOSSES) assert.ok(end.items.has(CREATURES[b].shard), `no shard from ${b}`);
  assert.equal(new Set(BOSSES.map((b) => CREATURES[b].shard)).size, 4);
});

test('solace waits for the Index, and is then minable', () => {
  assert.equal(explore({ bosses: ['thornback', 'snuffmother'] }).items.has('solace_ore'), false);
  assert.ok(explore({ ...STRICT, bosses: BOSSES.slice(0, 3) }).items.has('solace_pick'));
});

test('every item can be obtained somehow', () => {
  const { items } = explore();
  assert.deepEqual(Object.keys(ITEMS).filter((id) => !items.has(id)), []);
});

test('every recipe can be made, and every townsfolk moves in', () => {
  const { items, stations, people } = explore();
  const stuck = RECIPES.filter((r) => !stations.has(r.station) || Object.keys(r.need).some((id) => !items.has(id)));
  assert.deepEqual(stuck.map((r) => r.out), []);
  assert.deepEqual(Object.keys(PEOPLE).filter((k) => !people.has(k)), []);
});

test('every goal in the Ledger can be ticked', () => {
  const { items, flags } = explore();
  const g = {
    stats: { misreads: 9, vaults: 9 },
    flags: new Proxy({}, { get: (_, k) => flags[k] || k === 'metDreg' || (k === 'wired' && items.has('filament') && items.has('arc_lamp')) || k === 'sawArchive' || k === 'sawKiln' || (k.startsWith('made_') && items.has(k.slice(5))) || (k.startsWith('seen_') && items.has(k.slice(5))) }),
    player: { count: (id) => (items.has(id) ? 999 : 0), bestPick: () => best(items.keys(), 'pick') },
    countLit: () => 3, townsfolk: () => 6, shards: () => BOSSES.filter((b) => items.has(CREATURES[b].shard)).length,
  };
  assert.deepEqual(GOALS.filter((q) => !q.done(g)).map((q) => q.id), []);
});

test('a player who loses every tool can start again', () => {
  // The hatchet is the risk: only an axe fells trees, and both recipes for one need planks.
  const { items } = explore({ start: ['glint'], chests: false, jars: false });
  assert.ok(items.has('pine_pick'), 'no way back to a pick');
  assert.ok(items.has('pine_hatchet'), 'no way back to a hatchet: nobody sells one and pine_plank needs an axe');
});

for (const seed of [7, 7919, 15838, 39595]) {
  test(`world ${seed}: the way is open and the ground holds enough`, () => {
    const { w, count } = world(seed);
    const bare = flood(w, 30), iron = flood(w, 58), z = w.zones;
    const near = (seen, key) => { for (let i = 0; i < w.tiles.length; i++) if (seen[i] && w.tiles[i] === T[key]) return true; return false; };
    for (const k of ['trunk_pine', 'verdite_ore', 'shale', 'salt', 'clay', 'amber_ore']) assert.ok(near(bare, k), k + ' is cut off from spawn');
    assert.ok(near(flood(w, 42), 'greyiron_ore'), 'greyiron is cut off');
    for (const k of ['violane_ore', 'basalt']) assert.ok(near(iron, k), k + ' is cut off');
    assert.ok(near(flood(w, 84), 'cinder_ore'), 'cinderite is cut off');
    assert.ok(iron[w.idx(z.lectern.x, z.lectern.y)], 'the lectern is sealed in');
    assert.ok(iron[w.idx(z.furnace.x, z.furnace.y - 2)], 'the furnace is sealed in');
    const need = bill(PATH, RAW), have = { amber: count.amber_ore };
    for (const id of ['verdite_ore', 'greyiron_ore', 'violane_ore', 'cinder_ore', 'amber', 'salt', 'clay', 'shale']) {
      const n = have[id] ?? count[id];
      assert.ok(n >= (need[id] || 0) * 2, `${id}: need ${need[id]}, world has ${n}`);
    }
  });
}

test('a world that starts with no glazestone can still make enough for the Cinderite Pick and three Kindling Keys', () => {
  const need = bill([['cinder_pick', 1], ['kindling_key', 3]], RAW).glazestone;
  const { w } = world(15838);
  for (let i = 0; i < w.tiles.length; i++) if (w.tiles[i] === T.glazestone) w.tiles[i] = T.basalt; // pretend the ground held none
  // One shaft at a time from the lowest water in a column to the magma, then keep mining what forms.
  const shafts = [];
  for (let x = 4; x < w.w - 4; x++) {
    let foot = 0, magma = 0, dig = 0;
    for (let y = w.horizon; y < w.h - 5 && !magma; y++) {
      const i = w.idx(x, y);
      if (w.liq[i] > 100) { if (w.liqType[i]) magma = y; else { foot = y; dig = 0; } } else if (w.solid(x, y)) dig++;
    }
    if (foot && magma) shafts.push({ x, foot, magma, dig });
  }
  shafts.sort((a, b) => a.dig - b.dig);
  let got = 0, dug = 0, tries = 0;
  for (const s of shafts.filter((_, i) => i % 30 === 0).slice(0, 6)) {
    if (got >= need) break;
    tries++; dug += s.dig;
    for (let y = s.foot + 1; y < s.magma; y++) if (w.solid(s.x, y)) w.set(s.x, y, 0);
    for (let round = 0; round < 20; round++) {
      const made = [];
      w.onFuse = (x, y) => made.push([x, y]);
      for (let t = 0; t < 2000 && w.dirty.size; t++) stepLiquids(w, t);
      if (!made.length) break;
      for (const [x, y] of made) if (w.tile(x, y) === T.glazestone) { w.set(x, y, 0); got++; }
    }
  }
  worlds.delete(15838);
  assert.ok(got >= need, `need ${need}, made ${got} from ${tries} shafts and ${dug} blocks dug`);
});

test('glazestone is not left to luck', () => {
  // There is no bucket, so a player told to pour magma and water together needs some lying around.
  const need = bill([['cinder_pick', 1], ['kindling_key', 1]], RAW).glazestone;
  const dry = [7919, 15838, 39595].filter((s) => (world(s).count.glazestone || 0) < need);
  assert.deepEqual(dry, [], `these seeds hold fewer than ${need} glazestone`);
});

test('every chest still has its box', () => {
  const lost = [];
  for (const seed of [7, 7919, 15838, 39595]) {
    const { w } = world(seed);
    for (const i of w.chests.keys()) {
      const x = i % w.w, y = (i / w.w) | 0, o = w.origin(x, y);
      if (!o.d.chest || o.x !== x || o.y !== y) lost.push(`${seed}: ${x},${y} is ${o.d.key}`);
    }
  }
  assert.deepEqual(lost, []);
});
