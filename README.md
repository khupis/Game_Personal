# Wickfall

A 2D digging, building and boss-fighting sandbox. The sun broke into four pieces and you are a small walking lantern who has been asked, politely, to go and get them.

Wickfall is an original game. It belongs to the same family as other side-on sandbox games, but its world, creatures, art, sound and rules are its own. All of the art and music is drawn and played by code in this repository. The lettering is Pixelify Sans, used under the SIL Open Font License (see `src/assets/PIXELIFY-LICENSE.txt`), with a few digits redrawn so they are easier to tell apart.

## Play

Open `wickfall.html` in a browser. It is one file and works offline. On a phone, turn it sideways if you can.

To work on it:

```
npm install
npm run dev      # live version on http://localhost:5173
npm test         # the rules, the world and whole simulated games
npm run build    # writes wickfall.html
npm run smoke    # plays the built file in a real browser
```

## Controls

| | Keyboard and mouse | Touch |
|---|---|---|
| Move, jump | A D, Space | Left stick, jump button |
| Use what you hold | Left click | Drag on the right side, or hold a finger on a tile |
| Talk, open, flip | Right click | Tap it |
| Guard and roll | Shift | Guard button |
| Flare, or hold to Pour | Q | Flare button |
| Hook | F | Hook button |
| Heal | H | Heal button |
| Leave a candle out | G | Offer button |
| Praise or scold Mote | R, T | Mote's buttons |
| Bag, map, ledger | E, M, J | Top buttons |

## What makes it odd

**The Dark is reading you.** Every enemy attack is aimed at the place it thinks you will be, using what you did the last few times something wound up at you. An eye above its head shows the guess. Do something else and it swings at nothing and falls over.

**You have one resource you can hand out.** Your health is wax and your energy is flame. Flame relights the lamps around you and lights can be put out, so some nights are spent choosing which part of the map to keep.

**Guarding is about timing.** A press just before the hit rolls it off you and staggers whatever threw it. The bigger the thing you are fighting compared with your armour, the wider that window gets.

**A toddler made of light follows you around.** Mote copies whatever you praise. It will also copy whatever you forget to scold.

There is a philosopher in a jar who takes bets on whether the Dark can predict you, vaults locked with candle ciphers, lamps you can wire up with logic gates (some of which lie), and one cork ball.

## How it is put together

`src/data` holds the facts: tiles, items, creatures, recipes. `src/world` grows and lights the map. `src/systems` has the rules that can be tested on their own. `src/entities` and `src/game` run the simulation, which needs no browser. `src/render` and `src/ui` show it.

`tools/swarm.mjs` tunes the bosses. It runs a particle swarm over health and damage while simulated players of three skill levels fight each boss with the gear they would own by then, and it looks for numbers where a new player sometimes loses and a sharp one usually wins. The result lives in `src/data/tune.js`.

The story of how the design was picked is in `docs/design-tournament.md`.
