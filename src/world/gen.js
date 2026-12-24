// World generation. A generator function: yields [progress, label] so the title screen can draw a bar.
import { RNG, Noise, clamp, lerp } from '../core/rng.js';
import { T, W, TILES } from '../data/tiles.js';
import { World, SIZES, BIOMES, WATER, MAGMA } from './world.js';
import { stepLiquids } from './liquid.js';
import { rollChest } from '../data/loot.js';

const FERN = 0, SALT = 1, RIME = 2, EMBER = 3;

export function* generate(seed, sizeKey = 'small', name = 'Duskmere') {
  const { w, h } = SIZES[sizeKey];
  const world = new World(w, h, seed, name);
  const rng = new RNG(seed);
  const nA = new Noise(seed + 1), nB = new Noise(seed + 2), nC = new Noise(seed + 3), nD = new Noise(seed + 4);
  const { tiles, walls, liq, liqType, surface, biome } = world;
  const I = (x, y) => y * w + x;
  const area = (w * h) / (900 * 460);
  const kilnY = Math.floor(h * 0.84);
  world.zones.kilnY = kilnY;
  const cx = w >> 1;

  // ------------------------------------------------------------ surface line and biomes
  yield [0.02, 'Laying out the land'];
  const flip = rng.chance(0.5);
  const bands = [[0.0, RIME], [0.19, FERN], [0.3, FERN], [0.62, SALT], [0.81, EMBER]];
  for (let x = 0; x < w; x++) {
    const t = clamp((flip ? w - 1 - x : x) / w + nA.at(x * 0.05, 9) * 0.012, 0, 0.999);
    let b = FERN;
    for (const [at, k] of bands) if (t >= at) b = k;
    biome[x] = b;
  }
  const base = h * 0.27;
  const roughness = [1, 0.35, 1.25, 1.1];
  let rough = 1;
  for (let x = 0; x < w; x++) {
    rough = lerp(rough, roughness[biome[x]], 0.04);
    const flat = clamp((Math.abs(x - cx) - 14) / 40, 0, 1);
    const y = base + (nA.at(x * 0.008, 0) * 16 + nA.at(x * 0.03, 5) * 7 + nA.at(x * 0.1, 7) * 2) * rough * (0.15 + 0.85 * flat);
    surface[x] = Math.floor(y);
  }
  // level ground for the Great Lamp
  const baseY = surface[cx];
  for (let x = cx - 9; x <= cx + 9; x++) surface[x] = baseY;
  let deepest = 0;
  for (let x = 0; x < w; x++) deepest = Math.max(deepest, surface[x]);
  world.horizon = deepest + 10;

  // ------------------------------------------------------------ strata
  yield [0.08, 'Pressing the shale'];
  for (let x = 0; x < w; x++) {
    const top = surface[x];
    const reach = h * (0.17 + nB.at(x * 0.03, 2) * 0.05);
    for (let y = top; y < h; y++) {
      const i = I(x, y), d = y - top;
      const wob = nA.at(y * 0.045, 77) * 14 + nB.at(x * 0.1, y * 0.1) * 5;
      const b = BIOMES[biome[clamp(Math.round(x + wob * clamp(d / 10, 0, 1)), 0, w - 1)]];
      const soil = T[b.soil], under = b.under ? T[b.under] : soil, bw = W[b.wall];
      let t, wl;
      if (y > kilnY + nA.at(x * 0.04, 3) * 6) { t = T.basalt; wl = W.basalt_wall; }
      else if (d < reach) {
        const n = nC.at(x * 0.07, y * 0.09);
        if (d < 5 + nA.at(x * 0.2, 1) * 2) t = soil;
        else t = n > 0.28 + (1 - d / reach) * 0.35 ? T.shale : (d > 9 ? under : soil);
        if (t === soil && b.key === 'fern' && nD.at(x * 0.09, y * 0.13) > 0.52) t = T.clay;
        wl = bw;
      } else {
        const n = nC.at(x * 0.06, y * 0.07);
        const depth = (y - top) / (kilnY - top);
        t = n > 0.2 + depth * 0.35 ? T.loam : T.shale;
        if (t === T.shale && depth > 0.75 && nD.at(x * 0.05, y * 0.05) > 0.35) t = T.basalt;
        wl = t === T.loam ? W.loam_wall : W.shale_wall;
      }
      tiles[i] = t;
      if (d > 1) walls[i] = wl;
    }
  }

  // ------------------------------------------------------------ caves
  yield [0.18, 'Hollowing the caves'];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const top = surface[x], d = y - top;
      if (d < 8) continue;
      const depth = clamp(d / (kilnY - top), 0, 1.2);
      const i = I(x, y);
      if (y > kilnY - 4) {
        const n = nB.at(x * 0.035, y * 0.06) + nD.at(x * 0.1, y * 0.12) * 0.35;
        if (n > -0.04 && y < h - 5) { tiles[i] = 0; walls[i] = nC.at(x * 0.05, y * 0.05) > 0.2 ? W.basalt_wall : 0; }
        continue;
      }
      const s1 = Math.abs(nA.fbm(x * 0.022, y * 0.034 + 40, 3)), s2 = Math.abs(nB.fbm(x * 0.03 + 70, y * 0.045, 3));
      const open = nD.fbm(x * 0.02, y * 0.036 + 11, 3);
      if (s1 < 0.022 + depth * 0.022 || s2 < 0.014 + depth * 0.016 || open > 0.36 - depth * 0.13) {
        tiles[i] = 0;
        if (open > 0.42 - depth * 0.13 && y > world.horizon) walls[i] = 0;
      }
    }
  }
  // tunnels down from the surface, so there is always a way in
  const mouths = Math.round(9 * Math.sqrt(area));
  for (let k = 0; k < mouths; k++) {
    let x = lerp(30, w - 30, (k + rng.range(0.2, 0.8)) / mouths);
    if (Math.abs(x - cx) < 26) x += x < cx ? -30 : 30;
    let y = surface[clamp(x | 0, 0, w - 1)] - 1, a = Math.PI / 2 + rng.range(-0.6, 0.6), r = rng.range(1.8, 2.8);
    const len = rng.int(45, 110) * Math.sqrt(area);
    for (let s = 0; s < len; s++) {
      carve(x, y, r + nA.at(s * 0.2, k * 9) * 0.9);
      a += nB.at(s * 0.08, k * 17) * 0.32;
      a = clamp(a, 0.15, Math.PI - 0.15);
      x = clamp(x + Math.cos(a) * 1.2, 6, w - 7); y += Math.sin(a) * 0.95;
      if (y > kilnY - 20) break;
    }
  }
  function carve(px, py, r) {
    for (let y = Math.floor(py - r); y <= py + r; y++) for (let x = Math.floor(px - r); x <= px + r; x++) {
      if (x < 2 || y < 2 || x > w - 3 || y > h - 6) continue;
      if ((x - px) ** 2 + (y - py) ** 2 <= r * r) tiles[I(x, y)] = 0;
    }
  }

  // ------------------------------------------------------------ Glimmerfens
  yield [0.32, 'Flooding the Glimmerfen'];
  const fenCount = Math.max(3, Math.round(4 * area));
  for (let k = 0; k < fenCount; k++) {
    const f = {
      x: Math.floor(lerp(70, w - 70, (k + rng.range(0.15, 0.85)) / fenCount)),
      y: Math.floor(rng.range(h * 0.46, kilnY - 45)), rx: rng.int(34, 52), ry: rng.int(18, 27),
    };
    world.zones.fens.push(f);
    for (let y = f.y - f.ry; y <= f.y + f.ry; y++) for (let x = f.x - f.rx; x <= f.x + f.rx; x++) {
      if (!world.inside(x, y) || x < 3 || x > w - 4) continue;
      const q = ((x - f.x) / f.rx) ** 2 + ((y - f.y) / f.ry) ** 2 + nC.at(x * 0.12, y * 0.12) * 0.25;
      if (q > 1) continue;
      const i = I(x, y), n = nD.fbm(x * 0.045, y * 0.085, 3);
      tiles[i] = n > 0.03 || q < 0.1 ? 0 : T.fenmud;
      walls[i] = nB.at(x * 0.07, y * 0.07) > 0.25 ? 0 : W.fen_wall;
    }
  }

  // ------------------------------------------------------------ ores
  yield [0.42, 'Seeding the ore'];
  const vein = (id, x, y, size, into) => {
    let px = x, py = y;
    for (let s = 0; s < size; s++) {
      for (const [dx, dy] of [[0, 0], [1, 0], [0, 1]]) {
        const X = px + dx, Y = py + dy;
        if (world.inside(X, Y) && into.has(tiles[I(X, Y)])) tiles[I(X, Y)] = id;
      }
      px += rng.int(-1, 1); py += rng.int(-1, 1);
    }
  };
  const soft = new Set([T.loam, T.shale, T.clay, T.saltrock, T.ice, T.rime, T.ash, T.salt, T.fenmud]);
  const rock = new Set([T.shale, T.basalt, T.saltrock, T.ice, T.fenmud, T.loam]);
  const scatter = (count, y0, y1, fn) => {
    for (let k = 0; k < count * area; k++) fn(rng.int(4, w - 5), rng.int(Math.floor(y0), Math.floor(y1)));
  };
  scatter(230, h * 0.27, h * 0.55, (x, y) => vein(T.verdite_ore, x, y, rng.int(4, 9), soft));
  scatter(210, h * 0.38, h * 0.74, (x, y) => vein(T.greyiron_ore, x, y, rng.int(4, 9), rock));
  scatter(135, h * 0.56, h * 0.86, (x, y) => vein(T.violane_ore, x, y, rng.int(3, 8), rock));
  scatter(260, kilnY + 2, h - 6, (x, y) => vein(T.cinder_ore, x, y, rng.int(3, 7), new Set([T.basalt])));
  // Magma met water here long ago. Enough lies about to smelt the first cinderite without building a waterworks.
  scatter(70, kilnY - 14, h * 0.95, (x, y) => vein(T.glazestone, x, y, rng.int(2, 5), new Set([T.basalt, T.shale])));
  scatter(75, h * 0.3, h * 0.6, (x, y) => vein(T.amber_ore, x, y, rng.int(1, 3), new Set([T.loam, T.ash, T.clay])));

  // ------------------------------------------------------------ liquids
  yield [0.48, 'Letting the water find its level'];
  const pour = (x, y, r, type) => {
    for (let j = -r; j <= r; j++) for (let i = -r * 2; i <= r * 2; i++) {
      const X = x + i, Y = y + j;
      if (world.inside(X, Y) && Y > surface[X] + 2 && !tiles[I(X, Y)]) { liq[I(X, Y)] = 255; liqType[I(X, Y)] = type; world.wake(X, Y); }
    }
  };
  scatter(170, h * 0.36, kilnY - 12, (x, y) => { if (!tiles[I(x, y)]) pour(x, y, rng.int(2, 4), WATER); });
  for (const f of world.zones.fens) for (let k = 0; k < 9; k++) pour(f.x + rng.int(-f.rx, f.rx), f.y + rng.int(0, f.ry), 4, WATER);
  // ponds
  for (let k = 0; k < 8 * area; k++) {
    const x = rng.int(20, w - 20), b = biome[x];
    if (Math.abs(x - cx) < 30 || b === EMBER || b === SALT) continue;
    const r = rng.int(5, 9), y = Math.max(surface[x - r], surface[x + r], surface[x]);
    for (let i = -r; i <= r; i++) {
      const depth = Math.round(Math.sqrt(1 - (i / (r + 0.5)) ** 2) * r * 0.65);
      for (let j = surface[x + i]; j < y + depth; j++) { tiles[I(x + i, j)] = 0; walls[I(x + i, j)] = 0; }
      for (let j = y; j < y + depth; j++) { liq[I(x + i, j)] = 255; world.wake(x + i, j); }
      surface[x + i] = y + Math.max(0, depth);
      if (!tiles[I(x + i, y + depth)]) tiles[I(x + i, y + depth)] = T.loam;
    }
  }
  const magmaTop = Math.floor(lerp(kilnY, h, 0.62));
  for (let y = magmaTop; y < h - 5; y++) for (let x = 2; x < w - 2; x++) {
    if (!tiles[I(x, y)]) { liq[I(x, y)] = 255; liqType[I(x, y)] = MAGMA; world.wake(x, y); }
  }
  for (let pass = 0; pass < 420 && world.dirty.size; pass++) {
    stepLiquids(world, pass, 1e9);
    if (pass % 60 === 59) yield [0.48 + 0.12 * (pass / 420), 'Letting the water find its level'];
  }
  world.dirty.clear();

  // ------------------------------------------------------------ the Hollow Archive
  yield [0.62, 'Shelving the Archive'];
  buildArchive();

  // ------------------------------------------------------------ the Cold Furnace
  yield [0.68, 'Stoking the Kiln'];
  buildFurnace();

  // ------------------------------------------------------------ islands
  yield [0.72, 'Hanging the islands'];
  const isles = Math.max(3, Math.round(3 * area));
  for (let k = 0; k < isles; k++) {
    const x0 = Math.floor(lerp(60, w - 60, (k + rng.range(0.2, 0.8)) / isles)), y0 = rng.int(Math.floor(h * 0.06), Math.floor(h * 0.1)), r = rng.int(13, 21);
    world.zones.isles.push({ x: x0, y: y0 });
    for (let i = -r; i <= r; i++) {
      const e = 1 - (i / r) ** 2, up = Math.round(nA.at((x0 + i) * 0.2, 60) * 1.4), dn = Math.round(e * r * 0.42 + nB.at((x0 + i) * 0.25, 3) * 2);
      for (let j = up; j <= dn; j++) {
        if (e < 0.05) continue;
        const X = x0 + i, Y = y0 + j;
        if (world.inside(X, Y)) tiles[I(X, Y)] = j > dn - 3 || Math.abs(i) > r - 4 ? T.cloudfluff : (j === up ? T.fernturf : T.loam);
      }
    }
    hut(x0 - 4, y0 + Math.round(nA.at(x0 * 0.2, 60) * 1.4) - 1, 9, 6, T.salt_brick, W.salt_brick_wall, 'sky', true);
  }

  // ------------------------------------------------------------ ruins and treasure underground
  yield [0.76, 'Losing some treasure'];
  let placed = 0;
  for (let tries = 0; tries < 900 && placed < 17 * area; tries++) {
    const x = rng.int(20, w - 34), y = rng.int(world.horizon + 12, kilnY - 16);
    if (inArchive(x, y, 16) || !hasFloor(x, y, 10) || built(x, y, 13, 6)) continue;
    const zone = world.zoneAt(x, y);
    hut(x, y, rng.int(9, 13), rng.int(5, 6), T.char_plank, W.ruin_wall, zone === 'fen' ? 'fen' : 'cave', false);
    placed++;
  }
  // vaults: an open porch with an inscription, and a sealed room beyond it
  world.vaults = [];
  for (let tries = 0; tries < 4000 && world.vaults.length < Math.round(5 * area); tries++) {
    const x = rng.int(24, w - 44), y = rng.int(world.horizon + 10, kilnY - 18), VW = 18, VH = 7;
    if (inArchive(x, y, 22) || !hasFloor(x, y, 7) || built(x, y, VW, VH) || world.vaults.some((v) => Math.hypot(v.x - x, v.y - y) < 90)) continue;
    const v = { x, y, w: VW, h: VH, key: rng.int(2, 7), text: rng.int(0, 13), solved: false, ix: x + 4, iy: y - 3, seals: [] };
    for (let j = -VH; j <= 1; j++) for (let i = 0; i < VW; i++) {
      const X = x + i, Y = y + j, k = I(X, Y);
      if (!world.inside(X, Y)) continue;
      const edge = j <= -VH + 1 || j === 1 || i === 0 || i >= VW - 2 || i === 10;
      liq[k] = 0; world.meta[k] = 0; tiles[k] = edge ? T.archive_brick : 0; walls[k] = W.archive_wall;
    }
    for (let j = -2; j <= 0; j++) { tiles[I(x, y + j)] = 0; tiles[I(x + 10, y + j)] = T.seal; v.seals.push([x + 10, y + j]); }
    world.putObject(v.ix, v.iy, T.inscription);
    chest(x + 13, y - 1, y > h * 0.6 ? 'archive' : 'fen');
    world.vaults.push(v);
  }

  let loose = 0;
  for (let tries = 0; tries < 6000 && loose < 26 * area; tries++) {
    const x = rng.int(10, w - 12), y = rng.int(Math.floor(h * 0.3), h - 14);
    const zone = world.zoneAt(x, y);
    if (zone === 'archive' || zone === 'sky' || liq[I(x, y + 1)] || !world.canPlace(x, y, T.chest)) continue;
    if (y < surface[x] + 4) continue;
    const kind = zone === 'kiln' ? 'kiln' : zone === 'fen' ? 'fen' : y > world.horizon + 20 ? 'cave' : 'surface';
    chest(x, y, kind);
    loose++;
  }
  let combs = 0;
  for (let tries = 0; tries < 16000 && combs < 20 * area; tries++) {
    const x = rng.int(10, w - 12), y = rng.int(Math.floor(h * 0.4), kilnY);
    if (liq[I(x, y + 1)] || world.zoneAt(x, y) === 'archive' || !world.canPlace(x, y, T.waxcomb)) continue;
    world.putObject(x, y, T.waxcomb);
    combs++;
  }

  // ------------------------------------------------------------ turf, trees, plants
  yield [0.82, 'Growing the ferns'];
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = I(x, y), t = tiles[i];
    if (t !== T.loam && t !== T.ash && t !== T.fenmud) continue;
    const airy = !TILES[tiles[i - 1]].solid || !TILES[tiles[i + 1]].solid || !TILES[tiles[i - w]].solid || !TILES[tiles[i + w]].solid;
    if (!airy) continue;
    if (t === T.fenmud) tiles[i] = T.fenturf;
    else if (y < surface[x] + 5 && !liq[i - w]) tiles[i] = t === T.loam ? T.fernturf : T.emberturf;
  }
  for (let x = 6; x < w - 6; x++) {
    if (Math.abs(x - cx) < 10) continue;
    const b = BIOMES[biome[x]];
    let y = surface[x] - 1;
    while (y < h - 1 && !world.solid(x, y + 1)) y++;
    if (y > surface[x] + 8 || liq[I(x, y)] || tiles[I(x, y)]) continue;
    const spacing = b.key === 'salt' ? 0.05 : 0.17;
    if (rng.chance(spacing) && growTree(world, x, y, rng)) { x += rng.int(1, 3); continue; }
    if (rng.chance(0.035)) world.set(x, y, T[b.herb], 2);
    else if (b.grass && rng.chance(0.62)) world.set(x, y, b.key === 'fern' && rng.chance(0.14) ? T.flower : T[b.grass], rng.int(0, 7));
  }

  // every biome keeps a few of its own herb, however the dice fell
  for (let b = 0; b < BIOMES.length; b++) for (let n = 0, tries = 0; n < 5 && tries < 900; tries++) {
    const x = rng.int(8, w - 9);
    if (biome[x] !== b || Math.abs(x - cx) < 40) continue;
    let y = surface[x] - 1;
    while (y < h - 1 && !world.solid(x, y + 1)) y++;
    const d = world.def(x, y);
    if (d.id && !d.soft || liq[I(x, y)] || y > surface[x] + 8) continue;
    world.set(x, y, T[BIOMES[b].herb], 2); n++;
  }

  yield [0.88, 'Setting out the rubble'];
  for (let y = 5; y < h - 5; y++) for (let x = 3; x < w - 3; x++) {
    const i = I(x, y);
    if (tiles[i]) continue;
    const under = tiles[i + w], over = tiles[i - w];
    if (y > surface[x] + 3 && TILES[under].solid && under !== T.archive_brick) {
      const fen = under === T.fenturf;
      const r = rng.next();
      if (fen) {
        if (r < 0.34) world.set(x, y, T.fenreed, rng.int(0, 7));
        else if (r < 0.37 && !liq[i]) world.set(x, y, T.fenbulb, 2);
      } else if (!liq[i]) {
        if (r < 0.028) world.set(x, y, T.jar, rng.int(0, 2));
        else if (r < 0.09) world.set(x, y, T.pebbles, rng.int(0, 7));
      }
    } else if (TILES[over].solid) {
      if ((over === T.fernturf || over === T.fenturf) && rng.chance(0.3)) {
        const n = rng.int(2, 7);
        for (let k = 0; k < n && !tiles[I(x, y + k)] && y + k < h - 2; k++) world.set(x, y + k, T.vine, over === T.fenturf ? 1 : 0);
      } else if ((over === T.shale || over === T.basalt || over === T.ice) && y > surface[x] + 6 && rng.chance(0.07)) {
        world.set(x, y, T.stalactite, over === T.ice ? 1 : over === T.basalt ? 2 : 0);
      }
    }
  }

  // ------------------------------------------------------------ Waylamps
  yield [0.93, 'Standing up the Waylamps'];
  world.waylamps = [];
  const lamp = (x, y, lit = false) => {
    for (let i = 0; i < 2; i++) for (let j = 0; j < 4; j++) if (tiles[I(x + i, y + j)]) world.set(x + i, y + j, 0);
    for (let i = 0; i < 2; i++) if (!world.solid(x + i, y + 4)) world.set(x + i, y + 4, y > kilnY ? T.basalt : T.shale_brick);
    world.putObject(x, y, lit ? T.waylamp : T.waylamp_out);
    world.waylamps.push({ x, y, lit, name: lampName(rng, world, x, y) });
  };
  const surfLamps = Math.max(6, Math.round(6 * Math.sqrt(area)));
  for (let k = 0; k < surfLamps; k++) {
    let x = Math.floor(lerp(18, w - 18, (k + 0.5) / surfLamps + rng.range(-0.03, 0.03)));
    if (Math.abs(x - cx) < 60) x = cx + (x < cx ? -62 : 62);
    for (let t = 0; t < 40 && Math.abs(surface[x] - surface[x + 1]) > 1; t++) x++;
    let y = Math.min(surface[x], surface[x + 1]);
    while (y < h - 1 && !(world.solid(x, y) || world.solid(x + 1, y)) && y < surface[x] + 14) y++;
    chopAround(x, y);
    lamp(x, y - 4);
  }
  const deepLamps = Math.round(9 * area);
  for (let k = 0, tries = 0; k < deepLamps && tries < 9000; tries++) {
    const x = rng.int(12, w - 14), y = rng.int(world.horizon + 8, h - 24);
    if (world.zoneAt(x, y) === 'archive' || liq[I(x, y + 3)] || !world.canPlace(x, y, T.waylamp_out)) continue;
    if (world.waylamps.some((l) => Math.hypot(l.x - x, l.y - y) < 70)) continue;
    lamp(x, y); k++;
  }
  // one always waits by the furnace
  const fz = world.zones.furnace;
  lamp(fz.x - 14, fz.y - 4);

  // ------------------------------------------------------------ the Great Lamp and spawn
  yield [0.97, 'Hanging the Great Lamp'];
  for (let x = cx - 9; x <= cx + 9; x++) {
    for (let y = baseY - 14; y < baseY; y++) { tiles[I(x, y)] = 0; world.meta[I(x, y)] = 0; liq[I(x, y)] = 0; walls[I(x, y)] = 0; }
    for (let y = baseY; y < baseY + 5; y++) if (!TILES[tiles[I(x, y)]].solid) tiles[I(x, y)] = T.loam;
    tiles[I(x, baseY)] = Math.abs(x - cx) < 5 ? T.shale_brick : T.fernturf;
  }
  world.putObject(cx - 2, baseY - 7, T.great_lamp);
  world.lampAt = { x: cx - 2, y: baseY - 7 };
  world.spawn = { x: cx + 5, y: baseY - 1 };
  // Dreg's jar, a short walk from the lamp on whichever side is flatter
  const side = Math.abs(surface[cx + 34] - baseY) <= Math.abs(surface[cx - 34] - baseY) ? 1 : -1, jx = cx + side * 34 - 1;
  let jy = h;
  for (let i = -1; i < 7; i++) jy = Math.min(jy, surface[jx + i]);
  chopAround(jx, jy); chopAround(jx + 4, jy);
  for (let i = -1; i < 7; i++) {
    for (let y = jy - 8; y < jy; y++) { const k = I(jx + i, y); if (!TILES[tiles[k]].tree) { tiles[k] = 0; world.meta[k] = 0; } liq[k] = 0; walls[k] = 0; }
    for (let y = jy; y < jy + 10; y++) if (!TILES[tiles[I(jx + i, y)]].solid) tiles[I(jx + i, y)] = T.loam;
    tiles[I(jx + i, jy)] = T.fernturf; surface[jx + i] = jy;
  }
  world.putObject(jx, jy - 3, T.dreg_jar);
  world.zones.jar = { x: jx, y: jy };
  // names are used to travel, so no two may match
  const used = new Set();
  for (const l of world.waylamps) { const plain = l.name; for (let n = 2; used.has(l.name); n++) l.name = `${plain} ${['', '', 'II', 'III', 'IV', 'V', 'VI'][n] || n}`; used.add(l.name); }
  // anything a later step flattened takes its contents with it
  for (const i of [...world.chests.keys()]) if (!world.def(i % w, (i / w) | 0).chest) world.chests.delete(i);
  world.dirty.clear();
  yield [1, 'Done'];
  return world;

  // ============================================================ builders
  function hasFloor(x, y, n) {
    for (let i = 0; i < n; i++) if (!world.solid(x + i, y + 1)) return false;
    return !world.solid(x + (n >> 1), y);
  }
  /** Has something already been put up here? Building over it would leave treasure with no box. */
  function built(x, y, bw, bh) {
    for (let j = -bh; j <= 1; j++) for (let i = 0; i < bw; i++) {
      const d = world.def(x + i, y + j);
      if (d.chest || d.fixed || d.power >= 80 && d.id !== T.glazestone && d.id !== T.cinder_ore) return true;
    }
    return false;
  }
  function inArchive(x, y, pad) {
    const a = world.zones.archive;
    return a && x > a.x - pad && x < a.x + a.w + pad && y > a.y - pad && y < a.y + a.h + pad;
  }
  function chest(x, y, kind) {
    const tile = { surface: T.chest, cave: T.gilt_chest, fen: T.gilt_chest, archive: T.archive_chest, kiln: T.gilt_chest, sky: T.gilt_chest }[kind];
    world.putObject(x, y, tile);
    const slots = new Array(40).fill(null);
    rollChest(rng, kind).forEach((s, i) => (slots[i] = s));
    world.chests.set(I(x, y), slots);
  }
  /** Small building. (x, y) is the left end of the row just above the floor. */
  function hut(x, y, bw, bh, tile, wl, kind, tidy) {
    for (let j = -bh; j <= 1; j++) for (let i = 0; i < bw; i++) {
      const X = x + i, Y = y + j;
      if (!world.inside(X, Y)) continue;
      const edge = i === 0 || i === bw - 1 || j === -bh || j === 1;
      const k = I(X, Y);
      liq[k] = 0; world.meta[k] = 0;
      if (edge) { if (tidy || j === 1 || rng.chance(0.82)) tiles[k] = tile; else tiles[k] = 0; }
      else { tiles[k] = 0; walls[k] = tidy || rng.chance(0.85) ? wl : walls[k]; }
    }
    // doorways on both sides
    for (const i of [0, bw - 1]) for (let j = -2; j <= 0; j++) tiles[I(x + i, y + j)] = 0;
    chest(x + rng.int(2, bw - 5), y - 1, kind);
    const lx = x + bw - 3;
    if (!tiles[I(lx, y)]) world.set(lx, y, T.jar, rng.int(0, 2));
    if (rng.chance(0.6) && TILES[tiles[I(x + (bw >> 1), y - bh)]].solid) world.set(x + (bw >> 1), y - bh + 1, T.hang_lantern);
  }

  function buildArchive() {
    // sits under the fern hills on the Rimewood side, away from spawn
    const cw = 19, ch = 13, cols = 4, rows = 5;
    const W0 = cols * cw + 3, H0 = rows * ch + 16;
    const mid = Math.floor(w * (flip ? 0.76 : 0.24));
    const x0 = clamp(mid - (W0 >> 1), 8, w - W0 - 8);
    const y0 = Math.min(Math.floor(h * 0.47), kilnY - H0 - 6);
    world.zones.archive = { x: x0, y: y0, w: W0, h: H0 };
    for (let y = y0; y < y0 + H0; y++) for (let x = x0; x < x0 + W0; x++) {
      const k = I(x, y);
      tiles[k] = T.archive_brick; walls[k] = W.archive_wall; liq[k] = 0; world.meta[k] = 0;
    }
    const dig = (x, y, rw, rh) => { for (let j = 0; j < rh; j++) for (let i = 0; i < rw; i++) tiles[I(x + i, y + j)] = 0; };
    const room = (c, r) => ({ x: x0 + 3 + c * cw, y: y0 + 3 + r * ch });
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const q = room(c, r); dig(q.x, q.y, cw - 3, ch - 3); }
    // corridors along each floor, shafts between floors
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols - 1; c++) { const q = room(c, r); dig(q.x + cw - 3, q.y + ch - 7, 3, 4); }
    const shafts = [];
    for (let r = 0; r < rows; r++) {
      const cs = rng.shuffle([0, 1, 2, 3]).slice(0, 2);
      for (const c of cs) {
        const q = room(c, r), sx = q.x + rng.int(4, cw - 11);
        dig(sx, q.y + ch - 3, 4, r === rows - 1 ? 4 : 3);
        for (let i = 0; i < 4; i++) world.set(sx + i, q.y + ch - 3, T.platform);
        shafts.push([r, c, sx]);
      }
    }
    // great hall
    const hy = y0 + 3 + rows * ch;
    dig(x0 + 3, hy, W0 - 6, 10);
    const lx = x0 + (W0 >> 1) - 1;
    world.putObject(lx, hy + 8, T.lectern);
    world.zones.lectern = { x: lx, y: hy + 8 };
    for (const px of [x0 + 10, x0 + W0 - 24]) for (let i = 0; i < 14; i++) world.set(px + i, hy + 5, T.platform);
    // furnishing
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const q = room(c, r), floor = q.y + ch - 4, inW = cw - 3;
      const kind = rng.weighted([[3, 'stacks'], [2, 'vault'], [2, 'gallery'], [2, 'spikes']]);
      if (kind === 'stacks') for (let i = 1; i < inW - 2; i += 3) { if (rng.chance(0.75) && world.canPlace(q.x + i, floor - 2, T.bookshelf)) world.putObject(q.x + i, floor - 2, T.bookshelf); }
      if (kind === 'gallery' || kind === 'stacks') for (let i = 2; i < inW - 2; i++) if (!tiles[I(q.x + i, q.y + 4)]) world.set(q.x + i, q.y + 4, T.platform);
      if (kind === 'spikes') for (let i = 3; i < inW - 3; i++) if (rng.chance(0.5) && world.solid(q.x + i, floor + 1) && !tiles[I(q.x + i, floor)]) world.set(q.x + i, floor, T.thorns);
      if ((kind === 'vault' || rng.chance(0.2)) && world.canPlace(q.x + 7, floor - 1, T.archive_chest)) chest(q.x + 7, floor - 1, 'archive');
      if (rng.chance(0.55) && world.canPlace(q.x + (inW >> 1), q.y, T.hang_lantern)) world.set(q.x + (inW >> 1), q.y, T.hang_lantern);
    }
    // tower and shaft from the surface
    const tx = x0 + 3 + cw + 5;
    let sy = surface[tx];
    for (let i = -2; i < 9; i++) sy = Math.min(sy, surface[clamp(tx + i, 0, w - 1)]);
    for (let y = sy - 13; y < y0 + 4; y++) for (let i = -2; i <= 8; i++) {
      const X = tx + i, k = I(X, y);
      const edge = i < 0 || i > 6;
      if (y < sy - 11) { if (i % 3 !== 0 || y === sy - 12) tiles[k] = T.archive_brick; continue; }
      liq[k] = 0; world.meta[k] = 0;
      tiles[k] = edge ? T.archive_brick : 0; walls[k] = W.archive_wall;
    }
    for (let y = y0; y < y0 + 4; y++) for (let i = 0; i <= 6; i++) tiles[I(tx + i, y)] = 0;
    for (let y = sy, n = 0; y < y0 + 2; y += 6, n++) for (let i = 0; i < 4; i++) world.set(tx + i + (n % 2 ? 3 : 0), y, T.platform);
    for (const i of [-2, -1, 7, 8]) for (let j = 1; j <= 3; j++) tiles[I(tx + i, sy - j)] = 0;
    for (let i = -2; i <= 8; i++) for (let y = sy; y < surface[clamp(tx + i, 0, w - 1)] + 2; y++) if (!tiles[I(tx + i, y)] && (i < 0 || i > 6)) tiles[I(tx + i, y)] = T.archive_brick;
    for (let i = -2; i <= 8; i++) surface[clamp(tx + i, 0, w - 1)] = sy;
    world.zones.tower = { x: tx + 3, y: sy };
  }

  function buildFurnace() {
    const fx = cx + rng.int(-60, 60), aw = 62, ah = 24, x0 = fx - (aw >> 1), yb = Math.floor(lerp(kilnY, h, 0.6));
    for (let j = -ah; j <= 3; j++) for (let i = 0; i < aw; i++) {
      const k = I(x0 + i, yb + j), arch = Math.abs(i - aw / 2) / (aw / 2);
      if (j > 0) { tiles[k] = T.firebrick; }
      else if (j > -ah * (1 - arch ** 3 * 0.6)) { tiles[k] = 0; walls[k] = W.firebrick_wall; }
      else continue;
      liq[k] = 0; world.meta[k] = 0;
    }
    for (const [px, py] of [[4, -6], [44, -6], [18, -11], [30, -11]]) for (let i = 0; i < 14; i++) world.set(x0 + px + i, yb + py, T.platform);
    world.putObject(fx - 2, yb - 3, T.cold_furnace);
    world.zones.furnace = { x: fx, y: yb + 1, x0, w: aw };
    for (let i = -8; i < aw + 8; i++) for (let j = -4; j <= 0; j++) {
      const X = x0 + i;
      if ((i < 0 || i >= aw) && world.inside(X, yb + j)) { tiles[I(X, yb + j)] = 0; liq[I(X, yb + j)] = 0; }
      if ((i < 0 || i >= aw) && world.inside(X, yb + 1)) tiles[I(X, yb + 1)] = T.firebrick;
    }
  }

  function chopAround(x, y) {
    for (let i = -2; i <= 3; i++) for (let j = 1; j < 26; j++) {
      const X = x + i, Y = y - j;
      if (world.inside(X, Y) && TILES[tiles[I(X, Y)]].tree) { tiles[I(X, Y)] = 0; world.meta[I(X, Y)] = 0; }
    }
  }
}

