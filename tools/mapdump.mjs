// Dev aid: writes a PPM picture of a generated world. node tools/mapdump.mjs [seed] [size] out.ppm
import { writeFileSync } from 'node:fs';
import { generate } from '../src/world/gen.js';
import { TILES, WALLS } from '../src/data/tiles.js';
const [seed = '7', size = 'small', out = 'map.ppm'] = process.argv.slice(2);
const it = generate(+seed, size);
const t0 = Date.now();
let r; do { r = it.next(); } while (!r.done);
const w = r.value;
console.log('generated in', Date.now() - t0, 'ms');
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const buf = Buffer.alloc(w.w * w.h * 3), counts = {};
for (let i = 0; i < w.tiles.length; i++) {
  const d = TILES[w.tiles[i]], wl = WALLS[w.walls[i]];
  counts[d.key] = (counts[d.key] || 0) + 1;
  let c = d.id ? hex(d.map || '#ff00ff') : wl.id ? hex(wl.ramp[1]).map((v) => v * 0.6) : i / w.w < w.horizon ? [120, 110, 150] : [14, 10, 20];
  if (w.liq[i] > 30 && !d.solid) c = w.liqType[i] ? [238, 95, 28] : [42, 130, 176];
  c.forEach((v, k) => (buf[i * 3 + k] = v));
}
writeFileSync(out, Buffer.concat([Buffer.from(`P6\n${w.w} ${w.h}\n255\n`), buf]));
console.log(Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([k, v]) => k + ':' + v).join(' '));
console.log('chests', w.chests.size, 'waylamps', w.waylamps.length, w.waylamps.map((l) => l.name).join(', '));
