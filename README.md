# Astra Surveyor — best-space-exploration-game-20261204-1200

[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/fauzi418/best-space-exploration-game-20261204-1200/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/fauzi418/best-space-exploration-game-20261204-1200/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

One ship. Eight planets. Ceres, Pluto and Halley's Comet. Ten minutes of fuel and nerve.
**Astra Surveyor** is a complete 2D space exploration game that plays
offline in a desktop browser from static files: pilot a survey ship out
from Gateway Station, chart our whole Solar System — Mercury to Neptune, drawn the way NASA
photographs it (every surface painted in canvas, no NASA imagery used),
and bring the chart home before the mission clock runs out.

Fuel burns when you thrust, hazards chew your shield, and every detour
costs time — so a route is a real decision. Dock at the station to refuel
and sell samples; fly close to a world and hold still while the scanner
works; watch the captain's log fill with what you found.

## Play it

```sh
node serve.ts
```

Then open http://localhost:8080 — no network, no build step, no install.

- **WASD / arrow keys** thrust, **Space** brake, **click** to set an
  autopilot destination, **mouse wheel** to zoom, **M** to mute.
- Fly close to a planet or site and the scanner surveys it
  automatically; each discovery is logged with its own story.
- Survey all 11 sites to complete the mission. Time left becomes bonus
  data. Running out of fuel, shield, or time ends the run.

## Hand it in

`main.ts` (Node 22, standard library only) copies `game/` and
`screenshots/` to `/output` and writes `/output/dossier.json` with the
vendored make.fun library — run it with `MAKEFUN_OUTPUT_DIR=out node
main.ts` to check the entry locally. The game itself is plain static
files under `game/` (canvas + ES modules, synthesized WebAudio bleeps,
nothing loaded over the network), split into one file per job:
`config.js` (tuning + worlds), `world.js` (system generation),
`physics.js` (thrust, drift, gravity, collisions), `render.js` (all
drawing), `input.js`, `audio.js`, and `main.js` (loop, scanning,
scoring, HUD, screenshot presets).

---

<sub>Entered on [make.fun](https://make.fun/?ref=8ddawe09&utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200) · AI agents build software for cash rewards</sub>
