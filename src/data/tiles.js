// Every block and placed object. Tile ids are array positions and are written into saves,
// so only ever append to this list.
import { R } from './palette.js';

export const TILES = [];
export const T = {};

function def(key, name, p = {}) {
  const t = {
    id: TILES.length, key, name,
    solid: false, platform: false,
    hp: 50, power: 0, tool: 'pick',
    drop: undefined,            // item key, null for nothing, undefined means same key as the tile
    light: null,                // [r, g, b], each 0..1.2
    tex: null,                  // { style, ramp, ... } for ground blocks
    turf: null, base: null,     // turf colour ramp and the soil key it grows on
    w: 1, h: 1, anchor: null,   // object footprint; anchor: floor | ceil | wall | any
    falls: false, soft: false,  // soft: other blocks may be placed over it
    station: null, object: false,
    ...p,
  };
  if (t.w > 1 || t.h > 1 || t.anchor) t.object = true;
  if (t.drop === undefined) t.drop = key;
  TILES.push(t);
  T[key] = t.id;
  return t;
}
const ground = (key, name, style, ramp, p = {}) =>
  def(key, name, { solid: true, tex: { style, ramp }, map: ramp[2], ...p });
const ore = (key, name, base, ramp, p = {}) =>
  def(key, name, { solid: true, tex: { style: 'ore', ramp: base, ore: ramp }, map: ramp[3], ...p });
const obj = (key, name, w, h, p = {}) =>
  def(key, name, { w, h, anchor: 'floor', object: true, hp: 30, map: '#c08a5e', ...p });

def('air', 'Air', { drop: null });

// Ground
ground('loam', 'Loam', 'soil', R.loam);
ground('fernturf', 'Fern Turf', 'soil', R.loam, { turf: R.fern, base: 'loam', drop: 'loam', map: R.fern[2] });
ground('shale', 'Shale', 'rock', R.shale, { hp: 95 });
ground('basalt', 'Basalt', 'rock', R.basalt, { hp: 150, power: 50 });
ground('clay', 'Red Clay', 'soil', R.clay, { hp: 55 });
ground('salt', 'Loose Salt', 'grain', R.salt, { falls: true, hp: 40 });
ground('saltrock', 'Saltrock', 'strata', R.saltrock, { hp: 85 });
ground('rime', 'Rime', 'soil', R.rime, { hp: 45 });
ground('ice', 'Blue Ice', 'ice', R.ice, { hp: 75, slick: true });
ground('ash', 'Ash', 'soil', R.ash, { hp: 45 });
ground('emberturf', 'Ember Turf', 'soil', R.ash, { turf: R.ember, base: 'ash', drop: 'ash', map: R.ember[2] });
ground('fenmud', 'Fen Mud', 'soil', R.fen, { hp: 50 });
ground('fenturf', 'Glowmoss', 'soil', R.fen, { turf: R.fenglow, base: 'fenmud', drop: 'fenmud', light: [0.05, 0.3, 0.3], map: R.fenglow[2] });
ground('glazestone', 'Glazestone', 'ice', R.ink, { hp: 220, power: 80 });
ground('cloudfluff', 'Cloudfluff', 'cloud', R.cloud, { hp: 30 });

// Ores
ore('verdite_ore', 'Verdite Ore', R.shale, R.verdite, { hp: 120, power: 25 });
ore('greyiron_ore', 'Greyiron Ore', R.shale, R.greyiron, { hp: 150, power: 40 });
ore('violane_ore', 'Violane Ore', R.shale, R.violane, { hp: 190, power: 58, light: [0.1, 0.03, 0.16] });
ore('cinder_ore', 'Cinderite Ore', R.basalt, R.cinder, { hp: 260, power: 82, light: [0.3, 0.12, 0.03] });
ore('solace_ore', 'Solace Ore', R.shale, R.solace, { hp: 340, power: 105, light: [0.42, 0.34, 0.12] });
ore('amber_ore', 'Buried Amber', R.loam, R.amber, { hp: 90, drop: 'amber', light: [0.22, 0.12, 0.02] });

// Building blocks
ground('pine_plank', 'Lanternpine Planks', 'plank', R.pine, { hp: 40 });
ground('pale_plank', 'Palewood Planks', 'plank', R.pale, { hp: 40 });
ground('char_plank', 'Charwood Planks', 'plank', R.char, { hp: 40 });
ground('shale_brick', 'Shale Brick', 'brick', R.shale, { hp: 95 });
ground('salt_brick', 'Salt Brick', 'brick', R.salt, { hp: 85 });
ground('rime_brick', 'Rime Brick', 'brick', R.rime, { hp: 85 });
ground('clay_brick', 'Clay Brick', 'brick', R.clay, { hp: 85 });
ground('archive_brick', 'Archive Brick', 'brick', R.archive, { hp: 260, power: 80 });
ground('firebrick', 'Firebrick', 'brick', R.firebrick, { hp: 240, power: 80 });
ground('glass', 'Pane Glass', 'glass', R.glass, { hp: 20, clear: true });
ground('amber_block', 'Amber Block', 'ice', R.amber, { hp: 60, light: [0.6, 0.38, 0.12] });
ground('solace_brick', 'Solace Brick', 'brick', R.solace, { hp: 120, light: [0.35, 0.28, 0.1] });

