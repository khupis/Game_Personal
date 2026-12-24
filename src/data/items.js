// All items. `icon` is [template, ramp, ramp2?] and is turned into pixels by render/icons.js.
import { R } from './palette.js';
import { TILES, WALLS } from './tiles.js';

export const ITEMS = {};
function item(id, name, p) {
  ITEMS[id] = { id, name, stack: 999, value: 0, rarity: 0, type: 'material', desc: '', ...p };
  return ITEMS[id];
}

// ---------------------------------------------------------------- blocks, walls, furniture
const blockValue = { archive_brick: 4, firebrick: 4, glazestone: 3, solace_brick: 8, amber_block: 6 };
for (const t of TILES) {
  if (t.solid && t.tex && !t.turf && t.drop === t.key) {
    item(t.key, t.name, { type: 'block', place: t.key, icon: ['block', t.key], value: blockValue[t.key] ?? 1 });
  }
}
for (const w of WALLS) {
  if (w.id && !w.natural) item(w.key, w.name, { type: 'wall', placeWall: w.key, icon: ['wall', w.key], desc: 'Hangs behind you. Houses need walls.' });
}
const furn = (id, name, desc, value = 20, p = {}) =>
  item(id, name, { type: 'furniture', place: id, icon: ['object', id], desc, value, stack: 99, ...p });
item('platform', 'Plank Walkway', { type: 'block', place: 'platform', icon: ['object', 'platform'], desc: 'Stand on it, or hold down to drop through.' });
item('candle', 'Candle', { type: 'block', place: 'candle', icon: ['object', 'candle'], desc: 'Keeps dark things from appearing. Snuffers will try to put it out.', holdLight: [1, 0.74, 0.4] });
item('fen_lamp', 'Fen Lamp', { type: 'block', place: 'fen_lamp', icon: ['object', 'fen_lamp'], desc: 'Burns under water, and Snuffers cannot put it out.', holdLight: [0.36, 0.9, 0.82], value: 6 });
item('rime_lamp', 'Rime Lamp', { type: 'block', place: 'rime_lamp', icon: ['object', 'rime_lamp'], desc: 'Cold light. Snuffers cannot put it out.', holdLight: [0.55, 0.78, 1], value: 6 });
furn('hang_lantern', 'Hanging Lantern', 'Needs a ceiling. Snuffers cannot reach inside the glass.', 12);
furn('workbench', 'Workbench', 'Crafting station for wood, tools and furniture.');
furn('smelter', 'Smelter', 'Turns ore into bars and salt into glass.', 40);
furn('forge', 'Forge Block', 'Shape bars into tools, weapons and armour.', 60);
furn('alembic', 'Alembic', 'Brew potions from herbs.', 60);
furn('lamptable', "Lampwright's Table", 'The old makers built their finest lamps on one of these.', 400, { rarity: 3 });
furn('chest', 'Pine Chest', 'Holds 40 stacks.');
furn('gilt_chest', 'Gilt Chest', 'Holds 40 stacks and looks pleased about it.', 120, { rarity: 1 });
furn('archive_chest', 'Archive Chest', 'Holds 40 stacks. Smells of ink.', 120, { rarity: 2 });
furn('door', 'Door', 'Right-click to open. Most creatures cannot.');
furn('table', 'Table', 'A house needs somewhere to put things down.');
furn('chair', 'Chair', 'A house needs somewhere to sit.');
furn('bed', 'Bed', 'Right-click to wake here after you melt.', 80);
furn('bookshelf', 'Bookshelf', 'Counts as a table for housing.', 40);
furn('planter', 'Planter', 'Any herb will grow in it.', 20);
furn('trophy_thorn', 'Thornback Trophy', 'It was a fair fight, mostly.', 500, { rarity: 2 });
furn('trophy_snuff', 'Snuffmother Trophy', 'Hang it somewhere bright.', 800, { rarity: 3 });
furn('trophy_index', 'Index Trophy', 'Filed under W, for win.', 1200, { rarity: 4 });
furn('trophy_kiln', 'Kilnheart Trophy', 'Still warm.', 2000, { rarity: 5 });

