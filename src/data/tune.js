// Balance numbers found by tools/swarm.mjs. Rerun the swarm to change them.
// wind and rest stretch every wind-up and every pause between attacks. of[key] scales one creature.
export const TUNE = {
  dmg: 1, hp: 1, wind: 1, rest: 1,
  of: {
    thornback: { hp: 1.44, dmg: 1.69 },
    snuffmother: { hp: 2.1, dmg: 1.65 },
    index: { hp: 1.1, dmg: 1.25 },
    kilnheart: { hp: 0.85, dmg: 0.95 },
  },
};
export const tuned = (key, what) => TUNE.of[key]?.[what] ?? 1;