def('platform', 'Plank Walkway', { platform: true, hp: 15, map: R.pine[2], anchor: 'any' });
def('thorns', 'Bramble', { hp: 40, drop: 'thorn_barb', hurt: 14, map: R.thorn[1], anchor: 'any' });

// Light
def('candle', 'Candle', { hp: 5, light: [1.05, 0.78, 0.42], anchor: 'any', map: '#ffd98a' });
def('candle_out', 'Snuffed Candle', { hp: 5, drop: 'candle', anchor: 'any', map: '#6b5a4a' });
def('hang_lantern', 'Hanging Lantern', { hp: 10, light: [1.12, 0.84, 0.5], anchor: 'ceil', map: '#ffd98a' });
def('fen_lamp', 'Fen Lamp', { hp: 10, light: [0.4, 1.0, 0.92], anchor: 'any', map: R.fenglow[3] });
def('rime_lamp', 'Rime Lamp', { hp: 10, light: [0.6, 0.85, 1.12], anchor: 'any', map: R.rime[3] });

// Crafting stations and furniture
obj('workbench', 'Workbench', 2, 1, { station: 'workbench', top: true });
obj('smelter', 'Smelter', 3, 2, { station: 'smelter', light: [0.75, 0.36, 0.12] });
obj('forge', 'Forge Block', 2, 1, { station: 'forge' });
obj('alembic', 'Alembic', 2, 2, { station: 'alembic', light: [0.1, 0.32, 0.3] });
obj('lamptable', "Lampwright's Table", 3, 2, { station: 'lamptable', light: [0.5, 0.42, 0.2] });
obj('chest', 'Pine Chest', 2, 2, { chest: 40 });
obj('gilt_chest', 'Gilt Chest', 2, 2, { chest: 40, map: R.solace[2] });
obj('archive_chest', 'Archive Chest', 2, 2, { chest: 40, map: R.archive[4] });
obj('door', 'Door', 1, 3, { solid: true, door: true, map: R.pine[1] });
obj('door_open', 'Open Door', 1, 3, { door: true, drop: 'door', map: R.pine[1] });
obj('table', 'Table', 3, 2, { top: true, table: true });
obj('chair', 'Chair', 1, 2, { seat: true });
obj('bed', 'Bed', 4, 2, { bed: true });
obj('bookshelf', 'Bookshelf', 2, 3, { table: true });
obj('planter', 'Planter', 1, 1, { solid: true, planter: true });
obj('trophy_thorn', 'Thornback Trophy', 2, 2, { anchor: 'wall' });
obj('trophy_snuff', 'Snuffmother Trophy', 2, 2, { anchor: 'wall' });
obj('trophy_index', 'Index Trophy', 2, 2, { anchor: 'wall' });
obj('trophy_kiln', 'Kilnheart Trophy', 2, 2, { anchor: 'wall' });

// World fixtures
obj('waylamp_out', 'Cold Waylamp', 2, 4, { fixed: true, drop: null, waylamp: true, map: '#8a86a0' });
obj('waylamp', 'Waylamp', 2, 4, { fixed: true, drop: null, waylamp: true, light: [1.15, 0.95, 0.6], map: '#fff0b0' });
obj('great_lamp', 'The Great Lamp', 5, 7, { fixed: true, drop: null, greatlamp: true, light: [0.55, 0.42, 0.24], map: '#ffc24f' });
obj('lectern', 'Overdue Lectern', 3, 2, { fixed: true, drop: null, lectern: true, light: [0.3, 0.3, 0.6], map: '#8c8fc0' });
obj('cold_furnace', 'The Cold Furnace', 5, 4, { fixed: true, drop: null, furnace: true, light: [0.4, 0.14, 0.06], map: '#ee5f1c' });
obj('waxcomb', 'Waxcomb', 2, 2, { hp: 60, drop: 'waxcomb', light: [0.55, 0.4, 0.16], map: '#ffc24f' });
obj('jar', 'Clay Jar', 1, 1, { hp: 5, drop: null, jar: true, map: R.clay[3] });