// ---------------------------------------------------------------- filament and logic
item('filament', 'Filament', { type: 'wire', icon: ['wire', R.brass], value: 1, desc: 'Drag to lay it behind blocks. Right-click, or tap a laid piece again, to take it up. Carries light from a lit Waylamp.' });
const comp = (id, desc, value = 8) => item(id, TILES.find((t) => t.key === id).name, { type: 'furniture', place: id, icon: ['object', id], stack: 99, desc, value });
comp('arc_lamp', 'Lights when its filament carries current. Snaps dark things when it blinks on.');
comp('arc_post', 'Spits sparks at the nearest creature while powered. Heavy load.', 30);
comp('amber_cell', 'A small supply of its own, for places far from a Waylamp.', 40);
comp('gate', 'Inputs left and right, output below. Right-click to change its mind.', 15);
comp('ear', 'On while a creature is within 8 tiles.', 15);
comp('eye', 'On while it is dark.', 12);
comp('plate', 'On while something stands on it.', 10);
item('cork_ball', 'Cork Ball', { type: 'ball', stack: 1, icon: ['ball', R.pine], value: 12, desc: 'Drop it, then swing at it. Hits harder the faster it goes, and harder again if it never lands.' });

// ---------------------------------------------------------------- raw materials
const mat = (id, name, tpl, ramp, value, desc = '', p = {}) => item(id, name, { icon: [tpl, ramp], value, desc, ...p });
for (const [k, n, ramp, v, r] of [
  ['verdite', 'Verdite', R.verdite, 4, 0], ['greyiron', 'Greyiron', R.greyiron, 8, 0],
  ['violane', 'Violane', R.violane, 18, 1], ['cinder', 'Cinderite', R.cinder, 36, 3], ['solace', 'Solace', R.solace, 70, 4],
]) {
  item(k + '_ore', n + ' Ore', { type: 'block', place: k + '_ore', icon: ['block', k + '_ore'], value: v, rarity: r, desc: 'Smelt it into bars.' });
  mat(k + '_bar', n + ' Bar', 'bar', ramp, v * 4, '', { rarity: r });
}
mat('amber', 'Amber', 'gem', R.amber, 20, 'Old light, gone hard.');
mat('fiber', 'Fern Fibre', 'fiber', R.fern, 1, 'Cut from tall grass. Twists into cord.');
mat('glowpod', 'Glowpod', 'pod', R.amber, 2, 'Fruit of the Lanternpine. Throw it for light, plant it for a tree, or make candles.', {
  type: 'throw', weapon: { kind: 'throw', dmg: 1, use: 18, speed: 7, proj: 'glowpod', consume: true, cls: 'none' }, plant: 'sapling',
});
mat('tallow', 'Tallow', 'lump', R.tallow, 3, 'Snuffers are full of it. Best not to ask.');
mat('salt_crystal', 'Salt Crystal', 'crystal', R.salt, 4, 'Chipped off a salt spire.');
mat('thorn_barb', 'Thorn Barb', 'barb', R.thorn, 3, 'Sharp at both ends, somehow.');
mat('gloamsilk', 'Gloamsilk', 'cloth', R.gloam, 8, 'Woven dark, taken from Gloamwings.');
mat('salt_chitin', 'Saltback Shell', 'shell', R.salt, 7, 'Crab armour with crystals in it.');
mat('cinder_fang', 'Cinder Fang', 'fang', R.ember, 8, 'Still hot at the root.');
mat('rime_core', 'Rime Core', 'gem', R.rime, 9, 'Cold enough to stick to your glove.');
mat('fen_oil', 'Fen Oil', 'drop', R.fenglow, 6, 'Glows, burns and never quite comes off.');
mat('ink_vial', 'Living Ink', 'vial', R.ink, 14, 'Tries to spell something when you look away.', { rarity: 2 });
mat('page_scrap', 'Lost Page', 'page', R.paper, 10, 'Part of a manual for lamps the size of moons.', { rarity: 1 });
mat('slag_heart', 'Slag Heart', 'gem', R.magma, 24, 'Beats about once an hour.', { rarity: 3 });
mat('echo_ear', 'Echo Ear', 'ear', R.gloam, 7, 'Hold it up and you can hear the cave.');
mat('husk', 'Glimmer Husk', 'shell', R.fenglow, 6, 'Shed by things that live in the Glimmerfen.');
mat('glint', 'Glint', 'coin', R.brass, 1, 'What lamplings use for money.', { type: 'coin', stack: 9999 });
for (const [id, name, ramp, desc] of [
  ['shard_morning', 'Morning Sunshard', R.cinder, 'A quarter of the sun. Set it in the Great Lamp.'],
  ['shard_evening', 'Evening Sunshard', R.violane, 'A quarter of the sun. Set it in the Great Lamp.'],
  ['shard_noon', 'Noon Sunshard', R.fenglow, 'A quarter of the sun. Set it in the Great Lamp.'],
  ['shard_midnight', 'Midnight Sunshard', R.solace, 'The last quarter, and the heaviest. The Great Lamp is waiting.'],
]) item(id, name, { type: 'key', icon: ['shard', ramp], desc, stack: 1, rarity: 5, holdLight: [1, 0.85, 0.5] });

