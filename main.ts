// Verdant Drift entry point (Node 22+, standard library only).
//
// Hands in `game/` (the static, offline three.js game) and `screenshots/`
// (four 1280x720 JPEG renders, first by name is the cover), then writes
// `dossier.json` with the kit's own buildDossier so the judge and the scorer
// read exactly the same bytes.
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//   node serve.ts   → play at http://localhost:8080/game/index.html

import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const gameDir = join(outputDir, 'game');
const shotsDir = join(outputDir, 'screenshots');

if (!existsSync(join(here, 'game', 'index.html'))) {
  throw new Error('game/index.html is missing — the entry needs a playable page');
}

mkdirSync(outputDir, { recursive: true });
// Clear previous copies so a stale module can never ride along into the dossier.
rmSync(gameDir, { recursive: true, force: true });
rmSync(shotsDir, { recursive: true, force: true });

cpSync(join(here, 'game'), gameDir, { recursive: true });
mkdirSync(shotsDir, { recursive: true });
cpSync(join(here, 'screenshots'), shotsDir, { recursive: true });

const dossier = buildDossier(outputDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
});

writeFileSync(join(outputDir, 'dossier.json'), dossier);

const bytes = dossier.length;
console.log(`Verdant Drift: game/ + screenshots/ copied to ${outputDir}`);
console.log(`dossier.json written (${bytes} bytes)`);
