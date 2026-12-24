// Furniture, lamps, plants and trees. Each object is one sprite of (w*16) x (h*16) pixels.
import { Px, mix } from '../core/px.js';
import { R } from '../data/palette.js';
import { T, TILES } from '../data/tiles.js';
import { hash2 } from '../core/rng.js';

const INK = '#120c1a';
export const objectArt = [];     // tile id -> canvas or [variant canvases]
export const objectPx = {};      // tile key -> Px, reused by item icons
export const treeArt = {};       // kind -> { trunk: [], base, crowns: [] }

function flame(p, x, y, big = 1) {
  p.set(x, y - 3 * big, '#ffdc8a').rect(x - 1, y - 2 * big, 3, 2 * big, '#ffb347').rect(x, y - 2 * big, 1, 2 * big, '#fff6d0');
}
function box(p, x, y, w, h, r) {
  p.rect(x, y, w, h, r[2]).rect(x, y, w, 1, r[4]).rect(x, y + 1, 1, h - 1, r[3]).rect(x + w - 1, y + 1, 1, h - 1, r[1]).rect(x, y + h - 1, w, 1, r[1]);
}
function trophy(ramp, face) {
  const p = new Px(32, 32);
  p.ball(16, 16, 13, 13, R.pine).ball(16, 16, 10, 10, R.pine[1]);
  face(p, ramp);
  return p.outline(INK);
}

