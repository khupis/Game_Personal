// Townsfolk. `look` feeds the sprite builder; `when(game)` decides if they are willing to move in.
export const PEOPLE = {
  tinker: {
    name: 'Brindle', job: 'the Tinker', look: { lamp: 'miner', coat: 'cloth', scarf: 'teal' }, start: true, tunes: true,
    when: () => true,
    shop: [['pine_pick'], ['candle'], ['pine_arrow'], ['platform'], ['fiber'], ['blast_jar'], ['hookline', (g) => g.flags.thornback], ['dash_buckle', (g) => g.flags.index]],
    lines: [
      'You were asleep under the Great Lamp when the last bit of daylight went. I kept your head lit. You are welcome.',
      'Dark things only appear where it is dark. Sounds obvious. You would be amazed.',
      'If you get lost, look for a cold Waylamp and light it. They remember each other, so you can step between them.',
      'Wood first, then a workbench, then something with an edge on it.',
      'Bring me a weapon and some glints and I will tune it. Results vary. Mine, mostly.',
    ],
  },
  chandler: {
    name: 'Tansy', job: 'the Chandler', look: { lamp: 'candlestick', coat: 'blood', scarf: 'wax' }, heals: true,
    when: (g) => g.player.waxMax > 100 || g.countLit() >= 1, hint: 'Light a Waylamp or eat a Waxcomb',
    shop: [['mending_draught'], ['flame_tonic'], ['tallow'], ['hang_lantern'], ['bellroot_seed'], ['homeward_wick'], ['strong_mending', (g) => g.flags.snuffmother], ['wax_seal', (g) => g.flags.snuffmother]],
    lines: [
      'You are dripping on my floor. Sit. I can patch that.',
      'Waxcomb grows in caves, wherever the old light pooled. Eat it. You will be harder to melt.',
      'Snuffers cannot get into a hanging lantern. Glass, dear. Think about it.',
      'I had a cousin who burned at both ends. Lovely party. Short.',
    ],
  },
  cartographer: {
    name: 'Quill', job: 'the Cartographer', look: { lamp: 'paper', coat: 'teal', scarf: 'amber' }, maps: true,
    when: (g) => g.countLit() >= 3, hint: 'Light three Waylamps',
    shop: [['sorespeck_potion'], ['owleye_potion'], ['feather_potion'], ['glass'], ['moth_cloak', (g) => g.flags.snuffmother]],
    lines: [
      'I draw the world as it is, then go outside and it has changed. You keep digging holes in it.',
      'There is a library under the ground. The tower on the surface is only its hat.',
      'The Glimmerfen is the blue-green stain on my maps. That is not ink. It leaked.',
      'For a few glints I can sell you a rumour. My rumours have coordinates.',
    ],
  },
  bombardier: {
    name: 'Grist', job: 'the Bombardier', look: { lamp: 'boiler', coat: 'char', scarf: 'ember' },
    when: (g) => g.flags.gotBlast, hint: 'Pick up a Blast Jar',
    shop: [['blast_jar'], ['charcoal'], ['ember_arrow'], ['barbed_arrow'], ['firebrick', (g) => g.flags.index], ['kilnbore', (g) => g.flags.index]],
    lines: [
      'WHAT? No, I hear perfectly. WHAT?',
      'The trick to a Blast Jar is being somewhere else.',
      'Slaggers. Slow, hot, full of ore. My favourite sort of animal.',
      'If a wall will not move for a pick, get a better pick. Some walls only laugh at me.',
    ],
  },
  mothkeeper: {
    name: 'Oriel', job: 'the Mothkeeper', look: { lamp: 'jar', coat: 'violane', scarf: 'paper' },
    when: (g) => g.flags.snuffmother, hint: 'Defeat the Snuffmother',
    shop: [['gloamsilk'], ['moth_lantern'], ['thistle_whistle'], ['brood_bell'], ['fury_potion'], ['paper_wings', (g) => g.flags.kilnheart]],
    lines: [
      'They only ever wanted to be near something warm. Same as anyone.',
      'She was a moth once, you know. She got to the light and could not stop.',
      'Your companions fight harder if you mean it. Also if you wear the right hat.',
      'Hold still. There is one on your head. There is always one on your head.',
    ],
  },
  archivist: {
    name: 'Folio', job: 'the Reformed Archivist', look: { lamp: 'reading', coat: 'archive', scarf: 'paper' }, bestiary: true,
    when: (g) => g.flags.index, hint: 'Defeat the Index',
    shop: [['ink_vial'], ['page_scrap'], ['bookshelf'], ['archive_brick'], ['lens_of_flare'], ['lamptable']],
    lines: [
      'You closed the Index. Do you know how long I have been trying to have a quiet read?',
      'Solace. It crystallises out of shale when enough of the sun is awake. You may have noticed the ground glittering.',
      'The lampwrights built a furnace around the last shard to keep it warm. It has been keeping itself warm since.',
      'Late fees are forgiven. This once.',
    ],
  },
  dreg: {
    name: 'Dreg', job: 'who lives in a jar', look: { lamp: 'cracked', coat: 'loam', scarf: 'tallow' }, jar: true, bets: true,
    // Always out there, never looking for a house. He sells hatchets so that losing one is never the end.
    when: () => true,
    shop: [['pine_hatchet'], ['cork_ball'], ['roast_pod']],
    lines: [
      'I carry a lit lamp at noon. People ask what I am looking for. Somebody who does not ask.',
      'They offered me a house. I said it already had somebody in it: the house.',
      'The Dark is only very good at guessing. So surprise it. Start with yourself.',
      'You dug a hole here yesterday. It is a different hole now. So is the fellow who dug it.',
      'Somebody called me a dog once. I took it as a promotion.',
      'Do a thing three times and the Dark calls it a habit. Do it twice, then stop. That is a joke, and it will not get it.',
      'You want to be important? Try being missing for a minute and see what falls over.',
    ],
  },
};
export const PEOPLE_ORDER = Object.keys(PEOPLE).filter((k) => !PEOPLE[k].jar);
