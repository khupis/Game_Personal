// Flood-fills a room and says whether someone could live in it.
import { T, TILES, WALLS } from '../data/tiles.js';

export function checkHouse(world, sx, sy) {
  const seen = new Set(), stack = [[sx, sy]];
  let size = 0, holes = 0, light = false, table = false, seat = false, door = false;
  let minX = sx, maxX = sx, floor = null;
  while (stack.length) {
    const [x, y] = stack.pop(), k = world.idx(x, y);
    if (seen.has(k)) continue;
    if (!world.inside(x, y)) return { ok: false, why: 'The room runs off the edge of the world.' };
    const d = world.def(x, y);
    if (d.solid || d.door) { if (d.door) door = true; continue; }
    seen.add(k); size++;
    if (size > 500) return { ok: false, why: 'The room is open to the outside, or far too big.' };
    const w = WALLS[world.wall(x, y)];
    if (!w.id || w.natural) holes++;
    if (d.light && !d.plant && !d.waylamp) light = true;
    if (d.table) table = true;
    if (d.seat) seat = true;
    minX = Math.min(minX, x); maxX = Math.max(maxX, x);
    if (world.floorAt(x, y + 1) && !d.object && !world.solid(x, y - 1)) floor = floor || [x, y];
    stack.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
  }
  const need = [];
  if (size < 30) need.push(`more space (${size} of 30 tiles)`);
  if (holes > size * 0.08) need.push('built walls behind it');
  if (!door) need.push('a door');
  if (!light) need.push('a light');
  if (!table) need.push('a table');
  if (!seat) need.push('a chair');
  if (!floor) need.push('some clear floor');
  return need.length ? { ok: false, why: 'This room still needs ' + need.join(', ') + '.' } : { ok: true, size, home: { x: floor[0], y: floor[1], id: Math.min(...seen) } };
}
/** Look for a free room around the given doors. */
export function findHouse(world, taken, cx, cy, r = 160) {
  const x0 = Math.max(2, cx - r), x1 = Math.min(world.w - 3, cx + r), y0 = Math.max(2, cy - 90), y1 = Math.min(world.h - 3, cy + 90);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const id = world.tile(x, y);
    if (id !== T.door && id !== T.door_open) continue;
    if ((world.meta[world.idx(x, y)] & 63) !== 0) continue;
    for (const side of [-1, 1]) {
      const h = !world.solid(x + side, y + 1) && checkHouse(world, x + side, y + 1);
      if (h && h.ok && !taken.has(h.home.id)) return h.home;
    }
  }
  return null;
}
