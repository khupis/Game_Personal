// The Ledger: a guided path. Each goal checks live game state, so doing things early counts.
const has = (g, id, n = 1) => g.player.count(id) >= n;
const made = (g, id) => !!g.flags['made_' + id];
export const GOALS = [
  { id: 'wood', text: 'Fell a Lanternpine', hint: 'Use the hatchet on the base of a tree.', done: (g) => has(g, 'pine_plank', 10) || made(g, 'workbench'), reward: [['glint', 10]] },
  { id: 'bench', text: 'Make a Workbench', hint: 'Open your bag with E and look under Craft.', done: (g) => made(g, 'workbench'), reward: [['candle', 8]] },
  { id: 'candles', text: 'Make some Candles', hint: 'A plank and a glowpod, by hand.', done: (g) => made(g, 'candle'), reward: [['mending_draught', 2]] },
  { id: 'dreg', text: 'Find whoever lives in the jar', hint: 'A big clay jar stands on the surface, not far from the Great Lamp. Follow the arrow on your map.', done: (g) => g.flags.metDreg, reward: [['roast_pod', 2]] },
  { id: 'misread', text: 'Make the Dark guess wrong', hint: 'When a creature glows, it is about to strike where it expects you. Dodge the same way a few times, then do something else.', done: (g) => (g.stats.misreads || 0) >= 1, reward: [['mending_draught', 2]] },
  { id: 'smelter', text: 'Build a Smelter', hint: 'Shale, planks and candles, at a workbench.', done: (g) => made(g, 'smelter'), reward: [['glint', 25]] },
  { id: 'forge', text: 'Smelt Verdite and build a Forge Block', hint: 'Verdite is the green ore near the surface.', done: (g) => made(g, 'forge'), reward: [['amber', 3]] },
  { id: 'waylamp', text: 'Relight a Waylamp', hint: 'Find a tall cold lamp and right-click it. The map marks the ones you have seen.', done: (g) => g.countLit() >= 1, reward: [['homeward_wick', 2]] },
  { id: 'wire', text: 'Light an Arc Lamp from a Waylamp', hint: 'Lay filament from a lit Waylamp, or the Great Lamp, to an Arc Lamp.', done: (g) => g.flags.wired, reward: [['filament', 40]] },
  { id: 'house', text: 'Build a house for Tansy', hint: 'Walls behind it, a door, a light, a table and a chair. At least 30 tiles inside.', done: (g) => g.townsfolk() >= 2, reward: [['waxcomb', 1]] },
  { id: 'iron', text: 'Forge a Greyiron Pick', hint: 'Greyiron sits in shale, below the loam.', done: (g) => made(g, 'greyiron_pick') || g.player.bestPick() >= 58, reward: [['miner_potion', 2]] },
  { id: 'boss1', text: 'Wake Old Thornback', hint: 'Make a Burr Effigy at a workbench and use it on the surface.', done: (g) => g.flags.thornback, reward: [['strong_mending', 3]] },
  { id: 'socket', text: 'Set a Sunshard in the Great Lamp', hint: 'Right-click the Great Lamp where you first woke.', done: (g) => g.shards() >= 1, reward: [['glint', 100]] },
  { id: 'vault', text: 'Open a sealed vault', hint: 'The writing changes with the number of lights nearby. Add or remove candles until it makes sense.', done: (g) => (g.stats.vaults || 0) >= 1, reward: [['glint', 120]] },
  { id: 'violane', text: 'Find Violane', hint: 'Deep purple ore. It glows a little, and it needs a Greyiron Pick.', done: (g) => has(g, 'violane_ore') || g.flags.seen_violane_ore, reward: [['sorespeck_potion', 2]] },
  { id: 'boss2', text: 'Outshine the Snuffmother', hint: 'Burn a Black Candle at night. Set out Fen Lamps and Hanging Lanterns first.', done: (g) => g.flags.snuffmother, reward: [['strong_mending', 5]] },
  { id: 'vpick', text: 'Forge a Violane Pick', hint: 'You need one to get through archive brick.', done: (g) => made(g, 'violane_pick') || g.player.bestPick() >= 84, reward: [['glint', 150]] },
  { id: 'archive', text: 'Enter the Hollow Archive', hint: 'A tower of dark blue brick marks the way down.', done: (g) => g.flags.sawArchive, reward: [['ink_vial', 3]] },
  { id: 'boss3', text: 'Close the Index', hint: 'Brew an Overdue Notice and bring it to the lectern in the lowest hall.', done: (g) => g.flags.index, reward: [['royal_mending', 3]] },
  { id: 'kiln', text: 'Reach the Kiln', hint: 'Keep going down until the ground is black and the lakes are orange.', done: (g) => g.flags.sawKiln, reward: [['strong_mending', 5]] },
  { id: 'cinder', text: 'Forge a Cinderite Pick', hint: 'Cinderite needs glazestone to smelt. Pour magma and water together.', done: (g) => made(g, 'cinder_pick') || g.player.bestPick() >= 108, reward: [['glint', 300]] },
  { id: 'solace', text: 'Mine Solace', hint: 'It appeared in deep shale when the Index fell.', done: (g) => has(g, 'solace_ore') || made(g, 'solace_bar'), reward: [['fury_potion', 3]] },
  { id: 'boss4', text: 'Put out Kilnheart', hint: 'Take a Kindling Key to the Cold Furnace, at the bottom of the world.', done: (g) => g.flags.kilnheart, reward: [['royal_mending', 5]] },
  { id: 'dawn', text: 'Relight the sun', hint: 'Bring all four shards to the Great Lamp. Then sit down.', done: (g) => g.shards() >= 4, reward: [['glint', 2000]] },
];