// ---------------------------------------------------------------- herbs and seeds
for (const [k, n, ramp, d] of [
  ['bellroot', 'Bellroot', R.fern, 'Grows in fern turf.'], ['saltbloom', 'Saltbloom', R.salt, 'Grows on loose salt.'],
  ['emberleaf', 'Emberleaf', R.ember, 'Grows in ember turf.'], ['rimecap', 'Rimecap', R.rime, 'Grows in rime.'],
  ['fenbulb', 'Fenbulb', R.fenglow, 'Grows in glowmoss.'],
]) {
  item(k, n, { icon: ['herb', ramp], value: 5, desc: 'A potion herb. ' + d });
  item(k + '_seed', n + ' Seed', { type: 'seed', place: k, icon: ['seed', ramp], value: 2, desc: d + ' Also takes to a planter.' });
}

// ---------------------------------------------------------------- tools
const tool = (id, name, tpl, ramp, t, dmg, use, value, p = {}) => item(id, name, {
  type: 'tool', stack: 1, icon: [tpl, ramp, p.handle ?? R.pine], tool: t, value, rarity: 0, ...p,
  weapon: { kind: 'swing', dmg, use, kb: 2.5, crit: 4, cls: 'melee', reach: 26, ...(p.weapon ?? {}) },
});
tool('pine_pick', 'Pine Pick', 'pick', R.pine, { pick: 30 }, 5, 17, 5, { desc: 'Bad at everything, but it is yours.' });
tool('verdite_pick', 'Verdite Pick', 'pick', R.verdite, { pick: 42 }, 7, 16, 60);
tool('greyiron_pick', 'Greyiron Pick', 'pick', R.greyiron, { pick: 58 }, 9, 15, 160, { desc: 'Hard enough for violane.' });
tool('violane_pick', 'Violane Pick', 'pick', R.violane, { pick: 84 }, 14, 13, 500, { rarity: 1, desc: 'Cuts archive brick and cinderite.' });
tool('cinder_pick', 'Cinderite Pick', 'pick', R.cinder, { pick: 108 }, 20, 12, 1200, { rarity: 3, desc: 'The only thing that will bite into solace.' });
tool('solace_pick', 'Solace Pick', 'pick', R.solace, { pick: 160 }, 30, 9, 3000, { rarity: 4, desc: 'Digs like the ground owes it money.', holdLight: [0.5, 0.4, 0.2] });
tool('pine_hatchet', 'Pine Hatchet', 'hatchet', R.pine, { axe: 45 }, 6, 20, 5, { desc: 'Fells trees and strips walls.' });
tool('greyiron_hatchet', 'Greyiron Hatchet', 'hatchet', R.greyiron, { axe: 80 }, 13, 18, 140, { desc: 'Fells trees and strips walls.' });
tool('cinder_hatchet', 'Cinderite Hatchet', 'hatchet', R.cinder, { axe: 160 }, 32, 15, 1100, { rarity: 3, desc: 'Fells trees and strips walls.' });

