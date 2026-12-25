// Balance numbers found by tools/swarm.mjs. Rerun the swarm to change them.
// wind and rest stretch every wind-up and every pause between attacks. of[key] scales one creature.
export const TUNE = {
  dmg: 1, hp: 1, wind: 1, rest: 1,
  of: {},
};
export const tuned = (key, what) => TUNE.of[key]?.[what] ?? 1;
