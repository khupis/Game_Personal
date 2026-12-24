// Creature stats. `ai` names a routine in entities/ai.js. `where` drives the spawner:
//   zone: surface | cave | archive | kiln | fen | sky, biome (surface only), time: day | night | any.
// Drops: [item, chance, min, max].

export const CREATURES = {
  // Fernreach
  thistlehog: { name: 'Thistlehog', hp: 26, dmg: 9, def: 2, w: 20, h: 16, ai: 'roller', kb: 0.6, coins: [1, 4],
    drops: [['thorn_barb', 0.75, 1, 2]], where: { zone: 'surface', biome: 'fern', time: 'day', weight: 6 }, lore: 'Naps in the open and rolls at whatever wakes it.' },
  puffling: { name: 'Puffling', hp: 16, dmg: 6, def: 0, w: 16, h: 15, ai: 'drifter', fly: true, kb: 1.4, coins: [1, 3],
    drops: [['fiber', 0.9, 1, 3], ['bellroot_seed', 0.25, 1, 1]], where: { zone: 'surface', biome: 'fern', time: 'day', weight: 4 }, lore: 'A seed head with opinions. Drifts, then drops on you.' },
  // night, everywhere on the surface
  snuffer: { name: 'Snuffer', hp: 38, dmg: 13, def: 3, w: 16, h: 28, ai: 'snuffer', kb: 0.8, dark: true, coins: [2, 6],
    drops: [['tallow', 0.85, 1, 2]], where: { zone: 'surface', time: 'night', weight: 8 }, lore: 'Walks toward candles. Puts them out. Then looks for you.' },
  gloamwing: { name: 'Gloamwing', hp: 28, dmg: 12, def: 1, w: 24, h: 14, ai: 'swooper', fly: true, kb: 1.2, dark: true, coins: [2, 6],
    drops: [['gloamsilk', 0.5, 1, 1]], where: { zone: 'surface', time: 'night', weight: 5 }, lore: 'Folds itself out of the dark like a letter.' },
  // Saltpan
  saltback: { name: 'Saltback', hp: 55, dmg: 15, def: 10, w: 28, h: 18, ai: 'crab', kb: 0.25, coins: [3, 8], shell: true,
    drops: [['salt_chitin', 0.7, 1, 2], ['salt_crystal', 0.4, 1, 3]], where: { zone: 'surface', biome: 'salt', time: 'any', weight: 6 }, lore: 'Armoured from above. Hit it from the side, or while it is on its back.' },
  skimmer: { name: 'Dust Skimmer', hp: 34, dmg: 14, def: 2, w: 28, h: 12, ai: 'skimmer', fly: true, kb: 1, coins: [3, 7],
    drops: [['salt_crystal', 0.6, 1, 2], ['saltbloom_seed', 0.2, 1, 1]], where: { zone: 'surface', biome: 'salt', time: 'day', weight: 4 }, lore: 'Flies one straight line at a time, very quickly.' },
  // Rimewood
  rimeling: { name: 'Rimeling', hp: 40, dmg: 13, def: 3, w: 16, h: 20, ai: 'lobber', proj: 'snow_lob', kb: 0.8, coins: [3, 7],
    drops: [['rime_core', 0.5, 1, 1], ['rime', 0.6, 2, 5]], where: { zone: 'surface', biome: 'rime', time: 'any', weight: 6 }, lore: 'Throws parts of itself. Grows them back by breakfast.' },
  tuskram: { name: 'Tuskram', hp: 80, dmg: 20, def: 6, w: 32, h: 24, ai: 'charger', kb: 0.2, coins: [5, 12],
    drops: [['rime_core', 0.6, 1, 2], ['rimecap_seed', 0.35, 1, 2]], where: { zone: 'surface', biome: 'rime', time: 'any', weight: 3 }, lore: 'Paws the ground twice before it charges. Count.' },
  // Ember Orchard
  cinderhound: { name: 'Cinder Hound', hp: 62, dmg: 20, def: 5, w: 28, h: 18, ai: 'leaper', kb: 0.6, coins: [4, 10], burns: true,
    drops: [['cinder_fang', 0.55, 1, 1], ['charcoal', 0.5, 1, 4]], where: { zone: 'surface', biome: 'ember', time: 'any', weight: 6 }, lore: 'Runs in a crouch and jumps at the throat of your lantern.' },
  ashling: { name: 'Ashling', hp: 44, dmg: 16, def: 2, w: 16, h: 18, ai: 'hoverShooter', proj: 'ember_spit', fly: true, kb: 1, coins: [4, 9],
    drops: [['emberleaf_seed', 0.3, 1, 1], ['ash', 0.6, 2, 6]], where: { zone: 'surface', biome: 'ember', time: 'any', weight: 4 }, lore: 'A smudge of smoke with a coal for a heart.' },
  // caves
  gnawer: { name: 'Gnawer', hp: 34, dmg: 12, def: 3, w: 20, h: 14, ai: 'burrower', kb: 0.8, coins: [2, 6], ghost: true,
    drops: [['clay', 0.6, 2, 5], ['amber', 0.12, 1, 1]], where: { zone: 'cave', weight: 6 }, lore: 'Swims through loam and shale as if they were not there.' },
  dripjaw: { name: 'Dripjaw', hp: 42, dmg: 17, def: 4, w: 18, h: 20, ai: 'dropper', kb: 0.5, coins: [3, 8],
    drops: [['echo_ear', 0.15, 1, 1], ['tallow', 0.4, 1, 1]], where: { zone: 'cave', weight: 4 }, lore: 'Hangs from the ceiling and passes for a stalactite.' },
  echobat: { name: 'Echobat', hp: 24, dmg: 11, def: 0, w: 20, h: 12, ai: 'flutter', fly: true, kb: 1.4, dark: true, coins: [2, 5],
    drops: [['echo_ear', 0.45, 1, 1]], where: { zone: 'cave', weight: 6 }, lore: 'Mostly ears. Hates a bright light.' },
  shalehulk: { name: 'Shalehulk', hp: 130, dmg: 26, def: 12, w: 28, h: 32, ai: 'stomper', kb: 0.1, coins: [8, 18],
    drops: [['shale', 1, 6, 14], ['greyiron_ore', 0.5, 2, 5], ['amber', 0.35, 1, 2]], where: { zone: 'cave', weight: 2, deep: 0.45 }, lore: 'A rockfall that stood up. Its stomp travels along the floor.' },
  // Glimmerfen
  fenlurk: { name: 'Fenlurk', hp: 52, dmg: 18, def: 3, w: 30, h: 12, ai: 'swimmer', swim: true, kb: 0.6, coins: [4, 9],
    drops: [['fen_oil', 0.6, 1, 2], ['husk', 0.4, 1, 1]], where: { zone: 'fen', water: true, weight: 6 }, lore: 'Only a problem if you get wet.' },
  glimmerfly: { name: 'Glimmerfly', hp: 36, dmg: 14, def: 2, w: 16, h: 14, ai: 'hoverShooter', proj: 'fen_spit', fly: true, kb: 1.1, coins: [3, 8],
    drops: [['husk', 0.6, 1, 2], ['fenbulb_seed', 0.25, 1, 1]], where: { zone: 'fen', weight: 5 }, lore: 'Spits a glowing acid that is prettier than it sounds.' },
  reedstalker: { name: 'Reedstalker', hp: 74, dmg: 21, def: 5, w: 20, h: 34, ai: 'stalker', kb: 0.4, coins: [5, 12],
    drops: [['fen_oil', 0.5, 1, 1], ['fenbulb', 0.4, 1, 2], ['fiber', 0.7, 3, 6]], where: { zone: 'fen', weight: 4 }, lore: 'Freezes whenever you look at it.' },
  // Hollow Archive
  archivist: { name: 'Lost Archivist', hp: 88, dmg: 24, def: 6, w: 18, h: 28, ai: 'caster', proj: 'page_dart', fly: true, kb: 0.5, coins: [8, 18],
    drops: [['page_scrap', 0.65, 1, 2], ['ink_vial', 0.3, 1, 1]], where: { zone: 'archive', weight: 5 }, lore: 'Still reshelving. Considers you misfiled.' },
  inkguard: { name: 'Ink Guard', hp: 140, dmg: 30, def: 14, w: 20, h: 32, ai: 'guard', kb: 0.2, coins: [10, 22],
    drops: [['ink_vial', 0.6, 1, 2]], where: { zone: 'archive', weight: 5 }, lore: 'Raises its shield toward you. Go over it, or wait for the lunge.' },
  blotling: { name: 'Blotling', hp: 46, dmg: 20, def: 2, w: 16, h: 12, ai: 'hopper', kb: 1.2, coins: [3, 8],
    drops: [['ink_vial', 0.25, 1, 1]], where: { zone: 'archive', weight: 4 }, lore: 'A spill that learned to jump.' },
  // The Kiln
  slagger: { name: 'Slagger', hp: 260, dmg: 40, def: 20, w: 30, h: 34, ai: 'stomper', kb: 0.05, burns: true, fireproof: true, coins: [16, 34],
    drops: [['slag_heart', 0.4, 1, 1], ['basalt', 1, 5, 12], ['cinder_ore', 0.5, 2, 6]], where: { zone: 'kiln', weight: 4 }, lore: 'Cools at the edges, never in the middle.' },
  stoker: { name: 'Stoker', hp: 130, dmg: 32, def: 10, w: 18, h: 26, ai: 'lobber', proj: 'coal_lob', kb: 0.5, burns: true, fireproof: true, coins: [12, 26],
    drops: [['charcoal', 0.8, 4, 10], ['slag_heart', 0.15, 1, 1]], where: { zone: 'kiln', weight: 5 }, lore: 'Feeds a furnace nobody has asked for in centuries.' },
  flarewing: { name: 'Flarewing', hp: 100, dmg: 34, def: 6, w: 26, h: 16, ai: 'swooper', fly: true, kb: 0.8, burns: true, fireproof: true, coins: [12, 26],
    drops: [['cinder_fang', 0.6, 1, 2], ['slag_heart', 0.12, 1, 1]], where: { zone: 'kiln', weight: 5 }, lore: 'A Gloamwing that flew too low and liked it.' },
  // sky
  nimbling: { name: 'Nimbling', hp: 60, dmg: 18, def: 4, w: 24, h: 16, ai: 'hoverShooter', proj: 'rain_dart', fly: true, kb: 0.8, coins: [8, 16],
    drops: [['cloudfluff', 0.9, 3, 8]], where: { zone: 'sky', weight: 6 }, lore: 'A small cloud in a bad mood.' },
  // called up by others
  snuffling: { name: 'Snuffling', hp: 18, dmg: 14, def: 0, w: 14, h: 14, ai: 'swooper', fly: true, kb: 1.4, dark: true, coins: [0, 1], drops: [], lore: 'One of hers.' },

  // bosses
  thornback: { name: 'Old Thornback', boss: true, hp: 1500, dmg: 24, def: 6, w: 56, h: 44, ai: 'thornback', kb: 0, coins: [180, 260], shard: 'shard_morning',
    drops: [['thorn_barb', 1, 24, 36], ['amber', 1, 5, 8], ['trophy_thorn', 1, 1, 1]], oneOf: ['bramble_lash', 'quillspitter', 'thistle_whistle'], bonus: ['thorn_band', 'sprint_laces'],
    lore: 'The first Thistlehog. Has been asleep on a piece of the sun, and dislikes being called.' },
  snuffmother: { name: 'The Snuffmother', boss: true, hp: 3000, dmg: 32, def: 10, w: 60, h: 68, ai: 'snuffmother', fly: true, ghost: true, kb: 0, dark: true, coins: [320, 420], shard: 'shard_evening',
    drops: [['gloamsilk', 1, 14, 22], ['tallow', 1, 12, 20], ['trophy_snuff', 1, 1, 1]], oneOf: ['moth_lantern', 'moth_cloak', 'lens_of_flare'], bonus: ['dusk_crown', 'brood_bell'],
    lore: 'Drinks light. In the dark almost nothing hurts her. Bring candles.' },
  index: { name: 'The Index', boss: true, hp: 6200, dmg: 40, def: 16, w: 72, h: 52, ai: 'index', fly: true, ghost: true, kb: 0, coins: [600, 800], shard: 'shard_noon',
    drops: [['ink_vial', 1, 16, 24], ['page_scrap', 1, 8, 14], ['trophy_index', 1, 1, 1], ['lamptable', 1, 1, 1]], oneOf: ['pagecutter', 'ink_quill', 'inkling_bottle'], bonus: ['paper_wings', 'dash_buckle'],
    lore: 'It catalogued everything under the ground, and now it is editing.' },
  kilnheart: { name: 'Kilnheart', boss: true, hp: 14000, dmg: 54, def: 26, w: 84, h: 84, ai: 'kilnheart', fly: true, ghost: true, kb: 0, fireproof: true, coins: [1500, 2000], shard: 'shard_midnight',
    drops: [['slag_heart', 1, 10, 16], ['solace_bar', 1, 12, 18], ['trophy_kiln', 1, 1, 1]], oneOf: ['noonblade', 'solace_longbow', 'sunlance'], bonus: ['sun_pin', 'cinder_soles'],
    lore: 'The largest piece of the sun, and the furnace somebody built around it.' },
  kilnfist: { name: 'Piston Fist', hp: 2600, dmg: 60, def: 30, w: 40, h: 40, ai: 'kilnfist', fly: true, ghost: true, kb: 0, fireproof: true, part: true, coins: [0, 0], drops: [], lore: 'One of two.' },
  indexcard: { name: 'Index Card', hp: 240, dmg: 28, def: 8, w: 18, h: 24, ai: 'indexcard', fly: true, ghost: true, kb: 0, part: true, coins: [0, 0], drops: [], lore: 'Circles the Index and takes the hits.' },
};
for (const k in CREATURES) CREATURES[k].key = k;

