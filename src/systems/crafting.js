import { RECIPES } from '../data/recipes.js';
import { TILES } from '../data/tiles.js';

/** Stations within reach of the player, as a Set of keys. */
export function stationsNear(world, tx, ty, r = 5) {
  const out = new Set();
  for (let y = ty - r; y <= ty + r; y++) for (let x = tx - r; x <= tx + r; x++) {
    const s = world.inside(x, y) && TILES[world.tile(x, y)].station;
    if (s) out.add(s);
  }
  return out;
}
export const canMake = (r, count, stations) => (!r.station || stations.has(r.station)) && Object.keys(r.need).every((id) => count(id) >= r.need[id]);
/** Recipes the player should see: makeable first, then those with at least one ingredient in the bag. */
export function visibleRecipes(count, stations, { all = false, query = '', names } = {}) {
  const q = query.trim().toLowerCase();
  return RECIPES.map((r) => {
    const ok = canMake(r, count, stations), near = !r.station || stations.has(r.station);
    const have = Object.keys(r.need).filter((id) => count(id) > 0).length;
    return { r, ok, near, have };
  }).filter((e) => (q ? names(e.r.out).toLowerCase().includes(q) : all || e.ok || (e.near && e.have > 0)))
    .sort((a, b) => b.ok - a.ok || b.near - a.near || b.have - a.have || a.r.i - b.r.i);
}