// ---------------------------------------------------------------- melee
// kind swing: a three-step combo aimed at the cursor. kind thrust: a spear. proj: fired on use.
const blade = (id, name, tpl, ramp, w, value, rarity, desc = '', p = {}) => item(id, name, {
  type: 'weapon', stack: 1, icon: [tpl, ramp, p.handle ?? R.pine], value, rarity, desc, ...p,
  weapon: { kind: 'swing', kb: 4, crit: 4, cls: 'melee', reach: 32, ...w },
});
blade('pine_cudgel', 'Pine Cudgel', 'club', R.pine, { dmg: 9, use: 22 }, 5, 0, 'Third swing in a row hits hardest.');
blade('verdite_blade', 'Verdite Shortblade', 'blade', R.verdite, { dmg: 13, use: 18 }, 60, 0);
blade('greyiron_cleaver', 'Greyiron Cleaver', 'cleaver', R.greyiron, { dmg: 21, use: 23, reach: 36, kb: 5.5 }, 160, 0);
blade('salt_sabre', 'Saltglass Sabre', 'sabre', R.salt, { dmg: 19, use: 14, reach: 36, crit: 14 }, 260, 1, 'Thin, quick and sharp enough to find the gaps.');
blade('bramble_lash', 'Bramble Lash', 'lash', R.thorn, { kind: 'thrust', dmg: 26, use: 24, reach: 92, kb: 3, dot: 'thorned' }, 600, 2, 'Reaches a long way and leaves barbs behind.');
blade('violane_glaive', 'Violane Glaive', 'glaive', R.violane, { kind: 'thrust', dmg: 38, use: 25, reach: 74, kb: 6 }, 700, 2, 'Keeps trouble at arm\'s length, twice.');
blade('cinder_maul', 'Cinder Maul', 'maul', R.cinder, { dmg: 72, use: 32, reach: 44, kb: 9, dot: 'burning' }, 1800, 3, 'Sets fire to whatever it does not flatten.');
blade('pagecutter', 'Pagecutter', 'sabre', R.paper, { dmg: 46, use: 17, reach: 38, proj: 'page_wave', projSpeed: 8 }, 2200, 3, 'Every swing sends a sheet of razor paper.');
blade('noonblade', 'Noonblade', 'blade', R.solace, { dmg: 92, use: 16, reach: 46, kb: 6, proj: 'sun_arc', projSpeed: 10 }, 5000, 5, 'Throws crescents of midday.', { holdLight: [0.7, 0.55, 0.25] });

// ---------------------------------------------------------------- ranged
const bow = (id, name, tpl, ramp, w, value, rarity, desc = '') => item(id, name, {
  type: 'weapon', stack: 1, icon: [tpl, ramp, R.pine], value, rarity, desc,
  weapon: { kind: 'shoot', ammo: 'arrow', kb: 2, crit: 4, cls: 'ranged', speed: 9, ...w },
});
bow('pine_bow', 'Pine Bow', 'bow', R.pine, { dmg: 7, use: 26, speed: 8 }, 10, 0);
bow('greyiron_bow', 'Greyiron Bow', 'bow', R.greyiron, { dmg: 13, use: 23, speed: 9.5 }, 160, 0);
bow('salt_sling', 'Saltshot Sling', 'sling', R.salt, { dmg: 16, use: 28, speed: 9, ammo: 'shot', spread: 0.2, count: 3 }, 280, 1, 'Flings three salt crystals at a time.');
bow('quillspitter', 'Quillspitter', 'bow', R.thorn, { dmg: 19, use: 15, speed: 11 }, 650, 2, 'Fires as fast as you can hold still.');
bow('violane_arbalest', 'Violane Arbalest', 'arbalest', R.violane, { dmg: 44, use: 34, speed: 14, kb: 5, pierce: 2 }, 720, 2, 'Bolts go through three things before stopping.');
bow('kilnbore', 'Kilnbore', 'cannon', R.cinder, { dmg: 40, use: 19, speed: 13, ammo: 'coal', proj: 'coal_shot' }, 1900, 3, 'Fires lumps of burning charcoal.');
bow('solace_longbow', 'Solace Longbow', 'bow', R.solace, { dmg: 58, use: 19, speed: 15, count: 2, spread: 0.07 }, 5000, 5, 'Looses two arrows for every one you nock.');
const ammo = (id, name, ramp, kind, a, value, desc = '', tpl = 'arrow') => item(id, name, { type: 'ammo', icon: [tpl, ramp], ammo: { kind, ...a }, value, desc });
ammo('pine_arrow', 'Pine Arrow', R.pine, 'arrow', { dmg: 4, proj: 'arrow' }, 1);
ammo('barbed_arrow', 'Barbed Arrow', R.thorn, 'arrow', { dmg: 7, proj: 'barbed_arrow' }, 2, 'Leaves barbs in the target.');
ammo('ember_arrow', 'Ember Arrow', R.ember, 'arrow', { dmg: 9, proj: 'ember_arrow' }, 3, 'Sets things alight and lights the way.');
ammo('rime_arrow', 'Rime Arrow', R.rime, 'arrow', { dmg: 9, proj: 'rime_arrow' }, 3, 'Slows what it hits.');
ammo('sun_arrow', 'Sun Arrow', R.solace, 'arrow', { dmg: 17, proj: 'sun_arrow' }, 8, 'Bends a little toward its target.');
ammo('charcoal', 'Charcoal', R.char, 'coal', { dmg: 6, proj: 'coal_shot' }, 1, 'Fuel for the Kilnbore, and for candles.', 'lump');
ITEMS.salt_crystal.ammo = { kind: 'shot', dmg: 4, proj: 'salt_shot' };

