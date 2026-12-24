// Box-against-tile movement shared by everything that is not a ghost.
import { TS, MAGMA } from '../world/world.js';
import { TILES } from '../data/tiles.js';

export function hitsSolid(world, x, y, w, h) {
  const x1 = Math.floor((x + w - 0.01) / TS), y1 = Math.floor((y + h - 0.01) / TS);
  for (let ty = Math.floor(y / TS); ty <= y1; ty++) for (let tx = Math.floor(x / TS); tx <= x1; tx++) if (world.solid(tx, ty)) return true;
  return false;
}

/** Moves e by its velocity. Sets onGround, hitWall (-1, 0, 1), hitCeil. opts: drop (ignore walkways), step (climb one tile). */
export function move(e, world, opts = {}) {
  const wasGround = e.onGround;
  e.onGround = false; e.hitWall = 0; e.hitCeil = false; e.landed = 0;
  let dx = e.vx, dy = e.vy;
  const n = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / 7));
  dx /= n; dy /= n;
  for (let s = 0; s < n; s++) {
    if (dx) {
      const nx = e.x + dx;
      if (!hitsSolid(world, nx, e.y, e.w, e.h)) e.x = nx;
      else {
        let climbed = false;
        if (opts.step && (wasGround || e.onGround) && dy >= 0) {
          for (const up of [8, 16]) {
            const ny = Math.floor((e.y + e.h - 0.01) / TS) * TS - e.h - (up - 16) * 0;
            if (!hitsSolid(world, nx, ny, e.w, e.h) && !hitsSolid(world, e.x, ny, e.w, e.h) && e.y - ny <= TS + 1) {
              e.stepLag = (e.stepLag || 0) + (e.y - ny); e.x = nx; e.y = ny; climbed = true; break;
            }
          }
        }
        if (!climbed) {
          e.hitWall = Math.sign(dx);
          e.x = dx > 0 ? Math.floor((nx + e.w - 0.01) / TS) * TS - e.w - 0.001 : Math.floor(nx / TS) * TS + TS;
          if (hitsSolid(world, e.x, e.y, e.w, e.h)) e.x = nx - dx;
          dx = 0;
        }
      }
    }
    if (dy) {
      const ny = e.y + dy;
      if (dy > 0) {
        let floor = null;
        const x1 = Math.floor((e.x + e.w - 0.01) / TS), foot = e.y + e.h, nf = ny + e.h;
        for (let ty = Math.floor(foot / TS); ty <= Math.floor((nf - 0.001) / TS); ty++) {
          for (let tx = Math.floor(e.x / TS); tx <= x1; tx++) {
            if (world.solid(tx, ty) || (!opts.drop && foot <= ty * TS + 0.5 && world.platform(tx, ty) && isTop(world, tx, ty))) { floor = ty * TS; break; }
          }
          if (floor !== null) break;
        }
        if (floor !== null && floor >= foot - 0.5) { e.y = floor - e.h; e.onGround = true; e.landed = e.vy; dy = 0; e.vy = 0; }
        else if (!hitsSolid(world, e.x, ny, e.w, e.h)) e.y = ny;
        else { dy = 0; e.vy = 0; e.onGround = true; }
      } else if (!hitsSolid(world, e.x, ny, e.w, e.h)) e.y = ny;
      else { e.hitCeil = true; e.y = Math.floor(ny / TS) * TS + TS; dy = 0; e.vy = 0; }
    }
  }
  if (e.hitWall) e.vx = 0;
  if (!e.onGround && e.vy >= 0 && standing(e, world, opts)) e.onGround = true;
}
function isTop(world, tx, ty) {
  const d = world.def(tx, ty);
  if (d.platform) return true;
  return !!d.top && Math.floor((world.meta[world.idx(tx, ty)] & 63) / d.w) === 0;
}
export function standing(e, world, opts = {}) {
  const foot = e.y + e.h, ty = Math.floor((foot + 0.6) / TS);
  if (Math.abs(foot - ty * TS) > 0.7) return false;
  for (let tx = Math.floor(e.x / TS); tx <= Math.floor((e.x + e.w - 0.01) / TS); tx++) {
    if (world.solid(tx, ty) || (!opts.drop && world.platform(tx, ty) && isTop(world, tx, ty))) return true;
  }
  return false;
}
/** { water, magma, head } as fractions or flags for a box. */
export function liquidAt(e, world) {
  let water = 0, magma = 0, n = 0;
  const x0 = Math.floor(e.x / TS), x1 = Math.floor((e.x + e.w - 0.01) / TS), y0 = Math.floor(e.y / TS), y1 = Math.floor((e.y + e.h - 0.01) / TS);
  for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
    n++;
    const l = world.liquid(tx, ty);
    if (l < 24) continue;
    const top = ty * TS + TS - (l / 255) * TS;
    if (e.y + e.h < top) continue;
    if (world.liqType[world.idx(tx, ty)] === MAGMA) magma++; else water++;
  }
  const hx = Math.floor((e.x + e.w / 2) / TS), hy = Math.floor((e.y + 6) / TS);
  return { water: water / n, magma: magma / n, head: world.liquid(hx, hy) > 180 && !world.solid(hx, hy) };
}
export function lineClear(world, x0, y0, x1, y1) {
  const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 7);
  for (let i = 1; i < n; i++) {
    const tx = Math.floor((x0 + ((x1 - x0) * i) / n) / TS), ty = Math.floor((y0 + ((y1 - y0) * i) / n) / TS);
    if (world.solid(tx, ty) && !TILES[world.tile(tx, ty)].clear) return false;
  }
  return true;
}
export const overlap = (a, b, pad = 0) => a.x < b.x + b.w + pad && a.x + a.w > b.x - pad && a.y < b.y + b.h + pad && a.y + a.h > b.y - pad;
export const cx = (e) => e.x + e.w / 2;
export const cy = (e) => e.y + e.h / 2;