export const BUFFS = {
  swift: { name: 'Swift', good: true, stats: { move: 0.25 }, color: '#86bd55' },
  ironwax: { name: 'Ironwax', good: true, stats: { def: 8 }, color: '#9db0c2' },
  owleye: { name: 'Owl-eye', good: true, stats: { owleye: 1 }, color: '#b97ee0' },
  gills: { name: 'Gillwater', good: true, stats: { gills: 1 }, color: '#5fb8cf' },
  digger: { name: 'Digging', good: true, stats: { dig: 0.3 }, color: '#95a3b8' },
  feather: { name: 'Featherfall', good: true, stats: { feather: 1, nofall: 1 }, color: '#eee4ec' },
  fury: { name: 'Fury', good: true, stats: { all: 0.12 }, color: '#f59a42' },
  prospect: { name: 'Prospecting', good: true, stats: { prospect: 1 }, color: '#dcb45a' },
  fed: { name: 'Well fed', good: true, stats: { def: 2, all: 0.04, move: 0.06, regen: 0.4 }, color: '#d48a66' },
  lamplight: { name: 'Lamplight', good: true, stats: { regen: 0.8, flameRegen: 0.5 }, color: '#ffdf74' },
  burning: { name: 'Burning', good: false, dot: 7, color: '#ee5f1c' },
  thorned: { name: 'Barbed', good: false, dot: 5, color: '#aebc5c' },
  chilled: { name: 'Chilled', good: false, stats: { move: -0.35 }, color: '#a7e2ea' },
  inked: { name: 'Inked', good: false, stats: { inked: 1 }, color: '#575a94' },
  queasy: { name: 'Full of wax', good: false, color: '#c79370' },
};
