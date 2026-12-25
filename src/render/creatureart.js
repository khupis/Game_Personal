// Creatures, bosses and the lamplings. Everything faces right; the renderer mirrors it.
import { Px, mix } from '../core/px.js';
import { R } from '../data/palette.js';
import { hash2 } from '../core/rng.js';

const INK = '#120c1a', GLOW = '#fff3c4';
export const creatureArt = {};  // key -> { frames: [canvas], ox, oy } where ox, oy place the sprite over the hitbox
const S = Math.sin, C = Math.cos, TAU = Math.PI * 2;
const pip = (p, x, y, c = GLOW, w = 2, h = 2) => p.rect(x, y, w, h, c);

const art = {
  thistlehog: { n: 6, w: 30, h: 26, f(p, k) {
    // 0..3 walk, 4..5 curled up
    if (k > 3) {
      for (let i = 0; i < 14; i++) { const a = i / 14 * TAU + (k - 4) * 0.22; p.line(15, 14, 15 + C(a) * 12, 14 + S(a) * 11, R.thorn[i % 2 ? 2 : 3]); p.set(15 + C(a) * 12, 14 + S(a) * 11, R.thorn[4]); }
      p.ball(15, 14, 7.5, 7.5, R.thorn); return;
    }
    for (let i = 0; i < 10; i++) { const a = Math.PI + 0.1 + i * 0.27; p.line(13, 15, 13 + C(a) * 12, 16 + S(a) * 12, R.thorn[i % 2 ? 1 : 2], 2); p.set(13 + C(a) * 12, 16 + S(a) * 12, R.thorn[4]); }
    p.ball(13, 16, 8.5, 6.5, R.thorn).ball(22, 17, 5.5, 5, R.cloth).set(27, 17, INK).rect(26, 16, 2, 2, INK);
    pip(p, 22, 14, INK, 2, 3); p.set(22, 14, GLOW);
    const o = [0, 1, 0, -1][k]; p.rect(7 + o, 22, 3, 3, R.cloth[1]).rect(18 - o, 22, 3, 3, R.cloth[1]);
  } },
  puffling: { n: 4, w: 24, h: 26, f(p, k) {
    for (let i = 0; i < 22; i++) { const a = i / 22 * TAU + k * 0.1, r = 8 + (i % 3) * 1.6; p.line(12, 11, 12 + C(a) * r, 11 + S(a) * r, R.paper[2]); p.set(12 + C(a) * r, 11 + S(a) * r, '#ffffff'); }
    p.ball(12, 11, 5.5, 5.5, R.leaf); pip(p, 13, 9, INK, 2, 3); pip(p, 9, 9, INK, 2, 3); p.line(12, 17, 12 + [0, 1, 0, -1][k], 24, R.leaf[2]);
  } },
  snuffer: { n: 6, w: 32, h: 42, f(p, k) {
    // stooped, faceless: its head is a brass snuffing bell on a long curled handle, leaking cold smoke
    const o = [0, 1, 1, 0, -1, -1][k], r = R.gloam, b = R.brass;
    p.line(10 - o, 32, 9 - o * 2, 41, r[3], 2).line(15 + o, 32, 16 + o * 2, 41, r[2], 2);
    p.poly([[5, 20], [12, 14], [17, 17], [18, 33], [7, 34]], (x, y) => r[x < 9 ? 3 : (y % 7 === 0 ? 0 : x > 15 ? 1 : 2)]);
    p.line(9, 18, 6, 9, b[1], 2).line(6, 9, 10, 3, b[2], 2).line(10, 3, 17, 5, b[3], 2);
    p.ball(21, 11, 7, 7, b).rect(14, 11, 14, 5, b[2]).rect(14, 11, 2, 5, b[3]).rect(26, 11, 2, 5, b[1]).rect(12, 16, 18, 2, b[3]).rect(12, 17, 18, 1, b[0]).rect(17, 6, 3, 2, b[4]);
    p.rect(15, 18, 12, 2, '#0a0712'); for (let i = 0; i < 4; i++) p.set(16 + i * 3, 20 + ((i * 2 + k) % 5), '#7fb4d8').set(16 + i * 3, 23 + ((i * 3 + k) % 5), '#4a5f8a');
    p.line(15, 22, 24, 27 + o, r[3], 2).line(24, 27 + o, 28, 25 + o, r[4], 1).line(24, 27 + o, 28, 29 + o, r[4], 1);
  } },
  gloamwing: { n: 4, w: 40, h: 28, f(p, k) {
    // folded paper bird of darkness
    const y = [-9, -3, 6, -1][k], r = R.gloam;
    p.poly([[20, 14], [2, 14 + y], [11, 18]], r[2]).poly([[20, 14], [38, 14 + y], [29, 18]], r[1]).line(20, 14, 2, 14 + y, r[4]).line(20, 14, 38, 14 + y, r[3]);
    p.poly([[12, 14], [31, 11], [34, 15], [22, 21]], r[3]).line(12, 14, 31, 11, r[4]).poly([[12, 14], [4, 19], [16, 18]], r[1]); pip(p, 28, 13, '#ffe2a6');
  } },
  saltback: { n: 5, w: 38, h: 28, f(p, k) {
    // k 4 is flipped on its back
    const r = R.salt, y = k === 4 ? 0 : 0, o = [0, 1, 0, -1, 0][k];
    for (const x of [9, 15, 22, 28]) p.line(x, 19, x + (x < 19 ? -3 : 3) + o, k === 4 ? 9 : 26, R.clay[2], 2);
    p.ball(19, 17, 14, 8, R.clay);
    if (k !== 4) { p.poly([[5, 17], [9, 9], [14, 11], [17, 2], [21, 9], [25, 5], [27, 11], [33, 17]], r[2]).line(17, 3, 13, 15, r[4]).line(25, 6, 23, 15, r[4]).line(9, 10, 8, 16, r[4]).line(21, 9, 25, 16, r[1]).rect(5, 16, 28, 1, r[1]); }
    else p.poly([[6, 18], [32, 18], [28, 26], [19, 24], [10, 27]], r[2]);
    p.ball(33, 20, 4, 3.4, R.clay).line(29, 17, 31, 13, R.clay[3]).line(33, 17, 35, 13, R.clay[3]); pip(p, 30, 12, INK); pip(p, 34, 12, INK);
  } },
  skimmer: { n: 3, w: 40, h: 22, f(p, k) {
    const r = R.saltrock, y = [-2, 0, 2][k];
    p.poly([[38, 11], [20, 5], [4, 3 + y], [12, 11], [4, 19 - y], [20, 17]], r[3]).poly([[38, 11], [20, 11], [4, 19 - y], [20, 17]], r[2]).line(38, 11, 4, 3 + y, r[4]).line(12, 11, 0, 11, r[1], 2).line(34, 10, 14, 10, r[1]); pip(p, 30, 8, INK);
  } },
  rimeling: { n: 5, w: 26, h: 30, f(p, k) {
    // k 4 is the throwing pose
    const r = R.rime, b = [0, 1, 0, 1, 0][k];
    p.ball(13, 21 + b, 9, 8 - b, r).ball(13, 11 + b, 7, 6.5, r).poly([[8, 6 + b], [10, 0 + b], [12, 5 + b]], R.ice[3]).poly([[13, 5 + b], [16, 1 + b], [17, 6 + b]], R.ice[2]);
    pip(p, 14, 10 + b, INK, 2, 3); pip(p, 18, 10 + b, INK, 1, 3); p.rect(15, 15 + b, 3, 1, R.ice[1]);
    if (k === 4) p.line(18, 18, 23, 9, r[1], 2).ball(23, 7, 3, 3, r); else p.line(18, 18 + b, 22, 23, r[1], 2);
    p.line(7, 18 + b, 3, 23, r[1], 2);
  } },
  tuskram: { n: 6, w: 48, h: 38, f(p, k) {
    const r = R.pale, f = R.rime, o = k > 3 ? [2, 4][k - 4] : 0, l = [0, 3, 0, -3, 2, -2][k];
    for (const [x, d] of [[11, l], [17, -l], [28, l], [33, -l]]) p.line(x, 26, x + d, 36, R.char[2], 3);
    p.ball(20, 19 + (o >> 1), 17, 11, r); for (let i = 0; i < 12; i++) p.line(6 + i * 2.4, 26, 5 + i * 2.4, 30 + hash2(i, k, 1) * 3, r[1]);
    for (let i = 0; i < 9; i++) p.line(7 + i * 3, 11 + Math.abs(i - 4) * 0.7, 5 + i * 3, 6 + Math.abs(i - 4), f[3], 2);
    p.ball(37, 19 + o, 7, 7, R.char).line(40, 23 + o, 46, 21 + o, f[4], 2).line(46, 21 + o, 47, 15 + o, f[4], 2).line(36, 13 + o, 31, 8 + o, R.char[3], 3); pip(p, 38, 16 + o, '#a7e2ea');
  } },
  cinderhound: { n: 6, w: 44, h: 30, f(p, k) {
    const r = R.char, e = R.ember, l = [0, 4, 1, -4, 6, 6][k];
    p.line(8, 15, 2, 8 + (k % 2) * 2, e[2], 2).set(1, 7, e[4]);
    p.line(12, 20, 12 - l, 28, r[1], 3).line(16, 20, 16 + l, 28, r[2], 3).line(28, 20, 28 - l, 28, r[1], 3).line(31, 20, 31 + l, 28, r[2], 3);
    p.ball(20, 16, 13, 6.5, r).ball(35, 12, 6, 5, r).poly([[36, 11], [44, 14], [36, 17]], r[2]).poly([[31, 9], [31, 2], [35, 8]], r[1]).line(36, 16, 43, 16, e[3]);
    for (let i = 0; i < 7; i++) p.line(10 + i * 3, 10 + (i % 2), 9 + i * 3, 6 + hash2(i, k, 1) * 4, e[2 + (i + k) % 3], 2);
    pip(p, 37, 10, e[4]); p.line(12, 17, 27, 18, e[1]);
  } },
  ashling: { n: 4, w: 28, h: 30, f(p, k) {
    const r = R.ash;
    for (let i = 0; i < 9; i++) p.ball(14 + S(i * 1.3 + k * 1.57) * (2 + i * 0.55), 6 + i * 2.6, 7.5 - i * 0.7, 4.5 - i * 0.35, r[i < 4 ? 2 : 1]);
    p.ball(14, 11, 8, 7.5, r).ball(14, 13, 4, 4, R.ember).ball(14, 13, 2, 2, '#fff3c4'); pip(p, 16, 7, R.ember[4], 3, 2); pip(p, 10, 7, R.ember[4], 3, 2);
  } },
  gnawer: { n: 4, w: 32, h: 22, f(p, k) {
    const o = [0, 1, 2, 1][k];
    p.ball(14, 12, 12, 7.5, R.loam).ball(25, 12, 5, 4.6, R.clay).rect(26, 13, 5, 2 + o, R.paper[3]).rect(28, 13, 1, 2 + o, R.paper[1]);
    p.line(18, 16, 24 - o, 20, R.clay[3], 2).line(20, 15, 27 - o, 19, R.clay[3], 2).line(8, 17, 5 + o, 20, R.clay[2], 2).line(3, 12, 0, 9, R.clay[2], 2); pip(p, 24, 9, INK); for (let i = 0; i < 6; i++) p.set(6 + i * 3, 7 + (i % 2), R.loam[4]);
  } },
  dripjaw: { n: 3, w: 26, h: 30, f(p, k) {
    // 0 hanging shut, 1 falling open, 2 on the floor
    const r = R.shale, m = R.blood;
    if (k === 0) { p.poly([[4, 0], [22, 0], [18, 14], [13, 27], [8, 14]], r[2]).line(5, 0, 12, 25, r[3]).line(21, 0, 14, 22, r[1]).line(8, 10, 18, 10, r[1]); pip(p, 10, 13, '#ff9a8a', 1, 1); pip(p, 15, 13, '#ff9a8a', 1, 1); return; }
    p.poly([[3, 4], [23, 4], [25, 28], [19, 20], [13, 24], [7, 20], [1, 28]], r[2]).line(4, 5, 2, 26, r[3], 2).line(22, 5, 24, 26, r[1], 2);
    p.poly([[6, 14], [20, 14], [21, 24], [13, 20], [5, 24]], m[1]).poly([[8, 14], [10, 19], [12, 14]], '#fff6e0').poly([[14, 14], [16, 19], [18, 14]], '#fff6e0'); pip(p, 8, 8, '#ff9a8a'); pip(p, 16, 8, '#ff9a8a');
    if (k === 2) p.rect(2, 27, 4, 2, r[1]).rect(20, 27, 4, 2, r[1]);
  } },
  echobat: { n: 4, w: 36, h: 24, f(p, k) {
    const y = [-7, -2, 6, 0][k], r = R.gloam;
    p.poly([[18, 12], [1, 10 + y], [7, 15 + y / 2], [13, 16]], r[2]).poly([[18, 12], [35, 10 + y], [29, 15 + y / 2], [23, 16]], r[1]);
    p.poly([[13, 10], [7, 0], [16, 6]], R.blood[2]).poly([[23, 10], [29, 0], [20, 6]], R.blood[2]).poly([[13, 10], [6, 0], [11, 9]], r[3]).ball(18, 13, 6, 5.5, r).rect(16, 16, 1, 2, '#fff').rect(20, 16, 1, 2, '#fff'); p.set(16, 12, INK).set(20, 12, INK);
  } },
  shalehulk: { n: 6, w: 48, h: 46, f(p, k) {
    const r = R.shale, l = [0, 2, 0, -2, 0, 0][k], up = k === 4 ? -9 : k === 5 ? 5 : 0;
    p.rect(14 + l, 34, 8, 11, r[1]).rect(27 - l, 34, 8, 11, r[1]);
    p.poly([[10, 12], [22, 5], [36, 9], [40, 24], [34, 38], [14, 38], [8, 26]], (x, y) => r[y < 14 ? 3 : x < 18 ? 2 : (x + y * 2) % 11 < 2 ? 0 : 2]).line(22, 6, 18, 20, r[4]).line(18, 20, 26, 36, r[0]);
    p.poly([[36, 14], [45, 18 + up], [46, 34 + up], [37, 34 + up], [35, 22]], r[2]).line(37, 15, 44, 19 + up, r[4]).poly([[9, 16], [1, 22 + up], [2, 36 + up], [10, 36 + up], [13, 24]], r[1]);
    p.rect(24, 14, 13, 5, '#0a0712'); pip(p, 27, 15, R.amber[3], 3, 3); pip(p, 33, 15, R.amber[3], 3, 3); for (let i = 0; i < 6; i++) p.set(12 + i * 4, 9 + (i % 2) * 2, R.fern[3]);
  } },
  fenlurk: { n: 4, w: 46, h: 22, f(p, k) {
    const r = R.fen, g = R.fenglow;
    for (let i = 0; i < 32; i++) { const y = 11 + S(i * 0.28 + k * 1.57) * 3.2 * (1 - i / 40), w = 1.4 + i * 0.13; p.ball(3 + i, y, 2, w, r); if (i % 6 === 2) p.rect(3 + i, y, 2, 1, g[3]); }
    p.ball(37, 11, 7, 5.5, r).poly([[38, 12], [46, 8], [46, 15]], INK).line(39, 9, 45, 8, r[3]).line(39, 15, 45, 16, r[2]); pip(p, 38, 7, g[4]); p.line(36, 6, 40, 1, r[3]).rect(40, 0, 3, 3, g[4]);
  } },
  glimmerfly: { n: 3, w: 34, h: 28, f(p, k) {
    const a = [-6, 0, 5][k];
    p.poly([[15, 12], [4, 4 + a], [10, 14]], '#a7f2df').poly([[17, 12], [24, 1 + a], [21, 13]], '#d3fff2').line(15, 12, 4, 4 + a, '#ffffff');
    p.ball(13, 18, 8, 5.5, R.fenglow).ball(22, 14, 5, 4.6, R.fen); pip(p, 24, 12, '#ffffff'); p.line(25, 17, 30, 20, R.fen[3]).line(10, 22, 8, 26, R.fen[3]).line(15, 22, 16, 26, R.fen[3]);
  } },
  reedstalker: { n: 5, w: 34, h: 46, f(p, k) {
    const r = R.fen, g = R.fenglow, l = [0, 3, 0, -3, 0][k];
    p.line(14, 28, 11 + l, 45, r[3], 2).line(20, 28, 23 - l, 45, r[2], 2);
    p.ball(17, 22, 6, 10, r); for (let i = 0; i < 6; i++) { const x = 11 + i * 2.6, h = 12 + hash2(i, 1, 4) * 8; p.line(x, 16, x - 3 + i, 16 - h, r[3]); p.rect(x - 4 + i, 14 - h, 3, 5, g[2 + i % 2]); }
    p.line(20, 20, 29, 17 + l, r[3], 2).line(29, 17 + l, 32, 24 + l, g[4], 1).line(29, 17 + l, 29, 25 + l, g[4], 1).line(14, 20, 6, 24 - l, r[2], 2); pip(p, 19, 16, g[4], 2, 3); pip(p, 14, 16, g[4], 2, 3);
  } },
  archivist: { n: 4, w: 32, h: 42, f(p, k) {
    // an empty robe with a leaning stack of books where the head should be
    const r = R.archive, o = [0, 1, 0, -1][k];
    p.poly([[10, 17], [22, 17], [26, 33], [20 + o, 41], [16, 36], [11 + o, 41], [6, 33]], (x, y) => r[x < 12 ? 3 : x > 20 ? 1 : 2]).rect(9, 15, 14, 3, R.paper[2]).rect(9, 15, 14, 1, R.paper[4]);
    [[9, 11, 14, R.blood], [10 + o, 7, 12, R.teal], [8 + o, 3, 13, R.amber]].forEach(([x, y, w, c]) => p.rect(x, y, w, 4, c[2]).rect(x, y, w, 1, c[4]).rect(x + w - 2, y + 1, 2, 2, R.paper[4]).rect(x + 2, y + 1, 1, 3, c[1]));
    p.poly([[22, 22 + o], [31, 19 + o], [32, 27 + o], [23, 30 + o]], R.paper[3]).line(24, 24 + o, 30, 22 + o, R.ink[2]).line(24, 26 + o, 29, 25 + o, R.ink[2]).poly([[1, 25 - o], [8, 24 - o], [8, 31 - o], [2, 32 - o]], R.paper[2]);
  } },
  inkguard: { n: 5, w: 40, h: 42, f(p, k) {
    const r = R.ink, l = [0, 2, 0, -2, 4][k], out = k === 4 ? 8 : 0;
    p.rect(12 + l, 30, 6, 11, r[1]).rect(20 - l, 30, 6, 11, r[1]);
    p.poly([[10, 14], [28, 14], [27, 32], [11, 32]], (x, y) => r[x < 14 ? 3 : (y % 5 === 0 ? 1 : 2)]).ball(19, 9, 7, 7.5, r).rect(18, 8, 9, 3, '#06040c').rect(21, 9, 2, 1, '#cfe0ff').rect(24, 9, 2, 1, '#cfe0ff').poly([[14, 4], [19, -4], [22, 3]], r[3]);
    p.rect(27 + out * 0.3, 12, 6, 21, R.archive[2]).rect(27 + out * 0.3, 12, 1, 21, R.archive[4]).rect(29 + out * 0.3, 15, 3, 15, R.archive[3]).line(8, 22, 14 + out * 2, 26, r[4], 2);
    if (k === 4) p.line(20, 26, 39, 26, R.paper[4], 2);
  } },
  blotling: { n: 3, w: 24, h: 22, f(p, k) {
    const r = R.ink, [rx, ry, y] = [[9, 6, 15], [7, 8, 12], [10, 5, 16]][k];
    p.ball(12, y, rx, ry, r).rect(3 + k, 20, 4, 2, r[1]).rect(16, 20, 5, 2, r[1]); pip(p, 13, y - 2, '#ffffff'); pip(p, 17, y - 2, '#ffffff'); p.rect(7, y - ry + 1, 3, 2, r[4]);
  } },
  slagger: { n: 6, w: 52, h: 50, f(p, k) {
    const r = R.basalt, m = R.magma, l = [0, 2, 0, -2, 0, 0][k], up = k === 4 ? -11 : k === 5 ? 6 : 0;
    p.rect(14 + l, 38, 9, 11, r[2]).rect(29 - l, 38, 9, 11, r[1]).ball(26, 25, 17, 17, r).ball(27, 27, 9, 9, m);
    p.line(26, 8, 21, 18, m[2], 2).line(12, 24, 19, 29, m[3]).line(38, 18, 33, 24, m[3]).line(20, 38, 23, 33, m[2]);
    p.ball(45, 28 + up, 6, 8, r).ball(7, 30 + up, 6, 8, r).line(43, 26 + up, 47, 32 + up, m[2]).ball(29, 9, 7, 6, r); pip(p, 29, 7, m[4], 2, 3); pip(p, 33, 7, m[4], 2, 3);
  } },
  stoker: { n: 5, w: 32, h: 38, f(p, k) {
    const r = R.firebrick, l = [0, 2, 0, -2, 0][k];
    p.rect(9 + l, 29, 5, 8, r[1]).rect(17 - l, 29, 5, 8, r[1]).ball(15, 22, 9, 9, r).rect(8, 20, 14, 7, R.char[1]).ball(15, 9, 7, 7, R.greyiron).rect(14, 7, 8, 4, INK).rect(15, 8, 6, 2, R.magma[3]).rect(11, 0, 3, 4, R.greyiron[1]).rect(12, -1, 1, 2, '#74676b');
    if (k === 4) p.line(20, 20, 28, 9, r[3], 3).ball(28, 7, 3.4, 3.4, R.magma); else p.line(20, 20, 27, 26, r[3], 3).line(24, 18, 30, 34, R.greyiron[2], 2);
  } },
  flarewing: { n: 4, w: 46, h: 32, f(p, k) {
    const y = [-11, -3, 7, -1][k], r = R.magma;
    p.poly([[23, 15], [1, 15 + y], [12, 21]], r[2]).poly([[23, 15], [45, 15 + y], [34, 21]], r[1]).line(23, 15, 1, 15 + y, r[4], 2).line(23, 15, 45, 15 + y, r[3], 2).poly([[13, 16], [35, 12], [40, 17], [25, 23]], r[3]).line(13, 16, 35, 12, r[4]).poly([[13, 16], [3, 24], [18, 21]], r[1]); pip(p, 33, 14, INK);
  } },
  nimbling: { n: 3, w: 34, h: 26, f(p, k) {
    const r = R.cloud, b = [0, 1, 0][k];
    p.ball(10, 14 + b, 8, 6.5, r).ball(24, 14 + b, 8, 6.5, r).ball(17, 10 + b, 9, 8, r); pip(p, 17, 10 + b, INK, 2, 3); pip(p, 23, 10 + b, INK, 2, 3); p.line(15, 8 + b, 19, 9 + b, INK).line(25, 8 + b, 22, 9 + b, INK);
    for (let i = 0; i < 4; i++) p.line(9 + i * 5, 21 + ((i + k) % 3), 8 + i * 5, 24 + ((i + k) % 3), R.water[3]);
  } },
  snuffling: { n: 4, w: 24, h: 24, f(p, k) {
    const o = [0, 1, 0, -1][k], b = R.brass;
    p.line(12, 5, 12, 1, b[1], 2).line(12, 1, 17, 2, b[3]).ball(12, 10, 6, 6, b).rect(6, 10, 12, 4, b[2]).rect(6, 10, 2, 4, b[3]).rect(4, 14, 16, 2, b[3]).rect(4, 15, 16, 1, b[0]);
    for (let i = 0; i < 4; i++) p.line(6 + i * 4, 17, 5 + i * 4 + o * (i % 2 ? 1 : -1), 22, i % 2 ? '#7fb4d8' : '#4a5f8a');
  } },

  // ---------------------------------------------------------------- bosses
  thornback: { n: 7, w: 84, h: 68, f(p, k) {
    // 0..3 walk, 4..5 curled, 6 roar
    const t = R.thorn, m = R.loam;
    if (k === 4 || k === 5) {
      for (let i = 0; i < 26; i++) { const a = i / 26 * TAU + (k - 4) * 0.12, l = 30 + (i % 3) * 2.5; p.line(42, 35, 42 + C(a) * l, 35 + S(a) * l, t[1 + i % 3], 3); p.rect(41 + C(a) * l, 34 + S(a) * l, 2, 2, t[4]); }
      p.ball(42, 35, 22, 22, t); for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + (k - 4) * 0.2; p.rect(41 + C(a) * 13, 34 + S(a) * 13, 3, 3, R.amber[2]); } p.ball(42, 35, 6, 6, R.amber); return;
    }
    const l = [0, 4, 0, -4, 0, 0, 0][k], ro = k === 6 ? -4 : 0;
    for (const [x, d] of [[18, l], [30, -l], [46, l], [56, -l]]) p.rect(x + d, 54, 8, 12, m[1]).rect(x + d, 63, 10, 3, m[3]);
    for (let row = 0; row < 3; row++) for (let i = 0; i < 13; i++) { const a = Math.PI + 0.02 + i * 0.235 + row * 0.08, len = 34 - row * 5; p.line(36, 44, 36 + C(a) * len * 1.02, 46 + S(a) * len, t[(i + row) % 3 + (row > 1 ? 1 : 0)], 3); p.rect(35 + C(a) * len * 1.02, 45 + S(a) * len, 2, 2, t[4]); }
    p.ball(36, 44, 25, 16, t); for (const [x, y] of [[22, 37], [33, 32], [44, 36], [28, 46]]) p.ball(x, y, 3, 3, R.amber);
    p.ball(64, 45 + ro, 14, 12, m).ball(76, 48 + ro, 6, 5, m).rect(79, 45 + ro, 4, 4, INK).line(58, 34 + ro, 53, 25 + ro, m[3], 5).rect(66, 39 + ro, 5, 5, R.amber[4]).rect(68, 40 + ro, 2, 3, INK).line(64, 36 + ro, 72, 39 + ro, INK, 2);
    if (ro) p.poly([[66, 50], [82, 47], [76, 60], [66, 58]], R.blood[1]).rect(70, 49, 2, 4, '#fff6e0').rect(77, 49, 2, 4, '#fff6e0'); else p.line(66, 53, 80, 53, INK).rect(70, 52, 2, 4, '#fff6e0').rect(76, 52, 2, 4, '#fff6e0');
  } },
  snuffmother: { n: 4, w: 108, h: 112, f(p, k) {
    const r = R.gloam, b = R.brass, s = [0, 2, 0, -2][k];
    // trailing shroud
    for (let i = 0; i < 9; i++) { const x = 20 + i * 8.5, l = 84 + hash2(i, 2, 3) * 22 + S(i + k * 1.57) * 4; p.poly([[x, 58], [x + 10, 58], [x + 6 + s * (i % 2 ? 1 : -1), l]], r[i % 2]); }
    // moth wings behind
    p.poly([[46, 50], [2, 28 + s * 2], [8, 62], [38, 74]], r[1]).poly([[62, 50], [106, 28 + s * 2], [100, 62], [70, 74]], r[1]).line(46, 50, 3, 29 + s * 2, r[3], 2).line(62, 50, 105, 29 + s * 2, r[3], 2);
    p.ball(22, 48 + s, 7, 8, r[2]).ball(22, 48 + s, 3.4, 4, b[2]).ball(86, 48 + s, 7, 8, r[2]).ball(86, 48 + s, 3.4, 4, b[2]);
    p.ball(54, 60, 23, 24, r);
    // the great snuffer cap, tiered
    p.line(54, 14, 54, 4, b[1], 4).line(54, 4, 76, 3, b[3], 3).line(76, 3, 84, 10, b[2], 3).ball(54, 31, 28, 21, b).rect(26, 30, 56, 13, b[2]).rect(26, 30, 5, 13, b[3]).rect(75, 30, 7, 13, b[1]).rect(22, 42, 64, 6, b[2]).rect(22, 42, 64, 1, b[4]).rect(22, 47, 64, 1, b[0]);
    for (const x of [30, 42, 54, 66, 78]) p.ball(x, 45, 2, 2, r[3]); p.rect(28, 32, 52, 1, b[1]).rect(28, 36, 52, 1, b[4]).rect(40, 16, 8, 4, b[4]);
    p.ball(54, 57, 17, 9, '#04020a');
    for (const [x, y, w] of [[41, 53, 5], [62, 53, 5], [48, 60, 3], [57, 60, 3]]) p.rect(x, y, w, w - 1, '#b8f0ff').rect(x + 1, y + 1, w - 2, 1, '#ffffff');
    p.line(34, 66, 18, 82 + s, r[3], 3).line(74, 66, 90, 82 - s, r[3], 3).line(18, 82 + s, 14, 92 + s, b[2], 2).line(18, 82 + s, 22, 92 + s, b[2], 2).line(90, 82 - s, 86, 92 - s, b[2], 2).line(90, 82 - s, 94, 92 - s, b[2], 2);
  } },
  index: { n: 4, w: 116, h: 84, f(p, k) {
    // 0..2 pages breathing, 3 snapped shut
    const c = R.archive, g = R.paper, i = R.ink;
    if (k === 3) { p.rect(30, 12, 56, 64, c[2]).rect(30, 12, 6, 64, c[1]).rect(36, 12, 50, 2, c[4]).rect(84, 16, 4, 56, g[3]); for (let y = 18; y < 72; y += 3) p.rect(84, y, 4, 1, g[1]); p.ball(61, 44, 15, 15, R.brass).ball(61, 44, 10, 10, i[1]).rect(55, 38, 12, 3, '#b8c6ff').rect(55, 43, 12, 3, '#b8c6ff').rect(55, 48, 8, 3, '#b8c6ff'); return; }
    const o = [0, 3, 6][k];
    p.poly([[58, 22], [6, 8 + o], [3, 62 + o], [58, 78]], c[2]).poly([[58, 22], [110, 8 + o], [113, 62 + o], [58, 78]], c[1]);
    for (let q = 0; q < 3; q++) p.poly([[58, 20 - q], [11 + q * 2, 6 + o + q * 2], [10 + q * 2, 56 + o - q], [58, 70 - q * 2]], g[2 + (q % 2)]).poly([[58, 20 - q], [105 - q * 2, 6 + o + q * 2], [106 - q * 2, 56 + o - q], [58, 70 - q * 2]], g[1 + (q % 2)]);
    for (let y = 0; y < 6; y++) { const f = y * 7; if (y === 2 || y === 3) continue; p.line(19, 15 + o * 0.8 + f, 51, 25 + f, i[2]).line(65, 25 + f, 97, 15 + o * 0.8 + f, i[2]); }
    // two paragraphs that are looking at you
    for (const [x, y] of [[25, 30 + o * 0.6], [77, 30 + o * 0.6]]) p.ball(x + 8, y + 6, 11, 8, i[0]).ball(x + 8, y + 6, 7, 5, '#b8c6ff').rect(x + 5, y + 4, 7, 1, i[0]).rect(x + 5, y + 6, 5, 1, i[0]).rect(x + 5, y + 8, 7, 1, i[0]);
    p.line(58, 20, 58, 76, c[0], 3).line(58, 76, 56, 83, R.blood[2], 2);
    for (let q = 0; q < 5; q++) p.rect(14 + q * 19, 68 + hash2(q, k, 3) * 8, 2, 5 + hash2(q, k, 4) * 6, i[1]);
  } },
  kilnheart: { n: 4, w: 112, h: 112, f(p, k) {
    // 0..1 armoured, 2..3 shell gone: the bare shard
    const g = R.greyiron, f = R.firebrick, m = R.magma;
    if (k > 1) {
      for (let i = 0; i < 20; i++) { const a = i / 20 * TAU + (k - 2) * 0.16, l = 38 + (i % 2) * 14; p.poly([[56 + C(a - 0.12) * 28, 56 + S(a - 0.12) * 28], [56 + C(a) * l, 56 + S(a) * l], [56 + C(a + 0.12) * 28, 56 + S(a + 0.12) * 28]], m[i % 2 ? 3 : 2]); }
      p.ball(56, 56, 32, 32, m[2]).ball(56, 56, 27, 27, m[3]).ball(55, 55, 20, 20, m[4]).ball(54, 54, 12, 12, '#ffffff');
      for (const [x, y, x2, y2] of [[34, 40, 46, 50], [70, 34, 62, 46], [76, 66, 66, 62], [44, 78, 50, 68]]) p.line(x, y, x2, y2, m[1], 2); return;
    }
    p.ball(56, 56, 48, 48, f); for (let y = 12; y < 104; y += 8) for (let x = y % 16 > 7 ? 10 : 18; x < 104; x += 16) if (p.get(x, y) && Math.hypot(x - 56, y - 56) > 32) p.rect(x, y, 1, 6, f[0]).rect(x, y + 6, 14, 1, f[0]);
    p.ball(56, 56, 33, 33, g).ball(56, 56, 28, 28, '#16070c').ball(56, 60, 23, 20, m[1]).ball(56, 62, 18, 14, m[2]).ball(56, 64 - k, 12, 9, m[3]).ball(56, 66 - k, 6, 5, m[4]);
    for (let i = 0; i < 7; i++) p.rect(30 + i * 8, 32, 3, 49, g[1]).rect(30 + i * 8, 32, 1, 49, g[3]);
    for (let i = 0; i < 14; i++) { const a = i / 14 * TAU; p.rect(55 + C(a) * 30, 55 + S(a) * 30, 3, 3, g[4]); }
    p.rect(20, 2, 12, 20, g[1]).rect(80, 2, 12, 20, g[1]).rect(18, 2, 16, 3, g[3]).rect(78, 2, 16, 3, g[3]); p.line(34, 40, 48, 46, INK, 4).line(78, 40, 64, 46, INK, 4).rect(40, 48, 9, 5, m[4]).rect(63, 48, 9, 5, m[4]);
  } },
  kilnfist: { n: 2, w: 56, h: 56, f(p, k) {
    const g = R.greyiron, m = R.magma;
    p.rect(8, 10, 40, 36, g[2]).rect(8, 10, 40, 3, g[4]).rect(8, 10, 3, 36, g[3]).rect(45, 13, 3, 33, g[1]).rect(8, 43, 40, 3, g[1]);
    for (let i = 0; i < 4; i++) p.rect(11 + i * 9, 38, 7, 13, g[2]).rect(11 + i * 9, 38, 7, 2, g[4]).rect(16 + i * 9, 40, 2, 11, g[1]); p.rect(15, 18, 26, 14, INK).rect(17, 20, 22, 10, m[k ? 3 : 2]).rect(20, 22, 16, 5, m[4]); for (const [x, y] of [[10, 13], [43, 13], [10, 34], [43, 34]]) p.rect(x, y, 3, 3, R.brass[3]); p.rect(20, 2, 16, 8, g[1]).rect(20, 2, 16, 2, g[3]);
  } },
  indexcard: { n: 2, w: 28, h: 32, f(p, k) {
    p.rect(4, 3, 20, 26, R.paper[3]).rect(4, 3, 20, 1, R.paper[4]).rect(23, 4, 1, 25, R.paper[1]).rect(4, 8, 20, 1, R.blood[2]); for (let i = 0; i < 5; i++) p.rect(7, 12 + i * 3, 9 + hash2(i, k, 1) * 6, 1, R.ink[2]); p.rect(9, 0, 10, 4, R.archive[3]);
  } },

  // ---------------------------------------------------------------- companions
  hoglet: { n: 4, w: 20, h: 18, f(p, k) { for (let i = 0; i < 11; i++) { const a = i / 11 * TAU + k * 0.14; p.line(10, 9, 10 + C(a) * 8, 9 + S(a) * 8, R.thorn[2 + i % 2]); } p.ball(10, 9, 5, 5, R.amber); pip(p, 11, 7, INK, 2, 2); } },
  lampmoth: { n: 4, w: 28, h: 22, f(p, k) { const y = [-5, -1, 4, 0][k]; p.poly([[14, 10], [3, 8 + y], [9, 15]], R.amber[3]).poly([[14, 10], [25, 8 + y], [19, 15]], R.amber[2]).line(14, 10, 3, 8 + y, R.amber[4]).ball(14, 11, 3, 5, R.paper).set(15, 8, INK).line(13, 6, 10, 2, R.paper[2]).line(15, 6, 18, 2, R.paper[2]); } },
  mote: { n: 4, w: 18, h: 18, f(p, k) { const o = [0, 1, 0, -1][k]; for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + k * 0.26; p.line(9, 9, 9 + C(a) * 7, 9 + S(a) * 7, R.fenglow[3]); } p.ball(9, 9, 5.4, 5.4, R.fenglow).ball(9, 9, 4, 4, '#eafff6'); pip(p, 9, 7 + (o > 0 ? 1 : 0), INK, 1, 3); pip(p, 12, 7 + (o > 0 ? 1 : 0), INK, 1, 3); p.set(10, 12, '#e4647a').set(11, 12, '#e4647a'); } },
  inkling: { n: 4, w: 24, h: 26, f(p, k) { const s = [0, 1, 0, -1][k]; p.ball(12, 10, 7, 7, R.ink); for (let i = 0; i < 4; i++) p.line(7 + i * 3.4, 15, 6 + i * 4 + s * (i % 2 ? 1 : -1), 24, R.ink[2], 2); pip(p, 12, 8, '#ffffff', 2, 3); pip(p, 16, 8, '#ffffff', 2, 3); p.rect(7, 4, 4, 2, R.ink[4]); } },
};

