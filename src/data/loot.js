// Chest contents: one item from `main`, then a few rolls from `extra` as [weight, id, min, max].
export const CHESTS = {
  surface: { tile: 'chest', main: ['spark_taper', 'puff_bellows', 'sprint_laces', 'pine_bow', 'homeward_wick'],
    extra: [[4, 'candle', 6, 14], [3, 'pine_arrow', 20, 45], [3, 'mending_draught', 1, 3], [3, 'glint', 15, 40], [2, 'verdite_bar', 2, 6], [2, 'glowpod', 4, 9], [1, 'swift_potion', 1, 2]] },
  cave: { tile: 'gilt_chest', main: ['puff_bellows', 'lodestone', 'hookline', 'sprint_laces', 'wax_seal', 'deep_lung'],
    extra: [[4, 'candle', 8, 18], [3, 'mending_draught', 2, 4], [3, 'glint', 35, 90], [3, 'greyiron_bar', 3, 8], [2, 'blast_jar', 3, 6], [2, 'miner_potion', 1, 2], [2, 'barbed_arrow', 25, 50], [2, 'sorespeck_potion', 1, 2], [1, 'violane_bar', 2, 4]] },
  fen: { tile: 'gilt_chest', main: ['deep_lung', 'moth_jar', 'keen_monocle', 'ember_locket'],
    extra: [[4, 'fen_lamp', 6, 12], [3, 'strong_mending', 1, 3], [3, 'glint', 60, 130], [2, 'gill_potion', 1, 3], [2, 'fenbulb_seed', 1, 3], [2, 'violane_bar', 3, 6]] },
  archive: { tile: 'archive_chest', main: ['storm_bell', 'keen_monocle', 'dash_buckle', 'violane_arbalest', 'ember_locket', 'brood_bell'],
    extra: [[4, 'page_scrap', 2, 4], [4, 'ink_vial', 1, 3], [3, 'strong_mending', 2, 4], [3, 'glint', 90, 200], [2, 'violane_bar', 4, 9], [2, 'fury_potion', 1, 2]] },
  kiln: { tile: 'gilt_chest', main: ['cinder_soles', 'kilnbore', 'cinder_maul', 'ember_locket'],
    extra: [[4, 'cinder_bar', 3, 7], [3, 'strong_mending', 3, 6], [3, 'glint', 180, 380], [3, 'charcoal', 30, 70], [2, 'slag_heart', 1, 3], [2, 'fury_potion', 1, 3]] },
  sky: { tile: 'gilt_chest', main: ['moth_cloak', 'lodestone', 'puff_bellows', 'violane_hookline'],
    extra: [[4, 'cloudfluff', 15, 35], [3, 'feather_potion', 2, 4], [3, 'glint', 80, 160], [2, 'violane_bar', 3, 7]] },
};

// Jars: [weight, id, min, max]
export const JAR_LOOT = {
  any: [[6, 'glint', 1, 8], [3, 'candle', 2, 5], [2, 'pine_arrow', 6, 14], [1, 'mending_draught', 1, 1], [1, 'glowpod', 1, 3]],
  deep: [[6, 'glint', 6, 22], [3, 'candle', 3, 7], [2, 'barbed_arrow', 6, 14], [2, 'mending_draught', 1, 1], [1, 'blast_jar', 1, 2], [1, 'amber', 1, 1]],
  kiln: [[6, 'glint', 14, 45], [3, 'charcoal', 5, 14], [2, 'strong_mending', 1, 1], [1, 'slag_heart', 1, 1]],
};

export function rollChest(rng, kind) {
  const c = CHESTS[kind], out = [{ id: rng.pick(c.main), n: 1 }];
  const pool = c.extra.slice();
  for (let i = rng.int(3, 5); i > 0 && pool.length; i--) {
    const e = rng.weighted(pool.map((p) => [p[0], p]));
    pool.splice(pool.indexOf(e), 1);
    out.push({ id: e[1], n: rng.int(e[2], e[3]) });
  }
  return out;
}
