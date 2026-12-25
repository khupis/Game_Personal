// Slot helpers. A slot is null or { id, n, mod? }.
import { ITEMS, maxStack } from '../data/items.js';

export const BAG = 50; // first 10 are the hotbar

export function addTo(slots, id, n = 1, mod = undefined, end = slots.length) {
  const max = maxStack(id);
  if (!mod) for (let i = 0; i < end && n > 0; i++) {
    const s = slots[i];
    if (s && s.id === id && !s.mod && s.n < max) { const k = Math.min(n, max - s.n); s.n += k; n -= k; }
  }
  for (let i = 0; i < end && n > 0; i++) if (!slots[i]) { const k = Math.min(n, max); slots[i] = mod ? { id, n: k, mod } : { id, n: k }; n -= k; }
  return n; // what did not fit
}
export function countIn(slots, id) { let n = 0; for (const s of slots) if (s && s.id === id) n += s.n; return n; }
export function takeFrom(slots, id, n = 1) {
  for (let i = slots.length - 1; i >= 0 && n > 0; i--) {
    const s = slots[i];
    if (!s || s.id !== id) continue;
    const k = Math.min(n, s.n); s.n -= k; n -= k;
    if (!s.n) slots[i] = null;
  }
  return n === 0;
}
const ORDER = ['tool', 'weapon', 'ammo', 'hook', 'consumable', 'armor', 'charm', 'key', 'throw', 'block', 'wall', 'furniture', 'seed', 'material', 'coin'];
export function sortSlots(slots, from = 0) {
  const pool = [];
  for (let i = from; i < slots.length; i++) if (slots[i]) { pool.push(slots[i]); slots[i] = null; }
  pool.sort((a, b) => ORDER.indexOf(ITEMS[a.id].type) - ORDER.indexOf(ITEMS[b.id].type) || (ITEMS[b.id].rarity - ITEMS[a.id].rarity) || (a.id < b.id ? -1 : 1));
  const tail = slots.slice(from);
  for (const s of pool) addTo(tail, s.id, s.n, s.mod);
  for (let i = from; i < slots.length; i++) slots[i] = tail[i - from];
}
/** Move everything from `src` that already has a stack in `dst`. */
export function quickStack(src, dst, from = 10) {
  let moved = 0;
  for (let i = from; i < src.length; i++) {
    const s = src[i];
    if (!s || s.mod || !dst.some((d) => d && d.id === s.id)) continue;
    const left = addTo(dst, s.id, s.n); moved += s.n - left;
    if (left) s.n = left; else src[i] = null;
  }
  return moved;
}