export function buildCreatureArt(defs) {
  for (const key in art) {
    const a = art[key], frames = [];
    for (let k = 0; k < a.n; k++) {
      const p = new Px(a.w + 2, a.h + 2), inner = new Px(a.w, a.h);
      a.f(inner, k);
      p.stamp(inner, 1, 1).outline(INK);
      frames.push(p.canvas());
    }
    const d = defs[key] || { w: a.w - 8, h: a.h - 8 };
    creatureArt[key] = { frames, w: a.w + 2, h: a.h + 2, ox: (d.w - a.w - 2) / 2, oy: d.fly || d.swim || !defs[key] ? (d.h - a.h - 2) / 2 : d.h - a.h - 1 };
  }
}

// ==================================================================== lamplings
// 30 x 40 sprite over a 12 x 28 hitbox. Pose: 0 stand, 1..6 walk, 7 jump, 8 fall, 9 sit/swim.
const HEADS = {
  storm(p, y, b) { // the player: a square storm lantern
    p.rect(12, y, 6, 1, b[2]).rect(12, y + 1, 1, 2, b[2]).rect(17, y + 1, 1, 2, b[1]);
    p.rect(9, y + 3, 12, 2, b[3]).rect(9, y + 3, 12, 1, b[4]).rect(10, y + 5, 10, 8, '#ffcf7a').rect(11, y + 6, 8, 6, '#ffe9ae').rect(10, y + 5, 1, 8, b[2]).rect(19, y + 5, 1, 8, b[1]).rect(9, y + 13, 12, 2, b[2]).rect(9, y + 13, 12, 1, b[3]);
  },
  miner(p, y, b) { p.ball(15, y + 8, 7, 6.5, '#ffcf7a').ball(15, y + 8, 5, 4.6, '#ffe9ae').rect(7, y + 3, 15, 3, R.greyiron[2]).rect(9, y, 11, 4, R.greyiron[3]).rect(9, y, 11, 1, R.greyiron[4]).rect(18, y + 1, 4, 4, b[3]).rect(19, y + 2, 2, 2, '#ffffff').rect(9, y + 13, 12, 2, R.greyiron[1]); },
  candlestick(p, y) { const w = R.wax; p.rect(10, y + 4, 10, 11, w[3]).rect(10, y + 4, 2, 11, w[4]).rect(18, y + 4, 2, 11, w[2]).rect(9, y + 6, 1, 5, w[3]).rect(20, y + 5, 1, 7, w[2]).rect(15, y + 2, 1, 2, INK).rect(14, y - 2, 3, 4, '#ffb347').rect(15, y - 3, 1, 4, '#fff6d0'); },
  paper(p, y) { p.ball(15, y + 8, 8, 7, '#ffd894').ball(15, y + 8, 6, 5.4, '#fff0c4'); for (const d of [-4, 0, 4]) p.rect(8, y + 8 + d, 15, 1, '#d9a35c', 170); p.rect(11, y, 8, 2, R.blood[2]).rect(11, y + 14, 8, 1, R.blood[2]); },
  boiler(p, y) { const g = R.firebrick; p.ball(15, y + 7, 8, 7.5, g).rect(8, y + 8, 15, 6, g[2]).ball(16, y + 8, 5.5, 5, R.brass[2]).ball(16, y + 8, 4.2, 4, '#ffcf7a').rect(11, y - 3, 3, 4, g[1]).rect(10, y - 4, 5, 1, g[3]); },
  jar(p, y) { p.rect(9, y + 3, 12, 12, '#6b5fa0').rect(10, y + 4, 10, 10, '#8f84c8').rect(10, y + 4, 1, 10, '#e4e0ff').rect(10, y, 10, 3, R.pine[2]).rect(10, y, 10, 1, R.pine[4]); for (const [x, q] of [[12, 5], [17, 7], [13, 12], [18, 12]]) p.rect(x, y + q, 2, 1, '#e6ff9a'); },
  cracked(p, y) { p.ball(15, y + 8, 7.5, 7, '#ffcf7a').ball(15, y + 8, 5.4, 5, '#ffe9ae').rect(9, y + 1, 12, 2, R.clay[2]).rect(9, y + 13, 12, 2, R.clay[1]).line(20, y + 2, 17, y + 6, '#6b4340').line(17, y + 6, 20, y + 9, '#6b4340').line(20, y + 9, 18, y + 13, '#6b4340').rect(11, y + 11, 4, 4, R.tallow[3]).rect(12, y + 15, 2, 2, R.tallow[2]); },
  reading(p, y) { p.poly([[6, y + 7], [10, y], [20, y], [24, y + 7]], R.leaf[2]).rect(10, y, 10, 1, R.leaf[4]).rect(6, y + 6, 18, 1, R.leaf[1]).rect(10, y + 7, 10, 7, '#ffe9ae').rect(13, y + 14, 4, 1, R.brass[2]); },
};