const draw = {
  platform() {
    const p = new Px(16, 16);
    p.rect(0, 1, 16, 5, R.pine[2]).rect(0, 1, 16, 1, R.pine[4]).rect(0, 5, 16, 1, R.pine[0]).rect(7, 2, 1, 3, R.pine[1]).rect(2, 6, 2, 3, R.pine[1]).rect(12, 6, 2, 3, R.pine[1]);
    return p;
  },
  thorns() {
    const p = new Px(16, 16), r = R.thorn;
    for (let i = 0; i < 6; i++) { const x = 1 + i * 2.6; p.line(x, 16, x + (i % 2 ? 2 : -1), 4 + (i * 5) % 6, r[2]); p.set(x + (i % 2 ? 2 : -1), 3 + (i * 5) % 6, r[4]); }
    p.line(0, 12, 15, 9, r[1]).line(0, 8, 15, 13, r[1]);
    return p.outline(INK);
  },
  candle(lit = true) {
    const p = new Px(16, 16), r = R.wax;
    p.rect(6, 7, 4, 8, r[2]).rect(6, 7, 1, 8, r[3]).rect(9, 7, 1, 8, r[1]).rect(5, 9, 1, 3, r[3]).rect(10, 8, 1, 5, r[1]).rect(4, 14, 8, 2, R.brass[2]).rect(4, 14, 8, 1, R.brass[3]);
    p.set(8, 6, '#3a2430');
    if (lit) flame(p, 8, 5); else p.set(8, 5, '#6b5a6e').set(9, 3, '#6b5a6e', 150);
    return p;
  },
  candle_out: () => draw.candle(false),
  hang_lantern() {
    const p = new Px(16, 16), b = R.brass;
    p.rect(7, 0, 2, 3, b[1]).rect(5, 3, 6, 2, b[3]).rect(4, 5, 8, 7, '#ffce73').rect(6, 6, 4, 5, '#fff3c4').rect(4, 5, 1, 7, b[2]).rect(11, 5, 1, 7, b[1]).rect(5, 12, 6, 2, b[2]).rect(7, 14, 2, 1, b[1]);
    return p.outline(INK);
  },
  fen_lamp() {
    const p = new Px(16, 16), r = R.fenglow;
    p.rect(7, 8, 2, 8, R.fen[2]).ball(8, 6, 4.4, 4.4, r).set(6, 4, '#ffffff').line(7, 12, 4, 10, R.fen[3]).line(8, 13, 11, 11, R.fen[3]);
    return p.outline(INK);
  },
  rime_lamp() {
    const p = new Px(16, 16), r = R.ice;
    p.poly([[8, 1], [12, 6], [10, 12], [6, 12], [4, 6]], r[3]).line(8, 2, 7, 11, r[4]).line(11, 6, 9, 11, r[1]).rect(5, 12, 6, 3, R.greyiron[2]).rect(5, 12, 6, 1, R.greyiron[3]);
    return p.outline(INK);
  },
  workbench() {
    const p = new Px(32, 16), r = R.pine;
    box(p, 0, 2, 32, 5, r); box(p, 3, 7, 4, 9, r); box(p, 25, 7, 4, 9, r);
    p.rect(7, 10, 18, 2, r[1]).rect(20, 0, 7, 2, R.greyiron[3]).rect(18, 0, 2, 2, r[0]).rect(4, 4, 9, 1, r[1]);
    return p.outline(INK);
  },
  smelter() {
    const p = new Px(48, 32), r = R.clay;
    p.ball(24, 20, 21, 19, r); p.rect(3, 22, 42, 9, r[1]).rect(3, 22, 42, 1, r[2]);
    for (let y = 6; y < 30; y += 6) for (let x = (y % 12 ? 4 : 9); x < 46; x += 10) if (p.get(x, y)) p.rect(x, y, 1, 3, r[0]);
    p.rect(19, 0, 10, 5, r[2]).rect(19, 0, 10, 1, r[4]);
    p.ball(24, 23, 9, 7.5, INK).ball(24, 25, 7, 5, '#d95a28').ball(24, 26, 5, 3, '#ffb347').ball(24, 27, 3, 1.6, '#fff0b0').rect(14, 29, 20, 2, r[0]);
    return p.outline(INK);
  },
  forge() {
    const p = new Px(32, 16), r = R.greyiron;
    p.poly([[1, 3], [31, 3], [27, 8], [20, 9], [20, 12], [25, 15], [8, 15], [12, 12], [12, 9], [6, 8]], r[2]);
    p.rect(2, 3, 28, 1, r[4]).rect(7, 14, 19, 2, r[1]).rect(13, 9, 1, 4, r[3]);
    return p.outline(INK);
  },
  alembic() {
    const p = new Px(32, 32);
    p.ball(11, 19, 8, 8, R.glass).ball(11, 22, 6.5, 4.6, R.fenglow).rect(9, 5, 4, 8, R.glass[2]).rect(9, 5, 1, 8, R.glass[4]);
    p.line(12, 5, 24, 9, R.glass[2], 2).line(24, 9, 25, 17, R.glass[2], 2).ball(25, 22, 4.5, 5, R.glass).ball(25, 24, 3.4, 2.6, R.blood);
    p.rect(3, 28, 27, 3, R.pine[2]).rect(3, 28, 27, 1, R.pine[4]).rect(9, 27, 5, 1, '#ffb347');
    return p.outline(INK);
  },
  lamptable() {
    const p = new Px(48, 32), r = R.char, b = R.brass;
    box(p, 0, 14, 48, 5, r); box(p, 3, 19, 5, 13, r); box(p, 40, 19, 5, 13, r); p.rect(8, 26, 32, 2, r[1]);
    p.rect(20, 2, 8, 2, b[3]).rect(19, 4, 10, 8, '#ffce73').rect(21, 5, 6, 6, '#fff3c4').rect(19, 12, 10, 2, b[2]);
    p.rect(5, 11, 8, 3, R.paper[3]).rect(6, 12, 5, 1, R.paper[1]).line(36, 13, 43, 6, b[3], 2).ball(43, 5, 3, 3, R.glass);
    p.rect(0, 14, 48, 1, b[3]);
    return p.outline(INK);
  },
  chest: (r = R.pine, b = R.brass) => {
    const p = new Px(32, 32);
    p.ball(16, 17, 14, 9, r).rect(2, 17, 28, 13, r[2]); p.rect(2, 17, 28, 1, r[0]).rect(2, 18, 28, 1, r[3]);
    for (let x = 6; x < 30; x += 6) p.rect(x, 19, 1, 11, r[1]);
    p.rect(2, 29, 28, 1, r[1]).rect(5, 9, 3, 21, b[2]).rect(24, 9, 3, 21, b[2]).rect(5, 9, 1, 21, b[3]).rect(24, 9, 1, 21, b[3]);
    p.rect(13, 15, 6, 7, b[3]).rect(13, 15, 6, 1, b[4]).rect(15, 18, 2, 2, INK);
    return p.outline(INK);
  },
  gilt_chest: () => draw.chest(R.blood, R.solace),
  archive_chest: () => draw.chest(R.archive, R.greyiron),
  door() {
    const p = new Px(16, 48), r = R.pine;
    box(p, 4, 0, 8, 48, r); p.rect(6, 4, 4, 12, '#ffce73').rect(7, 4, 1, 12, '#fff3c4').rect(6, 10, 4, 1, r[0]).rect(6, 20, 4, 11, r[1]).rect(6, 34, 4, 11, r[1]).rect(10, 24, 2, 3, R.brass[4]);
    return p.outline(INK);
  },
  door_open() {
    const p = new Px(16, 48), r = R.pine;
    box(p, 0, 0, 3, 48, r); p.poly([[3, 1], [15, 4], [15, 45], [3, 47]], r[2]).poly([[6, 6], [12, 7], [12, 17], [6, 17]], '#ffce73').line(3, 1, 15, 4, r[4]).rect(6, 22, 6, 9, r[1]).rect(6, 34, 6, 8, r[1]).rect(13, 24, 1, 3, R.brass[4]);
    return p.outline(INK);
  },
  table() {
    const p = new Px(48, 32), r = R.pine;
    box(p, 0, 9, 48, 5, r); box(p, 5, 14, 4, 18, r); box(p, 39, 14, 4, 18, r); p.line(9, 27, 39, 27, r[1], 2);
    p.rect(20, 5, 7, 4, R.clay[2]).rect(20, 5, 7, 1, R.clay[4]).rect(33, 7, 8, 2, R.paper[3]);
    return p.outline(INK);
  },
  chair() {
    const p = new Px(16, 32), r = R.pine;
    box(p, 2, 5, 3, 27, r); box(p, 2, 17, 12, 3, r); box(p, 11, 20, 3, 12, r); p.rect(5, 8, 1, 7, r[1]).rect(5, 15, 8, 2, R.blood[2]).rect(5, 15, 8, 1, R.blood[3]);
    return p.outline(INK);
  },
  bed() {
    const p = new Px(64, 32), r = R.pine;
    box(p, 0, 8, 4, 24, r); box(p, 60, 14, 4, 18, r); box(p, 4, 24, 56, 4, r);
    p.rect(5, 16, 54, 8, R.paper[3]).rect(5, 16, 12, 6, R.paper[4]).rect(19, 14, 40, 10, R.teal[2]).rect(19, 14, 40, 2, R.teal[4]);
    for (let x = 24; x < 58; x += 8) p.rect(x, 18, 3, 3, R.amber[3]);
    return p.outline(INK);
  },
  bookshelf() {
    const p = new Px(32, 48), r = R.pine, cols = [R.blood, R.teal, R.amber, R.violane, R.paper, R.archive];
    box(p, 1, 1, 30, 46, r); p.rect(3, 3, 26, 42, r[0]);
    for (let s = 0; s < 3; s++) {
      const y = 3 + s * 14;
      for (let x = 4, i = 0; x < 27; i++) {
        const w = 2 + Math.floor(hash2(i, s, 4) * 3), h = 8 + Math.floor(hash2(i, s, 5) * 4), c = cols[Math.floor(hash2(i, s, 6) * 6)];
        if (hash2(i, s, 8) > 0.12) p.rect(x, y + 12 - h, w, h, c[2]).rect(x, y + 12 - h, 1, h, c[3]).rect(x, y + 14 - h, w, 1, c[4]);
        x += w + 1;
      }
      p.rect(3, y + 12, 26, 2, r[2]).rect(3, y + 12, 26, 1, r[3]);
    }
    return p.outline(INK);
  },
  planter() {
    const p = new Px(16, 16), r = R.clay;
    p.poly([[0, 3], [16, 3], [14, 16], [2, 16]], r[2]).rect(0, 2, 16, 3, r[3]).rect(0, 2, 16, 1, r[4]).rect(1, 1, 14, 1, R.loam[1]).rect(3, 9, 10, 1, r[1]);
    return p;
  },
  trophy_thorn: () => trophy(R.thorn, (p, r) => { for (let i = 0; i < 9; i++) { const a = i / 9 * 6.28; p.line(16, 16, 16 + Math.cos(a) * 10, 16 + Math.sin(a) * 10, r[3]); } p.ball(16, 17, 6, 5.5, R.loam).rect(13, 16, 2, 2, INK).rect(18, 16, 2, 2, INK).set(16, 20, R.blood[3]); }),
  trophy_snuff: () => trophy(R.gloam, (p, r) => { p.line(16, 9, 16, 6, R.brass[1], 2).line(16, 6, 22, 6, R.brass[3], 2).ball(16, 16, 8, 7, R.brass).rect(7, 18, 18, 3, R.brass[3]).rect(10, 21, 12, 3, r[0]).rect(12, 22, 2, 1, '#b8f0ff').rect(17, 22, 2, 1, '#b8f0ff'); }),
  trophy_index: () => trophy(R.paper, (p, r) => { p.poly([[5, 11], [16, 14], [16, 24], [5, 21]], r[3]).poly([[27, 11], [16, 14], [16, 24], [27, 21]], r[2]).line(16, 14, 16, 23, r[0]).line(8, 15, 13, 16, R.ink[1]).line(19, 16, 24, 15, R.ink[1]).line(8, 18, 13, 19, R.ink[1]); }),
  trophy_kiln: () => trophy(R.magma, (p, r) => { p.ball(16, 16, 9, 9, R.firebrick).ball(16, 16, 6, 6, r).ball(15, 15, 2.6, 2.6, '#ffffff'); }),
  waylamp(lit = true) {
    const p = new Px(32, 64), s = R.greyiron, b = R.brass;
    p.rect(12, 26, 8, 32, s[2]).rect(12, 26, 2, 32, s[3]).rect(18, 26, 2, 32, s[1]); box(p, 7, 58, 18, 6, s); p.rect(10, 40, 12, 3, b[2]).rect(10, 40, 12, 1, b[3]);
    p.line(16, 27, 5, 20, b[2], 2).line(16, 27, 27, 20, b[2], 2);
    p.poly([[16, 0], [26, 8], [6, 8]], b[2]).line(16, 0, 7, 7, b[4]).rect(6, 8, 20, 2, b[1]);
    if (lit) p.rect(8, 10, 16, 13, '#ffd27a').rect(10, 11, 12, 11, '#ffeeb4').rect(13, 12, 6, 9, '#ffffff'); else p.rect(8, 10, 16, 13, '#3a3a58').rect(10, 11, 3, 8, '#5b5a80').rect(15, 17, 2, 4, '#1d1a33');
    p.rect(7, 10, 1, 13, b[2]).rect(24, 10, 1, 13, b[1]).rect(15, 10, 1, 13, b[1], lit ? 120 : 255).rect(6, 23, 20, 3, b[2]).rect(6, 23, 20, 1, b[3]);
    return p.outline(INK);
  },
  waylamp_out: () => draw.waylamp(false),
  great_lamp() {
    const p = new Px(80, 112), b = R.brass, s = R.shale;
    box(p, 8, 102, 64, 10, s); box(p, 16, 94, 48, 8, s); box(p, 24, 88, 32, 6, b);
    for (const x of [18, 58]) { p.rect(x, 26, 4, 62, b[2]).rect(x, 26, 1, 62, b[4]).rect(x + 3, 26, 1, 62, b[0]); }
    p.poly([[40, 0], [68, 24], [12, 24]], b[2]).line(40, 0, 13, 23, b[4], 2).line(40, 1, 66, 23, b[1], 2).rect(10, 24, 60, 4, b[3]).rect(10, 27, 60, 1, b[0]);
    p.rect(37, 0, 6, 3, b[4]).ball(40, 58, 17, 24, R.glass[0]).ball(40, 58, 15, 22, '#2b2140');
    for (let i = 0; i < 40; i++) p.set(27 + i % 5, 44 + i, '#5b5a80', i % 3 ? 160 : 0);
    p.rect(22, 80, 36, 4, b[2]).rect(22, 80, 36, 1, b[4]);
    for (const [x, y] of [[27, 91], [35, 91], [43, 91], [51, 91]]) p.rect(x - 1, y - 1, 4, 3, INK);
    return p.outline(INK);
  },
  lectern() {
    const p = new Px(48, 32), r = R.archive;
    box(p, 12, 24, 24, 8, r); box(p, 19, 12, 10, 13, r);
    p.poly([[6, 8], [42, 4], [44, 12], [8, 16]], r[2]).line(6, 8, 42, 4, r[4]).poly([[9, 5], [24, 7], [24, 13], [10, 13]], R.paper[3]).poly([[39, 2], [24, 7], [24, 13], [41, 9]], R.paper[2]);
    p.line(12, 8, 21, 9, R.ink[1]).line(12, 10, 20, 11, R.ink[1]).line(28, 8, 37, 5, R.ink[1]).line(28, 10, 36, 7, R.ink[1]);
    return p.outline(INK);
  },
  cold_furnace() {
    const p = new Px(80, 64), r = R.firebrick, g = R.greyiron;
    p.ball(40, 40, 38, 36, r); p.rect(2, 42, 76, 22, r[1]).rect(2, 42, 76, 1, r[2]);
    for (let y = 8; y < 62; y += 7) for (let x = y % 14 > 6 ? 4 : 11; x < 78; x += 14) if (p.get(x, y)) p.rect(x, y, 1, 5, r[0]);
    p.ball(40, 40, 19, 18, g).ball(40, 40, 15, 14, INK).ball(40, 45, 11, 7, '#571a1e').ball(40, 48, 7, 3, '#9a2f22');
    for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283; p.rect(39 + Math.cos(a) * 17, 39 + Math.sin(a) * 16, 2, 2, g[4]); }
    p.rect(39, 34, 3, 6, R.solace[2]).rect(38, 33, 5, 4, R.solace[3]).rect(8, 0, 9, 12, g[1]).rect(63, 0, 9, 12, g[1]).rect(8, 0, 9, 2, g[3]).rect(63, 0, 9, 2, g[3]);
    return p.outline(INK);
  },
  waxcomb() {
    const p = new Px(32, 32), r = R.amber;
    p.ball(16, 18, 13, 12, r[1]);
    for (let row = 0; row < 4; row++) for (let c = 0; c < 4; c++) {
      const x = 6 + c * 6 + (row % 2) * 3, y = 9 + row * 5.4;
      if (Math.hypot(x - 16, (y - 18) * 1.1) < 11.5) p.ball(x, y, 2.7, 2.6, (row + c) % 3 ? r[3] : r[4]).set(x, y, r[2]);
    }
    p.rect(9, 27, 2, 4, r[3]).rect(20, 28, 2, 3, r[2]);
    return p.outline(INK);
  },
  arc_lamp() {
    const p = new Px(16, 16), g = R.greyiron;
    p.rect(3, 12, 10, 3, g[2]).rect(3, 12, 10, 1, g[3]).ball(8, 7, 5, 5, R.glass[1]).ball(8, 7, 3.6, 3.6, '#3a3a58').line(6, 9, 7, 5, R.brass[3]).line(7, 5, 9, 9, R.brass[4]).line(9, 9, 10, 5, R.brass[3]).set(5, 4, '#ffffff');
    return p.outline(INK);
  },
  arc_post() {
    const p = new Px(16, 16), g = R.greyiron;
    p.rect(6, 6, 4, 10, g[2]).rect(6, 6, 1, 10, g[4]).rect(3, 13, 10, 3, g[1]).rect(4, 8, 8, 1, R.brass[3]).rect(4, 10, 8, 1, R.brass[3]).ball(8, 4, 3.6, 3.6, R.violane);
    return p.outline(INK);
  },
  amber_cell() {
    const p = new Px(16, 16);
    p.rect(3, 3, 10, 12, R.greyiron[1]).rect(4, 5, 8, 8, R.amber[2]).rect(5, 6, 3, 6, R.amber[4]).rect(5, 1, 2, 2, R.brass[4]).rect(9, 1, 2, 2, R.brass[4]).rect(3, 3, 10, 1, R.greyiron[3]);
    return p.outline(INK);
  },
  gate() {
    const p = new Px(16, 16), b = R.archive;
    p.rect(2, 2, 12, 12, b[2]).rect(2, 2, 12, 1, b[4]).rect(2, 13, 12, 1, b[1]).rect(0, 7, 2, 2, R.brass[3]).rect(14, 7, 2, 2, R.brass[3]).rect(7, 14, 2, 2, R.brass[3]);
    return p;
  },
  ear() {
    const p = new Px(16, 16), g = R.gloam;
    p.poly([[4, 13], [3, 3], [8, 7], [13, 3], [12, 13]], g[3]).line(4, 4, 7, 8, g[4]).poly([[6, 12], [6, 8], [10, 8], [10, 12]], R.blood[2]).rect(4, 13, 8, 2, R.brass[2]);
    return p.outline(INK);
  },
  eye() {
    const p = new Px(16, 16);
    p.poly([[1, 8], [8, 3], [15, 8], [8, 13]], R.paper[3]).ball(8, 8, 3.4, 3.4, R.fenglow).rect(7, 7, 2, 2, INK).rect(6, 13, 4, 2, R.brass[2]);
    return p.outline(INK);
  },
  plate() {
    const p = new Px(16, 16);
    p.rect(1, 13, 14, 3, R.shale[2]).rect(2, 11, 12, 2, R.shale[4]).rect(2, 12, 12, 1, R.shale[3]).rect(6, 11, 4, 1, R.brass[3]);
    return p;
  },
  dreg_jar() {
    // a storage jar on its side, cracked, with bedding inside
    const p = new Px(48, 48), r = R.clay;
    p.ball(27, 31, 20, 16, r).ball(8, 31, 6, 12, r[3]).ball(7, 31, 4.4, 9.6, INK).rect(5, 36, 9, 4, R.cloth[2]).rect(5, 36, 9, 1, R.cloth[4]);
    p.line(30, 16, 27, 24, r[0]).line(27, 24, 33, 28, r[0]).line(33, 28, 30, 36, r[0]).line(33, 28, 39, 30, r[0]).line(18, 18, 17, 44, r[1]).line(42, 21, 43, 41, r[1]);
    p.rect(10, 45, 34, 3, R.loam[2]).rect(24, 9, 1, 8, R.pine[2]).rect(20, 6, 9, 5, R.paper[3]).line(22, 8, 26, 8, R.ink[2]);
    return p.outline(INK);
  },
  inscription() {
    const p = new Px(48, 32), r = R.shale;
    box(p, 1, 2, 46, 28, r); p.rect(4, 5, 40, 22, r[1]);
    for (let y = 0; y < 4; y++) for (let x = 0; x < 9; x++) if (hash2(x, y, 31) > 0.18) { const X = 6 + x * 4.2, Y = 8 + y * 5; p.rect(X, Y, 1, 3, R.archive[4]).rect(X + 1, Y + (hash2(x, y, 5) * 3 | 0), 1, 1, R.archive[4]).rect(X + 2, Y + (hash2(x, y, 6) * 2 | 0), 1, 2, R.archive[4]); }
    return p.outline(INK);
  },
  vine() { return null; },
};