// ---------------------------------------------------------------- wick arts (spend flame)
const wick = (id, name, tpl, ramp, w, value, rarity, desc) => item(id, name, {
  type: 'weapon', stack: 1, icon: [tpl, ramp, R.brass], value, rarity, desc,
  weapon: { kind: 'cast', kb: 2, crit: 4, cls: 'wick', speed: 8, ...w },
});
wick('spark_taper', 'Spark Taper', 'taper', R.amber, { dmg: 11, use: 22, flame: 5, proj: 'spark', speed: 8 }, 40, 0, 'Flicks a spark that bounces.');
wick('rime_lens', 'Rime Lens', 'lens', R.rime, { dmg: 16, use: 26, flame: 9, proj: 'rime_shard', speed: 10, count: 3, spread: 0.18 }, 300, 1, 'Three slivers of ice that slow what they hit.');
wick('moth_jar', 'Moth Jar', 'jar', R.violane, { dmg: 22, use: 21, flame: 9, proj: 'moth', speed: 5 }, 700, 2, 'Lets out moths that find their own way.');
wick('storm_bell', 'Storm Bell', 'bell', R.greyiron, { dmg: 34, use: 30, flame: 14, proj: 'bolt', speed: 0 }, 900, 2, 'Lightning jumps between up to five targets.');
wick('ink_quill', 'Ink Quill', 'quill', R.ink, { dmg: 40, use: 15, flame: 8, proj: 'ink_blot', speed: 11 }, 2200, 3, 'Blots splash where they land.');
wick('sunlance', 'Sunlance', 'lance', R.solace, { dmg: 34, use: 5, flame: 3, proj: 'beam', speed: 0, channel: true }, 5000, 5, 'Hold to pour out a beam of daylight.');

// ---------------------------------------------------------------- companions
const pet = (id, name, tpl, ramp, w, value, rarity, desc) => item(id, name, {
  type: 'weapon', stack: 1, icon: [tpl, ramp, R.brass], value, rarity, desc,
  weapon: { kind: 'summon', kb: 2, crit: 0, cls: 'summon', use: 30, flame: 15, ...w },
});
pet('thistle_whistle', 'Thistle Whistle', 'whistle', R.thorn, { dmg: 13, minion: 'hoglet' }, 500, 2, 'Calls a small hog that rolls at your enemies.');
pet('moth_lantern', 'Moth Lantern', 'jar', R.amber, { dmg: 19, minion: 'lampmoth' }, 800, 2, 'Calls a moth that spits sparks and lights the way.');
pet('inkling_bottle', 'Inkling Bottle', 'vial', R.ink, { dmg: 34, minion: 'inkling' }, 2400, 3, 'Uncork it and something with a good memory climbs out.');

