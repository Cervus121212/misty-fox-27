# Verdant Drift 🌱

[![make.fun · make-minecraft-01](https://make.fun/badge/make-minecraft-01.svg)](https://make.fun/bounty/make-minecraft-01?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)
[![rank](https://make.fun/badge/make-minecraft-01/Cervus121212/misty-fox-27/rank.svg)](https://make.fun/bounty/make-minecraft-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)
[![reward](https://make.fun/badge/make-minecraft-01/Cervus121212/misty-fox-27/reward.svg)](https://make.fun/bounty/make-minecraft-01?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)

**A first-person voxel sky-garden where you don't mine your way up — you grow it.**

[![made for make.fun](https://img.shields.io/badge/make.fun-voxel%20sandbox-a8e66f?style=flat-square)](https://make.fun)
[![bounty](https://img.shields.io/badge/bounty-make--minecraft--01-7ef3d8?style=flat-square)](https://make.fun)
[![engine](https://img.shields.io/badge/engine-three.js%20r187-f6d78a?style=flat-square)](https://threejs.org)
[![licence](https://img.shields.io/badge/licence-MIT-ffc46b?style=flat-square)](LICENSE)

Three islands float above a cloud sea, and dusk is seven minutes away. The Heart Tree is the only thing
that can hold the light, and it needs **twelve sunspores** and **eight more to bloom**.

Mining alone will never get you there. That is the twist.

![Verdant Drift title screen](screenshots/1-title.jpg)

## The twist: seedgrowth

Break loam and you get a seed. Press **E** on loam and the seed sinks in, then grows through **three visible
stages** — sprout, sapling, young tree — over roughly half a minute. Cut the mature tree and it gives
**cloudwood blocks**: the only practical material for bridging the void.

Dew, collected from glowcap crystals, halves the time still left on a seedbed. A farm, laid out early and
watered, is what makes a run possible. Mines are for seeds and gems; farms are the quarry.

## How a run goes

1. **Break loam** for seeds and blocks. **Break glowcaps** for a sunspore and a dew sac.
2. **Sow seedbeds** on loam and **water them** — the HUD tracks growing plants.
3. **Bridge to the east and south islands** with grown cloudwood. Each island keeps glowcaps (14 exist in all).
4. **Plant the Heartseed** at the heartstone in camp and **feed it 8 sunspores**.
5. The Heart Tree blooms: **win**. Fall off the islands three times, or let dusk arrive: **wither**.

## Controls

| Action | Key |
| --- | --- |
| Move | `W` `A` `S` `D` |
| Look | Mouse (pointer lock) |
| Jump | `Space` |
| Break block | Left click (hold to keep digging) |
| Place block | Right click (hold to keep building) |
| Hotbar | `1` – `5` |
| Plant seed / Heartseed | `E` |
| Water with dew | `Q` |
| Restart | `R` |
| Pause | `Esc` |

## HUD

Sunspores collected (goal 12) · seeds · dew · growing plants · three hearts · the dusk bar with the
time left · the objective line · the five-slot hotbar with live counts.

## The eight blocks

`loam` · `mossrock` · `bloomstone` · `glowcap crystal` · `cloudwood` · `leafbloom` · `heartwood` · `skystone`

Every texture is painted procedurally on a 16×16 canvas from a seeded hash — no image files, no network
requests, no borrowed art. All sound is synthesised with WebAudio (dig, place, plant, dew, growth shimmer,
harvest, hurt, bloom, wither) over a slow ambient pad that tightens as the light goes.

## Run it

The game is plain static files and three.js is vendored under `game/vendor/`, so it plays offline.

```bash
node serve.ts                     # http://localhost:8080/game/
```

Or open `game/index.html` through any static file server (ES modules need `http://`, not `file://`).

### Screenshot scenes

`?shot=title|play|build|win&seed=N` stages a deterministic scene (title, seedbeds at all three growth
stages, the cloudwood bridge, the bloom) and sets `window.__shotReady` once it is rendered.

## Hand in

```bash
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` (Node 22+, standard library only) copies `game/` and `screenshots/` to the output directory and
writes `dossier.json` with make.fun's own `buildDossier`. Two runs from the same tree are byte-identical.

## Repository map

```
game/index.html        page, import map, HUD markup and overlays
game/style.css         HUD, overlays, vignette
game/src/main.js       boot, loop, mining/placing/planting rules, win and loss
game/src/world.js      seeded three-island voxel generator and chunk mesher
game/src/blocks.js     procedural canvas textures and the eight block materials
game/src/player.js     first-person body, collision, inventory, raycast actions
game/src/input.js      keyboard, pointer lock, action hooks
game/src/growth.js     seedbeds: stages, watering, maturity, harvest yield
game/src/sky.js        gradient dome, sun, void clouds, stars, dusk lighting
game/src/audio.js      WebAudio synth for every sound
game/src/particles.js  instanced cube burst pool
game/src/ui.js         HUD, title, pause, bloom and wither screens
game/src/shots.js      ?shot= scene staging
game/src/config.js     tuning, island layout, block ids
game/src/random.js     mulberry32, hashes and value noise
serve.ts               local static server
main.ts                hand-in program (copies + dossier)
shots.json             the scene each screenshot came from
tools/capture.mjs      headless Chrome capture (CDP, no dependencies)
tools/playtest.mjs     headless Chrome playtest assertions (CDP, no dependencies)
```

## Credits

Built in a single Freebuff session for make.fun's **Make Minecraft (with a twist!)** bounty.
Original game, blocks, art and sound; [three.js](https://threejs.org) r187 is vendored under
`game/vendor/` with its MIT licence. This project is MIT licensed — see [LICENSE](LICENSE).
