// Cellular water and magma. Only cells in world.dirty are looked at.
import { T, TILES } from '../data/tiles.js';
import { WATER, MAGMA } from './world.js';

export function stepLiquids(world, tick, budget = 5000) {
  if (!world.dirty.size) return 0;
  const { w, h, liq, liqType, tiles } = world;
  const list = Array.from(world.dirty);
  // bottom rows first so columns fall together
  list.sort((a, b) => b - a);
  world.dirty.clear();
  let n = 0;
  const open = (i) => !TILES[tiles[i]].solid;
  for (const i of list) {
    if (n++ > budget) { world.dirty.add(i); continue; }
    let amt = liq[i];
    if (!amt) continue;
    const x = i % w, y = (i / w) | 0, type = liqType[i];
    if (!open(i)) { liq[i] = 0; continue; }
    if (type === MAGMA && tick % 4 !== 0) { world.dirty.add(i); continue; }

    // magma and water make glazestone
    let fused = false;
    for (const j of [i + w, i - w, x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1]) {
      if (j < 0 || j >= w * h || !liq[j] || liqType[j] === type) continue;
      const magma = type === MAGMA ? i : j, water = type === MAGMA ? j : i;
      if (liq[magma] > 40) {
        liq[water] = Math.max(0, liq[water] - 120);
        liq[magma] = 0;
        const at = TILES[tiles[magma]]; if (at.id && !at.soft) { world.wake(x, y); fused = true; break; } // never bury a chest or a lamp
        world.set(magma % w, (magma / w) | 0, T.glazestone);
        if (world.onFuse) world.onFuse(magma % w, (magma / w) | 0);
      } else liq[magma] = 0;
      world.wake(x, y);
      fused = true;
      break;
    }
    if (fused) continue;

    // washes away candles and small plants
    const d = TILES[tiles[i]];
    if (amt > 90 && (d.id === T.candle || d.id === T.candle_out || (type === MAGMA && (d.plant || d.jar)))) {
      world.set(x, y, 0);
      if (world.onWash && d.id === T.candle) world.onWash(x, y);
    }

    let moved = false;
    if (y < h - 1 && open(i + w) && (!liq[i + w] || liqType[i + w] === type)) {
      const room = 255 - liq[i + w];
      if (room > 0) {
        const m = Math.min(room, amt);
        liq[i + w] += m; liqType[i + w] = type;
        amt -= m; liq[i] = amt;
        moved = true;
        world.wake(x, y + 1);
      }
    }
    if (amt > 0) {
      const L = x > 0 && open(i - 1) && (!liq[i - 1] || liqType[i - 1] === type) ? liq[i - 1] : 999;
      const Rr = x < w - 1 && open(i + 1) && (!liq[i + 1] || liqType[i + 1] === type) ? liq[i + 1] : 999;
      const goL = L < amt - 1, goR = Rr < amt - 1;
      if (goL && goR) {
        const total = amt + L + Rr, each = (total / 3) | 0;
        liq[i - 1] = each; liq[i + 1] = each; liq[i] = total - each * 2;
        liqType[i - 1] = liqType[i + 1] = type; moved = true;
      } else if (goL || goR) {
        const j = goL ? i - 1 : i + 1, total = amt + (goL ? L : Rr), each = total >> 1;
        liq[j] = each; liq[i] = total - each; liqType[j] = type; moved = true;
      }
      if (liq[i] < 4 && y < h - 1 && !open(i + w)) { liq[i] = 0; moved = true; }
    }
    if (moved) world.wake(x, y);
  }
  return n;
}
