[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/zebhyrus/best-survival-game-20261130-2200-entry/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/zebhyrus/best-survival-game-20261130-2200-entry/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

# Ember Isle

A 2D canvas survival game, written from scratch in plain JavaScript with no
libraries and no network requests. You are a castaway on a procedural island:
gather wood, stone, fiber and berries by day, craft a campfire, a torch, a
stone axe and wooden walls, roast your berries by the fire, and stay inside
the firelight when the wolves come out at night.

## How it plays

- **Move** with WASD or the arrow keys; hold **Shift** to run (hunger drains
  faster). **Hold the left mouse button** on a tree, rock or berry bush to
  gather it; click a nearby wolf to strike it.
- **Health and hunger** sit top-left. Hunger falls all the time, faster
  while running and in the rain. Eat berries with **Q** (or click them in
  the inventory); a roast berry feeds three times as much as a raw one.
- **Craft** with **C**: a campfire (5 wood + 3 stone) gives light, warmth,
  cooking and a circle wolves will not enter; a torch (2 wood + 1 fiber) is
  portable light; a stone axe (3 wood + 2 stone) gathers twice as fast; a
  wooden wall (4 wood) blocks wolves; berries roast only beside a lit
  campfire. Feed a dying fire with **F** (1 wood buys 40 seconds).
- **Day and night** run on a five-minute cycle. Rain comes and goes. Wolves
  stalk in from the island's edge after dark; their red eyes show in the
  dark before they reach you. Firelight drives them back; without it they
  bite, and a bite knocks you back and flashes the screen red.

## The trade-off

Wood is the contested resource: the same wood feeds the fire, builds the
walls and makes the axe. Eat a berry now or roast it by the fire for three
times the food. Gather by day in safety or risk the dark for what the day
did not give you.

## Files

- `game/index.html` — the page; `game/src/main.js` — the loop and the clock.
- `game/src/world.js` — seeded island generation and structures.
- `game/src/player.js` — movement, gathering, eating, fighting.
- `game/src/wolves.js` — the night threat and its fear of firelight.
- `game/src/items.js` — the eight-slot inventory and the five recipes.
- `game/src/hud.js` — health, hunger, clock, inventory and crafting panel.
- `game/src/render.js` — terrain, creatures, firelight and night.
- `game/src/daynight.js` — the day cycle, sky colour and darkness.
- `game/src/input.js` — keyboard and mouse state.
- `game/src/audio.js` — sounds synthesised with WebAudio, no audio files.

## Screenshots

The four screenshots are real renders of the game in a headless browser.
The game stages its own scenes from the query string: `?shot=cover`
(midday by the campfire), `?shot=night` (wolves at the firelight's edge),
`?shot=craft` (the crafting menu open) and `?shot=sunset` (sunset in the
rain, wide view). `?seed=`, `?t=` and `?rain=1` stage scenes by hand.

## Play it

Serve `game/` with any static server — for example `node serve.ts` from the
kit — and open http://localhost:8080. No build step, no install.

## Hand in

`mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts` copies `game/` and
`screenshots/` to the output directory and writes `dossier.json` with the
vendored make.fun library.