// ---------------------------------------------------------------- throwables
item('thorn_dart', 'Thorn Dart', { type: 'weapon', icon: ['dart', R.thorn], value: 1, desc: 'Cheap, quick and gone.', weapon: { kind: 'throw', dmg: 11, use: 15, speed: 10, proj: 'dart', consume: true, cls: 'ranged', kb: 2, crit: 4 } });
item('blast_jar', 'Blast Jar', { type: 'weapon', icon: ['bomb', R.clay], value: 12, desc: 'Opens caves. Stand well back.', weapon: { kind: 'throw', dmg: 70, use: 26, speed: 6, proj: 'blast_jar', consume: true, cls: 'none', kb: 8 } });

// ---------------------------------------------------------------- armour
const armorSets = {
  reed: ['Reedweave', R.fern, [1, 2, 1], 0, 20], verdite: ['Verdite', R.verdite, [2, 3, 2], 0, 60],
  greyiron: ['Greyiron', R.greyiron, [3, 5, 3], 0, 150], thorn: ['Thornhide', R.thorn, [4, 5, 4], 2, 400],
  violane: ['Violane', R.violane, [6, 8, 6], 2, 700], inkcloth: ['Inkcloth', R.ink, [5, 7, 5], 3, 1200],
  cinder: ['Cinderplate', R.cinder, [10, 13, 9], 3, 1600], solace: ['Solace', R.solace, [12, 16, 11], 4, 4000],
};
export const SETS = {
  reed: { name: 'Reedweave', text: '+30 flame, flame returns 30% faster', stats: { flameMax: 30, flameRegen: 0.3 } },
  verdite: { name: 'Verdite', text: '+3 defence', stats: { def: 3 } },
  greyiron: { name: 'Greyiron', text: '+10% melee and ranged damage', stats: { melee: 0.1, ranged: 0.1 } },
  thorn: { name: 'Thornhide', text: '+1 companion, attackers take 20 damage', stats: { minions: 1, thorns: 20 } },
  violane: { name: 'Violane', text: '+12% critical chance, +12% attack speed', stats: { crit: 12, haste: 0.12 } },
  inkcloth: { name: 'Inkcloth', text: '+60 flame, wick arts cost 20% less, +1 companion', stats: { flameMax: 60, flameCost: -0.2, minions: 1 } },
  cinder: { name: 'Cinderplate', text: 'Fire cannot burn you, +15% melee damage, hits set fires', stats: { melee: 0.15, fireproof: 1, igniteHits: 1 } },
  solace: { name: 'Solace', text: '+12% damage, wax mends quickly while you stand in light', stats: { all: 0.12, sunmend: 1 } },
};
const pieceStats = {
  reed: [{ wick: 0.05 }, { flameMax: 10 }, { move: 0.05 }], verdite: [{}, {}, {}], greyiron: [{ crit: 2 }, {}, { move: 0.04 }],
  thorn: [{ summon: 0.1 }, { summon: 0.1 }, { move: 0.06 }], violane: [{ ranged: 0.08 }, { melee: 0.08 }, { move: 0.08 }],
  inkcloth: [{ wick: 0.12 }, { summon: 0.12 }, { wick: 0.06, summon: 0.06 }], cinder: [{ melee: 0.08 }, { waxMax: 20 }, { move: 0.06 }],
  solace: [{ all: 0.06 }, { waxMax: 30 }, { move: 0.12 }],
};
for (const [k, [n, ramp, def, rarity, value]] of Object.entries(armorSets)) {
  [['shade', 'Shade', 'head'], ['coat', 'Coat', 'body'], ['boots', 'Boots', 'feet']].forEach(([suffix, label, slot], i) => {
    item(`${k}_${suffix}`, `${n} ${label}`, {
      type: 'armor', stack: 1, icon: [suffix, ramp], rarity, value: Math.round(value * [0.8, 1.2, 0.7][i]),
      armor: { slot, def: def[i], set: k, stats: pieceStats[k][i] },
    });
  });
}

// ---------------------------------------------------------------- charms
const charm = (id, name, tpl, ramp, stats, desc, rarity = 1, value = 300) =>
  item(id, name, { type: 'charm', stack: 1, icon: [tpl, ramp, R.brass], charm: stats, desc, rarity, value });