function lampName(rng, world, x, y) {
  const zone = world.zoneAt(x, y), b = world.biomeAt(x).key;
  const first = {
    fern: ['Bracken', 'Hollybush', 'Greenmantle', 'Thistle'], salt: ['Brine', 'Whitepan', 'Bittern', 'Glasswort'],
    rime: ['Hoar', 'Palebark', 'Coldharbour', 'Sleet'], ember: ['Clinker', 'Redleaf', 'Smoulder', 'Cinderby'],
    cave: ['Low', 'Echo', 'Dripstone', 'Blind', 'Undershale', 'Lantern'], fen: ['Reedmarsh', 'Glim', 'Bluewater', 'Mire'],
    kiln: ['Slag', 'Bellows', 'Redhearth', 'Crucible'], sky: ['High'], archive: ['Quiet'],
  }[zone === 'surface' ? b : zone];
  return rng.pick(first) + ' ' + rng.pick(['Cross', 'Turn', 'Rest', 'Gate', 'Steps', 'End', 'Post', 'Corner']);
}

/** Tree at (x, y), the cell above the soil. Trunk meta: 1 = base, 2 = top, bits 2+ = variant. */
export function growTree(world, x, y, rng) {
  const kind = { fernturf: 'trunk_pine', loam: 'trunk_pine', salt: 'trunk_spire', rime: 'trunk_pale', emberturf: 'trunk_char', ash: 'trunk_char' }[world.soilKey(x, y)];
  if (!kind) return false;
  const height = kind === 'trunk_spire' ? rng.int(2, 6) : rng.int(6, 14);
  for (let j = 0; j < height + 3; j++) {
    for (let i = -1; i <= 1; i++) {
      const d = world.def(x + i, y - j);
      if (d.id !== 0 && !(d.soft && j === 0) && !(i === 0 && d.key === 'sapling')) return false;
    }
  }
  const v = rng.int(0, 3) << 2;
  for (let j = 0; j < height; j++) world.set(x, y - j, T[kind], (j === 0 ? 1 : j === height - 1 ? 2 : 0) | v);
  return true;
}