export function drawLampling(look, pose, gear = {}) {
  const p = new Px(30, 42);
  const coat = gear.body || R[look.coat] || R.cloth, boots = gear.feet || R.char, scarf = R[look.scarf] || R.teal;
  const bob = pose === 2 || pose === 5 ? 1 : 0, y = 3 + bob;
  const step = pose >= 1 && pose <= 6 ? S((pose - 1) / 6 * TAU) : 0;
  // legs
  const leg = (dx, lift, c) => { p.rect(13 + dx, 30, 3, 8 - lift, R.char[2]); p.rect(12 + dx + (dx > 0 ? 1 : 0), 37 - lift, 5, 3, c[2]).rect(12 + dx + (dx > 0 ? 1 : 0), 37 - lift, 5, 1, c[3]); };
  if (pose === 7) { leg(-3, 3, boots); leg(3, 1, boots); }
  else if (pose === 8) { leg(-4, 1, boots); leg(4, 2, boots); }
  else { leg(-1 - step * 4, Math.max(0, -step) * 2, boots); leg(1 + step * 4, Math.max(0, step) * 2, boots); }
  // coat
  p.poly([[10, 17 + y], [20, 17 + y], [22, 33], [8, 33]], (x, yy) => coat[x < 11 ? 3 : x > 18 ? 1 : 2]);
  p.rect(8, 32, 14, 1, coat[1]).rect(15, 20 + y, 1, 11 - y + 3, coat[1]).rect(16, 21 + y, 1, 1, R.brass[3]).rect(16, 25 + y, 1, 1, R.brass[3]);
  // back arm
  if (!gear.hideArm) p.rect(9 - Math.round(step * 2), 19 + y, 3, 8, coat[1]).rect(9 - Math.round(step * 2), 26 + y, 3, 2, R.wax[2]);
  // scarf with a tail
  p.rect(9, 15 + y, 12, 3, scarf[2]).rect(9, 15 + y, 12, 1, scarf[3]);
  const wave = pose === 7 ? 3 : pose === 8 ? -5 : Math.round(step * 1.5);
  p.line(9, 16 + y, 4, 18 + y + wave, scarf[2], 2).line(4, 18 + y + wave, 2, 21 + y + wave, scarf[1], 2);
  HEADS[look.lamp](p, y, R.brass);
  // face: two plain dots
  if (look.lamp !== 'reading') p.rect(14, y + 8, 2, 3, INK).rect(18, y + 8, 2, 3, INK); else p.rect(14, y + 9, 2, 3, INK).rect(17, y + 9, 2, 3, INK);
  if (gear.head) { const h = gear.head; p.poly([[5, y + 6], [10, y - 1], [20, y - 1], [25, y + 6]], h[2]).line(10, y - 1, 5, y + 5, h[4]).rect(10, y - 1, 10, 1, h[4]).rect(5, y + 5, 20, 1, h[1]).rect(20, y + 1, 1, 4, h[1]); }
  const o = new Px(32, 44);
  return o.stamp(p, 1, 1).outline(INK);
}
export function lamplingSheet(look, gear) {
  const out = [];
  for (let i = 0; i < 9; i++) out.push(drawLampling(look, i, gear).canvas());
  return out;
}
export function armSprite(ramp) {
  const p = new Px(6, 14);
  p.rect(1, 1, 4, 9, ramp[2]).rect(1, 1, 1, 9, ramp[3]).rect(4, 1, 1, 9, ramp[1]).rect(1, 10, 4, 3, R.wax[3]);
  return p.outline(INK).canvas();
}