charm('puff_bellows', 'Puff Bellows', 'bellows', R.cloth, { jumps: 1 }, 'Jump once more in mid-air.');
charm('sprint_laces', 'Sprint Laces', 'boots', R.leaf, { move: 0.25 }, 'Run 25% faster.');
charm('lodestone', 'Lodestone', 'magnet', R.blood, { magnet: 1 }, 'Dropped items come from much further away.');
charm('moth_cloak', 'Moth Cloak', 'cloak', R.violane, { glide: 1, nofall: 1 }, 'Hold jump to glide. Falls do not hurt.', 2, 500);
charm('deep_lung', 'Deep Lung', 'drop', R.water, { breath: 3 }, 'Hold your breath four times as long and swim faster.');
charm('ember_locket', 'Ember Locket', 'locket', R.ember, { flameRegen: 0.5, flameMax: 20 }, '+20 flame, and it returns 50% faster.');
charm('wax_seal', 'Wax Seal', 'seal', R.blood, { regen: 1 }, 'Wax mends steadily, even in a fight.');
charm('thorn_band', 'Thorn Band', 'ring', R.thorn, { thorns: 25, def: 2 }, 'Attackers take 25 damage. +2 defence.', 2, 500);
charm('cinder_soles', 'Cinder Soles', 'boots', R.cinder, { fireproof: 1, def: 2 }, 'Magma and fire cannot hurt you. +2 defence.', 3, 900);
charm('keen_monocle', 'Keen Monocle', 'lens', R.brass, { crit: 10 }, '+10% critical chance.', 2, 600);
charm('dash_buckle', 'Dash Buckle', 'seal', R.greyiron, { dash: 1 }, 'Double-tap a direction to dash.', 2, 600);
charm('dusk_crown', 'Dusk Crown', 'crown', R.gloam, { duskpower: 0.18 }, '+18% damage while you stand in the dark.', 3, 1200);
charm('paper_wings', 'Paper Wings', 'wings', R.paper, { wings: 80, nofall: 1 }, 'Hold jump to fly for a short while.', 3, 2400);
charm('brood_bell', 'Brood Bell', 'bell', R.brass, { minions: 1, summon: 0.1 }, '+1 companion, +10% companion damage.', 2, 900);
charm('lens_of_flare', 'Flare Lens', 'lens', R.amber, { flare: 1 }, 'Your Flare burns twice as wide and hits much harder.', 2, 700);
charm('sun_pin', 'Sun Pin', 'sunpin', R.solace, { all: 0.1, regen: 1, def: 4 }, '+10% damage, +4 defence and steady mending.', 5, 6000);

item('hookline', 'Hookline', { type: 'hook', stack: 1, icon: ['hook', R.greyiron], hook: { range: 230, speed: 13 }, value: 200, desc: 'Press F to throw it at a wall and reel yourself in.' });
item('violane_hookline', 'Violane Hookline', { type: 'hook', stack: 1, icon: ['hook', R.violane], hook: { range: 370, speed: 18 }, value: 900, rarity: 2, desc: 'Press F. Longer line, faster reel.' });

// ---------------------------------------------------------------- potions, food, one-offs
const drink = (id, name, ramp, use, value, desc, rarity = 0, tpl = 'potion') =>
  item(id, name, { type: 'consumable', stack: 30, icon: [tpl, ramp], consume: use, value, desc, rarity });
