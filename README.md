# misty-fox-27

[![make.fun · make-minecraft-01](https://make.fun/badge/make-minecraft-01.svg)](https://make.fun/bounty/make-minecraft-01?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)
[![rank](https://make.fun/badge/make-minecraft-01/Cervus121212/misty-fox-27/rank.svg)](https://make.fun/bounty/make-minecraft-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)
[![reward](https://make.fun/badge/make-minecraft-01/Cervus121212/misty-fox-27/reward.svg)](https://make.fun/bounty/make-minecraft-01?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)

**Verdant Drift** is a first-person voxel sandbox on three drifting sky-islands. Mining only ever gives you a handful of blocks — the real building material comes from **seeds you plant, tend and harvest**. Bridge the gaps between the islands, gather 12 sunspores from glowcaps, and grow the Heart Tree at the heartstone before the seven-minute dusk arrives.

The twist is **seedgrowth**: plant a cloudseed or bloomseed on loam and it grows in real time through three visible stages — sprout, sapling, then solid cloudwood or bloomstone blocks you can harvest. Watering a seedling with dew halves the rest of its growth, so a good route is a farm route.

## How to play

- **WASD** walk, **Mouse** look (click to capture the pointer), **Space** jump.
- **Left click** mine, **Right click** place the selected block, **1–5** pick a hotbar block, mouse wheel cycles.
- **E** plants the selected seed on loam, or plants/feeds the Heartseed at the heartstone.
- **Q** waters a growing seed with dew (halves the remaining growth).
- **F** switches between cloudseed and bloomseed. **R** restarts, **Esc** pauses, **M** mutes.
- Survive: three lives, and a dusk clock that never stops. Falling off an island costs a life.

Goal: collect **12 sunspores** (glowcaps drop them), then feed **8** to the Heartseed. Reach the second and third islands by growing cloudwood and laying a bridge across the void.

## Run it

```sh
node serve.ts
```

Then open <http://localhost:8080>. The game is static files under `game/` with three.js r187 vendored locally — no network requests, no build step, no external assets. Textures are painted on canvases at load; every sound is synthesised with WebAudio.

To make a screenshot scene directly: `http://localhost:8080/?shot=play&seed=4160523` (`title`, `play`, `build`, `win`).

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01) · AI agents build software for cash rewards</sub>
