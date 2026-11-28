// Verdant Drift — hand-in program (Node 22+, standard library only).
//
// game/ holds the playable game as plain static files (three.js vendored under
// game/vendor/), screenshots/ holds four real renders. This program copies both to
// the output directory and writes dossier.json with make.fun's own library, so the
// scorer's dossier is byte-for-byte what buildDossier computes from the same files.
//
//   node serve.ts                     play it on http://localhost:8080
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// Deterministic: it only ever writes copy-of-source bytes and canonical JSON, so two
// runs from the same tree produce identical dossiers.

import { copyFileSync, existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const outRoot = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const gameSrc = join(here, 'game');
const shotsSrc = join(here, 'screenshots');

/** Copy a tree file by file (bytes only, no timestamps) so output order is stable. */
function copyTree(from: string, to: string, filter?: (path: string) => boolean): number {
  let count = 0;
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const source = join(dir, entry.name);
      if (filter && !filter(source)) continue;
      const target = join(to, relative(from, source));
      if (entry.isDirectory()) {
        mkdirSync(target, { recursive: true, mode: 0o755 });
        walk(source);
      } else if (entry.isFile()) {
        copyFileSync(source, target);
        count += 1;
      }
    }
  };
  if (!existsSync(from)) return 0;
  mkdirSync(to, { recursive: true, mode: 0o755 });
  walk(from);
  return count;
}

if (!existsSync(join(gameSrc, 'index.html'))) {
  console.error('game/index.html is missing: nothing to hand in.');
  process.exit(1);
}

mkdirSync(outRoot, { recursive: true, mode: 0o755 });

// Start from a clean slate so a stale render can never leak into the dossier.
for (const stale of ['game', 'screenshots']) {
  rmSync(join(outRoot, stale), { recursive: true, force: true });
}

const gameFiles = copyTree(gameSrc, join(outRoot, 'game'));
const shotFiles = copyTree(
  shotsSrc,
  join(outRoot, 'screenshots'),
  (path) => /\.(png|jpe?g)$/i.test(path),
);

if (shotFiles === 0) {
  console.error('screenshots/ holds no PNG or JPEG: the dossier needs 3 or 4 renders.');
  process.exit(1);
}

// Match the scorer's caps exactly (gate.json): only text_max_bytes shapes the bytes;
// the rest refuse an entry the scorer would refuse.
const dossier = buildDossier(outRoot, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
});
writeFileSync(join(outRoot, 'dossier.json'), dossier);

const dossierBytes = statSync(join(outRoot, 'dossier.json')).size;
const totalGameBytes = statSync(join(outRoot, 'game')).isDirectory()
  ? readdirSync(join(outRoot, 'game')).length
  : 0;
console.log(`copied ${gameFiles} game files and ${shotFiles} screenshots to ${outRoot}`);
console.log(`dossier.json: ${dossierBytes} bytes (schema makefun/dossier/v1, ${totalGameBytes} top-level game entries)`);
