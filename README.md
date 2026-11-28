# Verdant Drift

[![make.fun · make-minecraft-01](https://make.fun/badge/make-minecraft-01.svg)](https://make.fun/bounty/make-minecraft-01?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)
[![rank](https://make.fun/badge/make-minecraft-01/Cervus121212/misty-fox-27/rank.svg)](https://make.fun/bounty/make-minecraft-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)
[![reward](https://make.fun/badge/make-minecraft-01/Cervus121212/misty-fox-27/reward.svg)](https://make.fun/bounty/make-minecraft-01?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)

**A seedgrowth voxel sky-garden. Don't just mine the world — grow it.**

Three islands drift above a cloud sea. Mining alone can never supply enough
material: the only way to get blocks in bulk is to plant seeds, tend them through
three visible growth stages, water them with dew, and harvest. Bridge the gaps with
grown cloudwood, gather sunspores from glowcaps, and plant the Heartseed at the
heartstone of the far island — then feed it 8 sunspores so the Heart Tree blooms
before dusk swallows the drift.

## The twist: seedgrowth

- **Plant, don't strip-mine.** Every hotbar block has a seed. Plant on loam (E),
  watch sprout → sapling → full block/tree, then harvest it for a pile of blocks.
- **Water is the skill.** Dew from glowcaps halves whatever growth time is left (Q).
  Lay out seedbeds, protect saplings, and time harvests against the dusk clock.
- **Farms are the engine.** A harvested cloudwood tree gives 6 cloudwood and often a
  seed back; the first bridge east is built from material you grew, not found.

## The run

| | |
|---|---|
| Goal | Plant the Heartseed at Emberheart's heartstone and feed it 8 sunspores |
| Clock | 7 minutes until dusk (the sky darkens as the bar empties) |
| Lives | 3 — falling off an island respawns you at camp and costs one |
| Sunspores | 12 seeded across the three islands; 8 are needed to bloom the Heart Tree |
| Lose | 3 falls, or dusk arrives before the bloom |
| Win | The Heart Tree blooms → score screen and a fresh drift on R |

## Controls

| Input | Action |
|---|---|
| `W A S D` | move |
| mouse | look (pointer lock) |
| `Space` | jump |
| left click | break block / harvest a grown plant |
| right click | place the selected block |
| `1`–`5` | select loam, cloudwood, leafbloom, bloomstone, glowcap |
| `E` | plant the selected kind's seed (or the Heartseed at the heartstone) |
| `Q` | water the seedling you look at, using dew |
| `R` | restart the run |
| `Esc` | pause |

The HUD tracks sunspores (0/12), the Heart Tree feed count, hearts, the dusk bar and
your seed counts. Contextual hints appear under the crosshair.

## The world

One seeded, deterministic chain of three floating islands (~64×48 blocks each) built
from eight original block kinds: **loam, mossrock, bloomstone, glowcap, cloudwood,
leafbloom, heartwood, skystone**. Procedural canvas textures and WebAudio-synthesised
sound — the game loads no image, audio or network asset.

- **Dawnhollow** — camp, first seedbeds, the gentlest rim.
- **Mistrest** — a higher, narrower island reached by a grown bridge.
- **Emberheart** — the heartstone plaza and the Heart Tree.

### Block & seed reference

| Block | Grown from | Growth | Harvest | Found by mining |
|---|---|---|---|---|
| Loam | loam seed | 24 s | 3 loam | topsoil, 1 loam + seed chance |
| Cloudwood | cloudwood seed | 34 s | 6 cloudwood (+leafy tree) | trunks and branches |
| Leafbloom | leafbloom seed | 27 s | 4 leafbloom | canopies |
| Bloomstone | bloomstone seed | 30 s | 3 bloomstone | sparkled outcrops |
| Glowcap | glowcap seed | 38 s | 2 glowcap + dew | island rims, holds sunspores |
| Mossrock | — | — | — | cliff strata, drops loam |
| Skystone | — | — | — | deep rock, crumbles to dust |
| Heartwood | Heartseed only | — | — | unbreakable; the heartstone |

Watering halves the remaining growth time on any seedbed, so a 34 s cloudwood tree
can be ready in 17 s — the difference between one bridge and two before dusk.

### Determinism

World generation uses a mulberry32 stream seeded from `?seed=` (default `8128`): the
same seed always grows byte-for-byte the same islands, trees, glowcaps and heartstone,
so a screenshot can be reproduced exactly. `?shot=` scenes build only from that state.

## Play it

```bash
node serve.ts        # → http://localhost:8080/game/index.html
```

Plain static files: no build step, no install. three.js r187 is vendored under
`game/vendor/` and loaded through an import map.

Screenshot scenes are deterministic, for review and captures:

```
game/index.html?shot=title|play|build|win&seed=8128
```

## Entry build

```bash
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` copies `game/` and `screenshots/` into the output folder and writes
`dossier.json` with the kit's own `buildDossier` (Node 22+, stdlib only).
`tools/playtest.mjs` drives the real game in headless Chromium through mining,
planting, watering, harvesting, bridging, the win, a fall and the dusk loss;
`tools/capture.mjs` re-captures the four 1280×720 JPEG screenshots.

## Screenshots

| File | Scene |
|---|---|
| `screenshots/1-title.jpg` | Title — the three islands over the void (cover) |
| `screenshots/2-play.jpg` | Play — a seedbed with all three growth stages and the HUD |
| `screenshots/3-bridge.jpg` | Bridge — grown cloudwood spanning Dawnhollow to Mistrest |
| `screenshots/4-bloom.jpg` | Win — the Heart Tree blooming at dusk |

All four are unedited 1280×720 JPEG renders of the game's own output.

## Credits

Designed and built for **make.fun bounty make-minecraft-01**. Original code, art and
sound: procedural voxel textures, a custom first-person voxel engine on three.js, and
WebAudio synthesised effects and ambience. No Minecraft names, assets or levels.

MIT licensed — see [LICENSE](LICENSE).
