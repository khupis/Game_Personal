// Item icons, drawn from a handful of templates and a colour ramp.
import { Px } from '../core/px.js';
import { R } from '../data/palette.js';
import { ITEMS } from '../data/items.js';
import { T, W } from '../data/tiles.js';
import { tileAtlas, wallAtlas } from './tileart.js';
import { objectArt } from './objectart.js';

const INK = '#120c1a';
export const icons = {};      // id -> 20x20 canvas (or object sized)
export const iconUrl = {};

const P = {
  bar: (p, r) => p.poly([[3, 14], [6, 7], [17, 7], [14, 14]], r[2]).poly([[6, 7], [8, 5], [19, 5], [17, 7]], r[4]).poly([[17, 7], [19, 5], [16, 12], [14, 14]], r[1]).line(7, 9, 14, 9, r[3]),
  gem: (p, r) => p.poly([[10, 2], [16, 7], [14, 16], [6, 16], [4, 7]], r[2]).poly([[10, 2], [10, 16], [6, 16], [4, 7]], r[3]).line(10, 2, 6, 8, r[4]).line(14, 8, 13, 15, r[1]),
  fiber: (p, r) => { for (let i = 0; i < 5; i++) p.line(5 + i * 2, 17, 3 + i * 3.2, 3 + (i % 2) * 2, r[1 + (i % 4)], 1); p.rect(5, 11, 10, 2, R.pine[3]); },
  pod: (p, r) => p.line(10, 1, 10, 5, R.fern[1], 2).ball(10, 11, 5.4, 6.4, r).set(8, 8, '#ffffff'),
  lump: (p, r) => p.ball(8, 12, 5.5, 5, r).ball(13, 10, 4.5, 5, r),
  crystal: (p, r) => p.poly([[4, 17], [6, 8], [8, 17]], r[2]).poly([[8, 17], [10, 2], [14, 6], [13, 17]], r[3]).line(10, 3, 9, 16, r[4]).line(13, 7, 12, 16, r[1]).poly([[13, 17], [16, 9], [17, 17]], r[2]),
  barb: (p, r) => p.poly([[3, 17], [9, 9], [17, 2], [11, 12]], r[2]).line(4, 16, 16, 3, r[4]).line(9, 9, 5, 7, r[3]).line(12, 12, 14, 15, r[1]),
  cloth: (p, r) => p.poly([[3, 5], [15, 3], [17, 14], [5, 17]], r[2]).line(3, 5, 15, 3, r[4]).line(6, 9, 15, 7, r[1]).line(6, 13, 16, 11, r[3]),
  shell: (p, r) => p.ball(10, 12, 8, 7, r).line(10, 6, 10, 16, r[1]).line(6, 8, 5, 15, r[1]).line(14, 8, 15, 15, r[1]),
  fang: (p, r) => p.poly([[5, 3], [13, 3], [12, 11], [6, 18]], R.paper[3]).poly([[5, 3], [13, 3], [13, 7], [5, 7]], r[2]).line(6, 8, 7, 15, '#ffffff'),
  drop: (p, r) => p.ball(10, 12, 5.6, 5.6, r).poly([[10, 1], [14, 9], [6, 9]], r[3]).set(8, 11, '#ffffff'),
  vial: (p, r) => p.rect(8, 2, 4, 3, R.pine[2]).rect(8, 5, 4, 4, R.glass[2]).ball(10, 13, 5, 5, r).set(8, 11, r[4]),
  page: (p, r) => { p.poly([[4, 3], [14, 2], [16, 16], [6, 18]], R.paper[3]).line(4, 3, 14, 2, R.paper[4]); for (let i = 0; i < 4; i++) p.line(7, 6 + i * 3, 13 - (i % 2) * 2, 5 + i * 3, r === R.paper ? R.ink[2] : r[2]); },
  ear: (p, r) => p.poly([[4, 17], [6, 3], [15, 9], [13, 17]], r[2]).poly([[7, 15], [8, 7], [12, 11], [11, 15]], R.blood[3]),
  coin: (p, r) => p.ball(10, 10, 6.4, 6.4, r).ball(10, 10, 3, 3, r[1]).ball(10, 9.6, 2, 2, '#fff6d0'),
  shard: (p, r) => p.poly([[10, 1], [16, 8], [13, 18], [6, 15], [4, 7]], r[2]).poly([[10, 1], [9, 11], [4, 7]], r[4]).poly([[10, 1], [16, 8], [9, 11]], r[3]).line(9, 11, 13, 17, '#ffffff'),
  herb: (p, r) => p.line(10, 18, 10, 8, R.fern[2], 2).line(10, 13, 5, 9, R.fern[3], 2).line(10, 12, 15, 8, R.fern[3], 2).ball(10, 6, 4, 4, r),
  seed: (p, r) => p.ball(7, 12, 3, 4, r).ball(13, 9, 3, 4, r).ball(12, 15, 2.4, 3, r),
  pick: (p, r, h) => p.line(5, 17, 14, 7, h[2], 2).line(4, 17, 13, 7, h[3]).poly([[4, 4], [10, 2], [16, 5], [18, 14], [15, 10], [12, 7], [8, 6]], r[2]).line(5, 4, 12, 3, r[4]).line(16, 6, 17, 13, r[3]),
  hatchet: (p, r, h) => p.line(5, 18, 13, 5, h[2], 2).line(4, 18, 12, 5, h[3]).poly([[10, 3], [17, 3], [19, 10], [14, 11], [12, 7]], r[2]).line(17, 3, 18, 10, r[4]),
  club: (p, r) => p.line(4, 17, 10, 10, r[2], 2).poly([[8, 10], [13, 2], [18, 4], [18, 8], [11, 13]], r[2]).line(9, 10, 14, 3, r[4]).rect(13, 5, 2, 2, r[1]),
  blade: (p, r, h) => p.line(4, 17, 7, 14, h[2], 2).line(5, 11, 9, 16, R.brass[2], 2).line(8, 13, 16, 4, r[2], 3).line(8, 12, 17, 3, r[4]).set(17, 2, r[4]),
  cleaver: (p, r, h) => p.line(3, 18, 7, 13, h[2], 2).poly([[6, 12], [13, 2], [19, 6], [11, 15]], r[2]).line(6, 12, 13, 2, r[1]).line(19, 6, 11, 15, r[4]).rect(13, 5, 2, 2, INK),
  sabre: (p, r, h) => p.line(3, 18, 6, 14, h[2], 2).rect(5, 12, 4, 3, R.brass[3]).poly([[7, 13], [11, 6], [18, 1], [15, 8], [10, 14]], r[3]).line(11, 7, 17, 2, r[4]).line(10, 13, 15, 8, r[1]),
  lash: (p, r, h) => { p.line(3, 18, 7, 14, h[2], 3); [[7, 14], [12, 14], [14, 10], [10, 7], [12, 3], [18, 3]].reduce((a, b, i) => { p.line(a[0], a[1], b[0], b[1], r[2 + (i % 2)], 2); p.set(b[0] + 1, b[1] - 1, r[4]); return b; }); },
  glaive: (p, r, h) => p.line(2, 19, 12, 8, h[2], 2).poly([[10, 9], [12, 2], [19, 1], [17, 8], [12, 11]], r[2]).line(12, 3, 18, 1, r[4]).line(12, 10, 17, 7, r[1]),
  maul: (p, r, h) => p.line(3, 18, 12, 8, h[2], 2).poly([[7, 5], [12, 1], [19, 8], [14, 13]], r[2]).line(7, 5, 12, 1, r[4], 2).line(14, 13, 19, 8, r[1]).rect(12, 6, 2, 2, '#ffffff'),
  bow: (p, r) => p.line(5, 2, 13, 5, r[2], 2).line(13, 5, 15, 10, r[3], 2).line(15, 10, 13, 15, r[2], 2).line(13, 15, 5, 18, r[1], 2).line(5, 2, 5, 18, '#e8e2ee'),
  sling: (p, r, h) => p.line(9, 18, 10, 10, h[2], 3).line(10, 10, 5, 3, h[3], 2).line(10, 10, 15, 3, h[2], 2).line(5, 3, 10, 6, r[3]).line(15, 3, 10, 6, r[3]).rect(8, 5, 4, 3, r[2]),
  arbalest: (p, r, h) => p.line(2, 13, 15, 10, h[2], 3).line(12, 2, 16, 6, r[2], 2).line(16, 6, 16, 14, r[3], 2).line(16, 14, 12, 18, r[2], 2).line(12, 2, 8, 11, '#e8e2ee').line(12, 18, 8, 11, '#e8e2ee'),
  cannon: (p, r) => p.poly([[2, 15], [5, 8], [10, 8], [8, 17]], R.pine[2]).rect(7, 6, 12, 6, r[1]).rect(7, 6, 12, 2, r[3]).rect(16, 4, 3, 10, r[2]).rect(17, 7, 2, 4, '#ffb347'),
  arrow: (p, r) => p.line(4, 17, 15, 5, R.pine[3]).poly([[13, 3], [18, 1], [17, 7]], r[3]).line(3, 14, 5, 16, r[2], 2).line(5, 17, 7, 19, r[2], 2),
  taper: (p, r) => p.rect(8, 8, 4, 10, R.wax[3]).rect(8, 8, 1, 10, R.wax[4]).rect(11, 8, 1, 10, R.wax[1]).poly([[10, 0], [13, 6], [7, 6]], r[3]).rect(9, 4, 3, 3, r[4]).rect(6, 17, 8, 2, R.brass[2]),
  lens: (p, r) => p.line(4, 18, 8, 13, R.brass[1], 3).ball(12, 8, 7, 7, R.brass[2]).ball(12, 8, 5.2, 5.2, r).line(9, 6, 12, 4, '#ffffff'),
  jar: (p, r) => p.rect(5, 6, 11, 12, R.glass[1]).rect(6, 7, 9, 10, r[1]).rect(6, 2, 9, 4, R.pine[2]).rect(6, 2, 9, 1, R.pine[4]).rect(8, 9, 3, 2, r[4]).rect(12, 13, 2, 2, r[3]).rect(6, 7, 1, 9, '#ffffff'),
  bell: (p, r) => p.poly([[7, 5], [13, 5], [16, 14], [4, 14]], r[2]).line(7, 5, 5, 13, r[4]).rect(3, 14, 14, 2, r[3]).rect(8, 16, 4, 3, r[1]).rect(9, 2, 2, 3, r[3]),
  quill: (p, r) => p.poly([[6, 14], [8, 6], [18, 1], [14, 9], [8, 15]], r[3]).line(4, 18, 16, 3, r[4]).line(9, 12, 13, 9, r[1]),
  lance: (p, r) => p.line(3, 18, 11, 9, R.brass[2], 2).ball(14, 6, 5, 5, r).ball(14, 6, 2.4, 2.4, '#ffffff').line(8, 8, 12, 13, R.brass[3], 2),
  whistle: (p, r) => p.ball(8, 12, 5.5, 5.5, r).rect(8, 6, 10, 5, r[2]).rect(8, 6, 10, 1, r[4]).rect(11, 7, 3, 2, INK),
  dart: (p, r) => p.poly([[3, 16], [10, 7], [18, 1], [13, 10], [5, 18]], r[2]).line(4, 16, 17, 2, r[4]),
  bomb: (p, r) => p.ball(9, 12, 6.5, 6.5, r).rect(7, 3, 5, 3, r[1]).line(10, 3, 14, 1, R.pine[3]).rect(14, 0, 3, 3, '#ffb347'),
  shade: (p, r) => p.poly([[2, 14], [7, 4], [13, 4], [18, 14]], r[2]).line(7, 4, 3, 13, r[4]).rect(7, 4, 6, 1, r[4]).rect(2, 13, 16, 2, r[1]).line(10, 5, 10, 12, r[1]),
  coat: (p, r) => p.poly([[6, 3], [14, 3], [15, 17], [5, 17]], r[2]).line(6, 4, 2, 11, r[3], 3).line(13, 4, 16, 11, r[1], 3).rect(10, 5, 1, 12, r[0]).rect(6, 3, 8, 2, r[4]).rect(8, 8, 1, 1, R.brass[4]).rect(8, 12, 1, 1, R.brass[4]),
  boots: (p, r) => { for (const x of [3, 11]) p.rect(x, 5, 5, 10, r[2]).rect(x, 5, 5, 2, r[4]).rect(x, 13, 7, 4, r[2]).rect(x, 16, 7, 1, r[0]).rect(x, 13, 6, 1, r[3]); },
  bellows: (p, r, b) => p.poly([[3, 4], [13, 8], [13, 12], [3, 16]], r[2]).line(5, 5, 5, 15, r[1]).line(8, 6, 8, 14, r[1]).rect(13, 8, 6, 4, b[2]).rect(13, 8, 6, 1, b[4]).rect(1, 3, 2, 14, R.pine[2]),
  magnet: (p, r) => p.ball(10, 11, 8, 8, r).ball(10, 10, 4, 4, null).rect(6, 2, 8, 9, null).rect(2, 3, 4, 8, r[2]).rect(14, 3, 4, 8, r[1]).rect(2, 3, 4, 3, R.greyiron[4]).rect(14, 3, 4, 3, R.greyiron[4]),
  cloak: (p, r) => p.poly([[8, 2], [12, 2], [18, 17], [13, 15], [10, 18], [7, 15], [2, 17]], r[2]).line(8, 3, 3, 16, r[4]).line(10, 4, 10, 17, r[1]).rect(8, 2, 4, 2, R.brass[3]),
  locket: (p, r, b) => p.line(3, 2, 10, 9, b[3]).line(17, 2, 10, 9, b[2]).ball(10, 12, 5.6, 5.6, b).ball(10, 12, 3.4, 3.4, r),
  seal: (p, r) => p.ball(10, 10, 7.4, 7.4, r).ball(10, 10, 5, 5, r[1]).line(10, 7, 10, 13, r[4]).line(7, 10, 13, 10, r[4]),
  ring: (p, r) => p.ball(10, 11, 7, 7, r).ball(10, 11, 4, 4, null).rect(8, 1, 4, 5, r[4]),
  crown: (p, r) => p.poly([[3, 16], [2, 5], [7, 10], [10, 2], [13, 10], [18, 5], [17, 16]], r[3]).rect(3, 14, 14, 3, r[2]).ball(10, 13, 2, 2, '#b8f0ff'),
  wings: (p, r) => { for (const s of [-1, 1]) for (let i = 0; i < 4; i++) p.poly([[10 + s, 5 + i * 2], [10 + s * 9, 1 + i * 4], [10 + s * 8, 4 + i * 4], [10 + s, 9 + i * 2]], r[4 - (i % 3)]); },
  sunpin: (p, r) => { for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283; p.line(10, 10, 10 + Math.cos(a) * 8, 10 + Math.sin(a) * 8, r[2], 2); } p.ball(10, 10, 5, 5, r).ball(9, 9, 2, 2, '#ffffff'); },
  hook: (p, r) => p.line(3, 17, 12, 8, R.pine[3], 2).line(12, 8, 12, 3, r[3], 2).line(12, 3, 17, 4, r[3], 2).line(17, 4, 17, 8, r[4], 1).line(12, 8, 17, 9, r[2], 2),
  potion: (p, r) => p.rect(8, 1, 4, 3, R.pine[3]).rect(8, 4, 4, 4, R.glass[3]).ball(10, 13, 6, 5.6, R.glass).ball(10, 14, 5, 4, r).rect(6, 11, 1, 3, '#ffffff'),
  food: (p, r) => p.ball(10, 11, 6, 6.6, r).line(4, 18, 16, 3, R.pine[2]).rect(8, 7, 2, 2, r[4]),
  bowl: (p, r) => p.ball(10, 9, 7.5, 4, r).poly([[2, 9], [18, 9], [14, 17], [6, 17]], R.clay[2]).rect(2, 9, 16, 1, R.clay[4]).line(7, 4, 6, 1, '#e8e2ee').line(12, 4, 13, 1, '#e8e2ee'),
  comb: (p, r) => { p.ball(10, 11, 8, 7.5, r[1]); for (const [x, y] of [[6, 8], [11, 7], [8, 12], [13, 12], [10, 16]]) p.ball(x, y, 2.4, 2.4, r[3]).set(x, y, r[4]); },
  effigy: (p, r) => { for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283; p.line(10, 11, 10 + Math.cos(a) * 8, 11 + Math.sin(a) * 7.5, r[2 + i % 2]); } p.ball(10, 11, 4.5, 4.5, R.pine).set(9, 10, INK).set(12, 10, INK); },
  wire: (p, r) => p.ball(10, 10, 7.5, 7, r).ball(10, 10, 3, 3, null).line(4, 7, 16, 7, r[1]).line(3, 11, 17, 11, r[1]).line(16, 14, 19, 18, r[4]),
  ball: (p, r) => p.ball(10, 10, 7.5, 7.5, r).line(4, 7, 16, 13, r[1]).line(5, 14, 15, 5, r[1]).rect(7, 5, 2, 1, r[4]),
  key: (p, r) => p.ball(6, 6, 4.6, 4.6, r).ball(6, 6, 2, 2, null).line(9, 9, 17, 17, r[2], 2).line(14, 16, 16, 13, r[3], 2).line(11, 13, 13, 10, r[3], 2),
};

export function buildIcons() {
  for (const id in ITEMS) {
    const [tpl, a, b] = ITEMS[id].icon;
    let c;
    if (tpl === 'block' || tpl === 'wall') {
      c = document.createElement('canvas'); c.width = c.height = 16;
      const atlas = tpl === 'block' ? tileAtlas[T[a]] : wallAtlas[W[a]];
      c.getContext('2d').drawImage(atlas, 15 * 16, 0, 16, 16, 0, 0, 16, 16);
    } else if (tpl === 'object') {
      const s = objectArt[T[a]];
      c = Array.isArray(s) ? s.at(-1) : s;
    } else {
      const p = new Px(20, 20);
      if (!P[tpl]) throw new Error('no icon template ' + tpl);
      P[tpl](p, a, b || R.pine);
      const o = new Px(22, 22);
      c = o.stamp(p, 1, 1).outline(INK).canvas();
    }
    icons[id] = c;
    iconUrl[id] = c.toDataURL();
  }
}