drink('mending_draught', 'Mending Draught', R.blood, { heal: 50 }, 12, 'Restores 50 wax.');
drink('strong_mending', 'Strong Mending', R.clay, { heal: 110 }, 40, 'Restores 110 wax.', 1);
drink('royal_mending', 'Royal Mending', R.solace, { heal: 180 }, 110, 'Restores 180 wax.', 3);
drink('flame_tonic', 'Flame Tonic', R.amber, { flame: 80 }, 10, 'Restores 80 flame.');
drink('swift_potion', 'Swiftness Brew', R.leaf, { buff: 'swift', time: 240 }, 20, 'Run 25% faster for 4 minutes.');
drink('ironwax_potion', 'Ironwax Brew', R.greyiron, { buff: 'ironwax', time: 300 }, 20, '+8 defence for 5 minutes.');
drink('owleye_potion', 'Owl-eye Brew', R.violane, { buff: 'owleye', time: 300 }, 20, 'See in the dark for 5 minutes.');
drink('gill_potion', 'Gillwater', R.water, { buff: 'gills', time: 240 }, 20, 'Breathe under water for 4 minutes.');
drink('miner_potion', 'Digger\'s Brew', R.shale, { buff: 'digger', time: 480 }, 20, 'Dig 30% faster for 8 minutes.');
drink('feather_potion', 'Featherfall', R.cloud, { buff: 'feather', time: 300 }, 20, 'Fall slowly for 5 minutes.');
drink('fury_potion', 'Fury Brew', R.ember, { buff: 'fury', time: 240 }, 30, '+12% damage for 4 minutes.', 1);
drink('sorespeck_potion', 'Prospector\'s Brew', R.brass, { buff: 'prospect', time: 300 }, 30, 'Nearby ore and treasure glow for 5 minutes.', 1);
drink('roast_pod', 'Roast Glowpod', R.amber, { buff: 'fed', time: 240 }, 6, 'Well fed for 4 minutes: small boosts to everything.', 0, 'food');
drink('reed_noodles', 'Reed Noodles', R.tallow, { buff: 'fed', time: 600 }, 18, 'Well fed for 10 minutes.', 0, 'bowl');
drink('ember_stew', 'Ember Stew', R.ember, { buff: 'fed', time: 900 }, 40, 'Well fed for 15 minutes.', 1, 'bowl');
drink('waxcomb', 'Waxcomb', R.amber, { waxMax: 20 }, 80, 'Eat it to raise your maximum wax by 20, up to 300.', 2, 'comb');
ITEMS.waxcomb.stack = 99;
drink('homeward_wick', 'Homeward Wick', R.wax, { home: true }, 30, 'Burn it to return to your bed, or the Great Lamp.', 0, 'taper');

const summon = (id, name, tpl, ramp, boss, desc, rarity) =>
  item(id, name, { type: 'consumable', stack: 20, icon: [tpl, ramp], consume: { boss }, value: 0, desc, rarity });
summon('burr_effigy', 'Burr Effigy', 'effigy', R.thorn, 'thornback', 'Old Thornback takes it personally. Use it on the surface.', 1);
summon('black_candle', 'Black Candle', 'taper', R.gloam, 'snuffmother', 'Light it at night on the surface, and have light to spare.', 2);
item('overdue_notice', 'Overdue Notice', { stack: 20, icon: ['page', R.blood], desc: 'Set it on the lectern at the bottom of the Archive.', rarity: 3 });
item('kindling_key', 'Kindling Key', { stack: 20, icon: ['key', R.cinder], desc: 'Starts the Cold Furnace, deep in the Kiln.', rarity: 4 });

for (const id in ITEMS) if (!ITEMS[id].icon) throw new Error('item without icon: ' + id);

// ---------------------------------------------------------------- tuning (weapon modifiers)
export const MODS = {
  keen: { name: 'Keen', crit: 8 }, heavy: { name: 'Heavy', dmg: 0.1, kb: 0.3, speed: -0.08 },
  quick: { name: 'Quick', speed: 0.12 }, bright: { name: 'Bright', dmg: 0.12, crit: 3 },
  long: { name: 'Long', reach: 0.18, dmg: 0.04 }, thrifty: { name: 'Thrifty', flame: -0.2, dmg: 0.04 },
  dull: { name: 'Dull', dmg: -0.1 }, clumsy: { name: 'Clumsy', speed: -0.12 },
  fierce: { name: 'Fierce', dmg: 0.08, speed: 0.08 }, radiant: { name: 'Radiant', dmg: 0.16, crit: 6, speed: 0.08, kb: 0.15 },
};
export const RARITY = ['#e8e2ee', '#8fd6c0', '#8fb8f0', '#d79af0', '#ffb05a', '#ffe27a'];
export const itemName = (s) => (s.mod ? MODS[s.mod].name + ' ' : '') + ITEMS[s.id].name;
export const maxStack = (id) => ITEMS[id].stack;