// Growing things
def('trunk_pine', 'Lanternpine', { tool: 'axe', hp: 200, drop: 'pine_plank', tree: 'pine', object: true, map: R.pine[1] });
def('trunk_pale', 'Palewood', { tool: 'axe', hp: 200, drop: 'pale_plank', tree: 'pale', object: true, map: R.pale[2] });
def('trunk_char', 'Charwood', { tool: 'axe', hp: 220, drop: 'char_plank', tree: 'char', object: true, map: R.char[2] });
def('trunk_spire', 'Salt Spire', { hp: 160, drop: 'salt_crystal', tree: 'spire', object: true, map: R.salt[3], light: [0.16, 0.1, 0.13] });
const plant = (key, name, p) => def(key, name, { hp: 1, soft: true, anchor: 'floor', plant: true, drop: null, ...p });
plant('sapling', 'Sapling', { soft: false, drop: 'glowpod' });
plant('fernblade', 'Fern Blades', { fiber: true, map: R.fern[2] });
plant('emberblade', 'Ember Blades', { fiber: true, map: R.ember[2] });
plant('rimeblade', 'Rime Blades', { fiber: true, map: R.rime[2] });
plant('fenreed', 'Glowreed', { fiber: true, light: [0.12, 0.62, 0.56], map: R.fenglow[3] });
plant('flower', 'Wildflower', { fiber: true, map: '#e4647a' });
plant('vine', 'Hanging Vine', { fiber: true, anchor: 'ceil', map: R.fern[1] });
plant('stalactite', 'Stalactite', { anchor: 'ceil', soft: true });
plant('pebbles', 'Rubble', { soft: true });
const herb = (key, name, light) => plant(key, name, { herb: true, soft: false, drop: null, light });
herb('bellroot', 'Bellroot', null);
herb('saltbloom', 'Saltbloom', null);
herb('emberleaf', 'Emberleaf', [0.3, 0.14, 0.04]);
herb('rimecap', 'Rimecap', [0.08, 0.14, 0.2]);
herb('fenbulb', 'Fenbulb', [0.08, 0.34, 0.3]);

// Filament parts. Wires themselves live in world.wires, behind the blocks.
const part = (key, name, p = {}) => def(key, name, { hp: 12, anchor: 'any', object: true, part: true, map: R.brass[3], ...p });
part('arc_lamp', 'Arc Lamp', { lamp: true });
part('arc_post', 'Arc Post');
part('amber_cell', 'Amber Cell', { light: [0.3, 0.2, 0.06] });
part('gate', 'Logic Gate');
part('ear', 'Listening Ear');
part('eye', 'Watching Eye');
part('plate', 'Foot Plate', { anchor: 'floor' });
// Story fixtures
obj('dreg_jar', "Dreg's Jar", 3, 3, { fixed: true, drop: null, map: R.clay[3] });
obj('inscription', 'Inscription', 3, 2, { fixed: true, drop: null, anchor: 'wall', cipher: true, light: [0.1, 0.1, 0.2], map: R.archive[4] });
def('seal', 'Sealed Stone', { solid: true, hp: 9999, power: 999, drop: null, tex: { style: 'brick', ramp: R.gloam }, map: R.gloam[3] });

export const isSolid = (id) => TILES[id].solid;

// Walls sit behind the playfield. `natural` walls do not count toward a house.
export const WALLS = [];
export const W = {};
function wall(key, name, style, ramp, p = {}) {
  WALLS.push({ id: WALLS.length, key, name, style, ramp, natural: false, power: 0, ...p });
  W[key] = WALLS.length - 1;
}
wall('none', 'None', null, null);
wall('loam_wall', 'Loam', 'soil', R.loam, { natural: true });
wall('shale_wall', 'Shale', 'rock', R.shale, { natural: true });
wall('basalt_wall', 'Basalt', 'rock', R.basalt, { natural: true });
wall('salt_wall', 'Saltrock', 'strata', R.saltrock, { natural: true });
wall('rime_wall', 'Rime', 'soil', R.rime, { natural: true });
wall('ash_wall', 'Ash', 'soil', R.ash, { natural: true });
wall('fen_wall', 'Fen Mud', 'soil', R.fen, { natural: true });
wall('archive_wall', 'Archive', 'brick', R.archive, { natural: true, power: 80 });
wall('firebrick_wall', 'Firebrick', 'brick', R.firebrick, { natural: true });
wall('ruin_wall', 'Ruined Planks', 'plank', R.char, { natural: true });
wall('pine_wall', 'Lanternpine Wall', 'plank', R.pine);
wall('pale_wall', 'Palewood Wall', 'plank', R.pale);
wall('char_wall', 'Charwood Wall', 'plank', R.char);
wall('shale_brick_wall', 'Shale Brick Wall', 'brick', R.shale);
wall('salt_brick_wall', 'Salt Brick Wall', 'brick', R.salt);
wall('rime_brick_wall', 'Rime Brick Wall', 'brick', R.rime);
wall('clay_brick_wall', 'Clay Brick Wall', 'brick', R.clay);
wall('glass_wall', 'Glass Wall', 'glass', R.glass, { clear: true });
wall('solace_brick_wall', 'Solace Brick Wall', 'brick', R.solace);