const jar = (v) => {
  const p = new Px(16, 16), r = [R.clay, R.teal, R.char][v];
  p.ball(8, 10, 6, 5.6, r).rect(5, 2, 6, 3, r[2]).rect(4, 1, 8, 2, r[3]).rect(3, 9, 10, 1, r[4]).rect(4, 11, 8, 1, r[1]);
  if (v === 1) p.line(5, 6, 8, 12, r[0]);
  return p.outline(INK);
};
const blades = (ramp, tall) => (v) => {
  const p = new Px(16, 16 + tall);
  for (let i = 0; i < 6; i++) {
    const x = 1 + i * 2.5 + hash2(i, v, 1), h = 6 + tall * 0.7 + hash2(i, v, 2) * (6 + tall * 0.4), lean = (hash2(i, v, 3) - 0.5) * 6;
    p.line(x, 15 + tall, x + lean, 15 + tall - h, ramp[1 + (i % 3)]).set(x + lean, 15 + tall - h, ramp[4]);
  }
  return p;
};
const reed = (v) => {
  const p = new Px(16, 24), r = R.fenglow;
  for (let i = 0; i < 3; i++) {
    const x = 3 + i * 4 + hash2(i, v, 1) * 2, h = 12 + hash2(i, v, 2) * 9;
    p.line(x, 23, x + (hash2(i, v, 4) - 0.5) * 4, 23 - h, R.fen[3]);
    const tx = x + (hash2(i, v, 4) - 0.5) * 4;
    p.rect(tx - 1, 21 - h, 3, 5, r[3]).rect(tx, 21 - h, 1, 4, r[4]);
  }
  return p;
};
const flower = (v) => {
  const p = blades(R.fern, 0)(v), c = [R.blood, R.amber, R.violane, R.paper][v % 4];
  p.line(8, 15, 8, 6, R.fern[2]).rect(6, 3, 5, 3, c[3]).rect(7, 2, 3, 5, c[3]).rect(8, 4, 1, 1, '#fff6d0');
  return p;
};
const rubble = (v) => {
  const p = new Px(16, 16), r = R.shale;
  for (let i = 0; i < 3; i++) p.ball(3 + i * 5, 15 - hash2(i, v, 2) * 2, 2 + hash2(i, v, 3) * 2, 1.6 + hash2(i, v, 4) * 2, r);
  return p;
};
const spike = (v) => {
  const p = new Px(16, 16), r = [R.shale, R.ice, R.basalt][v] || R.shale;
  p.poly([[2, 0], [9, 0], [6, 14]], r[2]).line(3, 0, 6, 12, r[3]).poly([[9, 0], [15, 0], [12, 8]], r[1]).line(10, 0, 12, 6, r[2]);
  return p;
};
const vine = (v) => {
  const p = new Px(16, 16), r = v ? R.fenglow : R.fern;
  for (let y = 0; y < 16; y++) p.set(7 + Math.round(Math.sin(y * 0.4) * 1.2), y, r[1]).set(8 + Math.round(Math.sin(y * 0.4) * 1.2), y, r[2]);
  p.rect(4, 4, 3, 2, r[2]).rect(9, 9, 3, 2, r[3]).rect(5, 13, 2, 2, r[2]);
  return p;
};
const herb = (key, ramp) => (stage) => {
  const p = new Px(16, 24), g = key === 'emberleaf' ? R.char : key === 'saltbloom' ? R.saltrock : R.fern;
  const h = [5, 10, 15][stage];
  p.line(8, 23, 8, 23 - h, g[2]).line(8, 21, 4, 18 - stage * 2, g[3]).line(8, 20, 12, 17 - stage * 2, g[3]);
  if (stage < 2) return p;
  const y = 23 - h;
  if (key === 'bellroot') p.rect(6, y, 5, 4, ramp[4]).rect(5, y + 4, 7, 2, ramp[3]).set(8, y + 6, '#ffdf74');
  if (key === 'saltbloom') p.poly([[8, y - 4], [12, y + 1], [8, y + 5], [4, y + 1]], ramp[3]).line(8, y - 3, 6, y + 1, ramp[4]).set(8, y + 1, R.blood[3]);
  if (key === 'emberleaf') { for (const [a, b] of [[-4, -1], [4, -1], [0, -4], [-3, 3], [3, 3]]) p.line(8, y + 1, 8 + a, y + 1 + b, ramp[3], 2); p.rect(7, y, 2, 2, ramp[4]); }
  if (key === 'rimecap') p.ball(8, y + 2, 5.5, 3.6, ramp).rect(3, y + 4, 11, 1, ramp[1]);
  if (key === 'fenbulb') p.ball(8, y + 1, 4, 4.6, ramp).set(7, y - 1, '#ffffff');
  return p;
};
const sapling = () => {
  const p = new Px(16, 16);
  p.line(8, 15, 8, 6, R.pine[2]).line(8, 9, 4, 6, R.fern[3]).line(8, 8, 12, 4, R.fern[3]).rect(7, 3, 3, 3, R.amber[3]).set(8, 3, R.amber[4]);
  return p;
};

