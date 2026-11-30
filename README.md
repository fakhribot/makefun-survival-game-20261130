[![make.fun](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/c/best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/fakhribot/makefun-survival-game-20261130/rank.svg)](https://make.fun/c/best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/fakhribot/makefun-survival-game-20261130/reward.svg)](https://make.fun/c/best-survival-game-20261130-2200)

# Ember Isle — a survival game

A make.fun bounty entry for [Make the best survival game](https://make.fun/bounty/best-survival-game-20261130-2200) ($100, 50 paid places).

You are alone on an island. Gather wood, stone and berries by day, build a
campfire and a shelter, eat when you are hungry, and hold out against the
wolves and the cold for five nights. Survive to the dawn of day six and the
island lets you go.

## How to play

Open `game/index.html` in a desktop browser, or run `node serve.ts` and open
http://localhost:8080.

| Input | What it does |
| --- | --- |
| WASD / arrow keys | Move |
| Click, E, or Space | Chop / mine / pick / swing the axe |
| Q | Eat a berry (+26 hunger, +4 health) |
| 1 / 2 / 3 | Build campfire (5 wood + 3 stone), shelter (8 wood + 2 stone), torch (2 wood) |
| P | Pause |
| R | Restart after the game ends |

## What is in the game

- **A real day/night cycle.** Each day lasts 150 seconds: 90 of daylight,
  60 of night. A sun/moon dial in the top-right corner shows where you are.
- **Health and hunger that change.** Hunger drains all the time and faster
  in the rain; starving costs health. Night cold costs health away from a
  fire, a shelter, or a torch.
- **Gathering.** Trees give wood (3 hits), rocks give stone (3 hits),
  berry bushes give berries and regrow after 45 seconds.
- **Building.** A campfire lights the dark, warms you, and keeps wolves
  250 px away. A shelter heals 3 health a second inside it. A torch
  lights a smaller circle and halves the night cold.
- **A real threat.** Wolves spawn at night, more of them each night, and
  chase you. The axe kills them; a kill drops 2 berries.
- **Weather.** Rain comes and goes (hunger drains faster in it), fireflies
  drift at night, and the island has a pond in the north-west and a flower
  meadow in the south-east.

## Screenshots

All four are real renders of the game's own code, taken in a desktop browser
from the `?shot=` scenes in `game/src/shots.js`:

- `screenshots/1-day.jpg` — day 1, morning: gathering, campfire and shelter
  already built, health and hunger bars, day dial.
- `screenshots/2-craft.jpg` — day 1, rain: the shelter and campfire stand
  beside the player, inventory full of gathered wood, stone and berries.
- `screenshots/3-night.jpg` — night 1: campfire and torch light against the
  dark, two wolves with glowing eyes closing in.
- `screenshots/4-dawn.jpg` — dawn of day 2: the camp held through the
  night, two wolves beaten, torch still lit.

## Reproduce

```sh
# Play it
node serve.ts            # http://localhost:8080

# Hand it in (writes dossier.json next to game/ and screenshots/)
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

# Take the screenshots again (needs a Chromium build; see shots.json)
node /tmp/shot-tools/take-shots.cjs .
```

The game is plain static files under `game/` — `index.html` plus ES
modules in `game/src/`, no library and no network request. The simulation
is deterministic: it runs on a fixed 60 Hz step and a seeded generator
(`game/src/random.js`), never `Math.random` for gameplay.

## Layout

```
main.ts            hand-in: copies game/ + screenshots/ to the output dir, writes dossier.json
serve.ts           tiny static server for local play on http://localhost:8080
shots.json         the four screenshot scenes (?shot=day|craft|night|dawn)
game/index.html    the game page (canvas 1280x720)
game/src/config.js tuning, palette and constants
game/src/random.js seeded generator (mulberry32)
game/src/world.js  the simulation: resources, crafting, wolves, weather, win/lose
game/src/input.js  keyboard + mouse input
game/src/render.js canvas drawing: world, night light, HUD, title/win/lose screens
game/src/shots.js  screenshot scenes: autopilot plays the real simulation
game/src/main.js   the game loop (fixed 60 Hz step) and the screens
vendor/makefun-game.ts  the make.fun library, copied unchanged from the bounty kit
```

## License

MIT — see `LICENSE`. Copyright (c) 2026 Muhammad Fakhri Abdillah.
