// Saves live in IndexedDB. A save can also be copied out as text and pasted into another browser.
import { World } from '../world/world.js';

const DB = 'wickfall', STORE = 'worlds';
const LAYERS = ['tiles', 'walls', 'meta', 'liq', 'liqType', 'seen', 'surface', 'biome'];
const memory = new Map(); // fallback when storage is blocked
export const store = { ok: true };

function open() {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'id' });
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
}
async function tx(mode, fn) {
  const db = await open();
  return new Promise((res, rej) => {
    const t = db.transaction(STORE, mode), q = fn(t.objectStore(STORE));
    t.oncomplete = () => { db.close(); res(q && q.result); }; t.onerror = t.onabort = () => { db.close(); rej(t.error); };
  });
}
export async function listSaves() {
  try { return ((await tx('readonly', (s) => s.getAll())) || []).map(head).sort((a, b) => b.played - a.played); }
  catch { store.ok = false; return [...memory.values()].map(head); }
}
const head = (s) => ({ id: s.id, name: s.world.name, w: s.world.w, played: s.played, minutes: s.game.minutes, shards: s.game.shards, day: s.game.day, mode: s.game.mode });
export async function putSave(s) { try { await tx('readwrite', (st) => st.put(s)); store.ok = true; } catch { store.ok = false; memory.set(s.id, s); } }
export async function getSave(id) { try { return (await tx('readonly', (s) => s.get(id))) || memory.get(id); } catch { return memory.get(id); } }
export async function deleteSave(id) { memory.delete(id); try { await tx('readwrite', (s) => s.delete(id)); } catch { /* storage blocked */ } }

export function packWorld(w) {
  const o = { w: w.w, h: w.h, seed: w.seed, name: w.name, zones: w.zones, spawn: w.spawn, lampAt: w.lampAt, horizon: w.horizon, waylamps: w.waylamps, chests: [...w.chests], wires: w.wires.slice(), liar: w.liar, vaults: w.vaults, shardsHome: w.shardsHome };
  for (const k of LAYERS) o[k] = w[k].slice();
  return o;
}
export function unpackWorld(o) {
  const w = new World(o.w, o.h, o.seed, o.name);
  for (const k of LAYERS) w[k].set(o[k]);
  w.zones = o.zones; w.spawn = o.spawn; w.lampAt = o.lampAt; w.horizon = o.horizon; w.waylamps = o.waylamps; w.chests = new Map(o.chests);
  w.wires.set(o.wires); w.liar = o.liar; w.vaults = o.vaults; w.shardsHome = o.shardsHome;
  return w;
}

// ------------------------------------------------------------ text export
const MARK = 'WICKFALL1.';
async function squeeze(bytes, C) { return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new C('gzip'))).arrayBuffer()); }
export async function toText(save) {
  const arrays = [], json = JSON.stringify(save, (k, v) => (ArrayBuffer.isView(v) ? { $a: arrays.push(v) - 1, t: v.constructor.name } : v));
  const jb = new TextEncoder().encode(json), parts = [new Uint8Array(new Uint32Array([jb.length, arrays.length]).buffer), jb];
  for (const a of arrays) { parts.push(new Uint8Array(new Uint32Array([a.byteLength]).buffer), new Uint8Array(a.buffer, a.byteOffset, a.byteLength)); }
  const packed = await squeeze(await new Blob(parts).arrayBuffer(), CompressionStream);
  let s = '';
  for (let i = 0; i < packed.length; i += 0x8000) s += String.fromCharCode(...packed.subarray(i, i + 0x8000));
  return MARK + btoa(s);
}
export async function fromText(text) {
  text = text.trim();
  if (!text.startsWith(MARK)) throw new Error('That is not a Wickfall save code.');
  const bin = atob(text.slice(MARK.length)), raw = await squeeze(Uint8Array.from(bin, (c) => c.charCodeAt(0)), DecompressionStream);
  const dv = new DataView(raw.buffer), jl = dv.getUint32(0, true), n = dv.getUint32(4, true);
  let p = 8 + jl;
  const arrays = [];
  for (let i = 0; i < n; i++) { const l = dv.getUint32(p, true); p += 4; arrays.push(raw.slice(p, p + l)); p += l; }
  const types = { Uint8Array, Int16Array, Float32Array, Float64Array };
  const save = JSON.parse(new TextDecoder().decode(raw.subarray(8, 8 + jl)), (k, v) => (v && typeof v === 'object' && '$a' in v ? new types[v.t](arrays[v.$a].buffer) : v));
  if (!save.world || !save.game || !Number.isInteger(save.world.w) || save.world.tiles.length !== save.world.w * save.world.h) throw new Error('That save code is damaged.');
  return save;
}