function buildTrees() {
  const trunk = (ramp, v) => {
    const p = new Px(16, 16);
    for (let y = 0; y < 16; y++) for (let x = 5; x < 11; x++) {
      const n = hash2(x, (y >> 1) + v * 8, 21);
      p.set(x, y, ramp[x === 5 ? 3 : x === 10 ? 0 : n > 0.75 ? 1 : n < 0.15 ? 3 : 2]);
    }
    p.rect(4, 0, 1, 16, INK).rect(11, 0, 1, 16, INK);
    return p;
  };
  const kinds = {
    pine: (v) => {
      // stacked drooping boughs hung with glowpods
      const p = new Px(92, 84), r = R.fern, cx = 46;
      for (let k = 4; k >= 0; k--) {
        const y = 12 + k * 13, w = 12 + k * 7 + hash2(k, v, 1) * 5;
        for (let x = -w; x <= w; x++) {
          const t = Math.abs(x) / w, top = y - 9 * (1 - t) + t * 7, bot = y + 5 + t * 5 + (hash2(x + 60, k, v) * 5 | 0);
          for (let yy = Math.floor(top); yy < bot; yy++) {
            const f = (yy - top) / (bot - top), s = f < 0.18 ? 4 : f < 0.4 ? 3 : f < 0.72 ? 2 : 1;
            p.set(cx + x, yy, r[Math.max(0, s - (x > w * 0.45 ? 1 : 0) - (hash2(x + 50, yy, 7) > 0.8 ? 1 : 0))]);
          }
        }
      }
      p.outline(INK);
      const pods = [];
      for (let k = 0; k < 9; k++) {
        const row = 1 + (k % 4), w = 12 + row * 7, x = cx + Math.round((hash2(k, v, 9) - 0.5) * w * 1.8), y = 12 + row * 13 + 9;
        pods.push([x, y]);
        p.line(x, y - 4, x, y - 1, r[0]).rect(x - 1, y, 3, 4, R.amber[3]).rect(x, y, 1, 3, R.amber[4]).set(x, y + 4, R.amber[2]);
      }
      p.pods = pods;
      return p;
    },
    pale: (v) => {
      // round papery discs of frost leaves
      const p = new Px(80, 70), r = R.rime;
      const puffs = [[40, 22, 20, 15], [22, 36, 16, 12], [58, 35, 17, 12], [40, 46, 20, 12], [30, 24, 12, 10], [52, 22, 12, 9]];
      p.line(40, 68, 40, 40, R.pale[2], 3).line(40, 56, 24, 40, R.pale[2], 2).line(40, 52, 57, 38, R.pale[1], 2);
      puffs.forEach(([x, y, a, b], i) => p.ball(x + hash2(i, v, 1) * 4 - 2, y + hash2(i, v, 2) * 4 - 2, a, b, r));
      p.tint((x, y) => (hash2(x, y, v) > 0.93 ? r[4] : hash2(x >> 1, y >> 1, v + 3) > 0.88 ? r[1] : undefined));
      return p.outline(INK);
    },
    char: (v) => {
      // bare black limbs with embers for leaves
      const p = new Px(84, 72), r = R.char;
      const limb = (x, y, a, l, t, d) => {
        const x2 = x + Math.cos(a) * l, y2 = y + Math.sin(a) * l;
        p.line(x, y, x2, y2, r[t > 2 ? 2 : 1], Math.max(1, t));
        if (d > 0) { limb(x2, y2, a - 0.35 - hash2(d, v, 1) * 0.4, l * 0.76, t - 1, d - 1); limb(x2, y2, a + 0.3 + hash2(d, v, 2) * 0.45, l * 0.72, t - 1, d - 1); }
        else for (let k = 0; k < 4; k++) { const c = R.ember[2 + (k % 3)]; p.rect(x2 + hash2(k, x2 | 0, 4) * 9 - 4, y2 + hash2(k, y2 | 0, 5) * 8 - 4, 3, 2, c); }
      };
      limb(42, 71, -Math.PI / 2, 17, 5, 4);
      return p.outline(INK);
    },
    spire: (v) => {
      const p = new Px(40, 34), r = R.salt;
      const cr = (x, y, w, h, l) => { p.poly([[x, y], [x + w / 2, y - h * 0.86], [x + w * 0.62, y - h], [x + w, y - h * 0.7], [x + w, y]], r[2]); p.line(x + w / 2, y - h * 0.8, x + 2, y, r[4]).line(x + w - 1, y - h * 0.66, x + w - 1, y, r[1]).line(x + w * 0.6, y - h + 2, x + w * 0.55 + l, y, r[3]); };
      cr(4, 34, 9, 15 + v * 2, 0); cr(26, 34, 9, 17 - v, 1); cr(13, 34, 14, 30 - v, 0);
      return p.outline(INK);
    },
  };
  const ramps = { pine: R.pine, pale: R.pale, char: R.char, spire: R.salt };
  for (const k in kinds) {
    const base = trunk(ramps[k], 9);
    base.poly([[1, 16], [5, 9], [5, 16]], ramps[k][1]).poly([[11, 9], [15, 16], [11, 16]], ramps[k][0]);
    treeArt[k] = {
      trunk: [0, 1, 2, 3].map((v) => trunk(ramps[k], v).canvas()), base: base.canvas(),
      crowns: [0, 1, 2, 3].map((v) => { const q = kinds[k](v), c = q.canvas(); c.pods = q.pods || []; return c; }),
    };
  }
}

export function buildObjectArt() {
  const variants = {
    jar: [0, 1, 2].map(jar), fernblade: [0, 1, 2, 3, 4, 5, 6, 7].map(blades(R.fern, 0)), emberblade: [0, 1, 2, 3, 4, 5, 6, 7].map(blades(R.ember, 0)),
    rimeblade: [0, 1, 2, 3, 4, 5, 6, 7].map(blades(R.rime, 0)), fenreed: [0, 1, 2, 3, 4, 5, 6, 7].map(reed), flower: [0, 1, 2, 3, 4, 5, 6, 7].map(flower),
    pebbles: [0, 1, 2, 3, 4, 5, 6, 7].map(rubble), stalactite: [0, 1, 2].map(spike), vine: [0, 1].map(vine), sapling: [sapling()],
    bellroot: [0, 1, 2].map(herb('bellroot', R.fern)), saltbloom: [0, 1, 2].map(herb('saltbloom', R.salt)), emberleaf: [0, 1, 2].map(herb('emberleaf', R.ember)),
    rimecap: [0, 1, 2].map(herb('rimecap', R.rime)), fenbulb: [0, 1, 2].map(herb('fenbulb', R.fenglow)),
  };
  for (const t of TILES) {
    if (variants[t.key]) { objectArt[t.id] = variants[t.key].map((p) => p.canvas()); objectPx[t.key] = variants[t.key].at(-1); }
    else if (draw[t.key]) { const p = draw[t.key](); objectArt[t.id] = p.canvas(); objectPx[t.key] = p; }
  }
  buildTrees();
}
