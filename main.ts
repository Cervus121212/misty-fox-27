// Verdant Drift — hand-in program (Node 22+, standard library only).
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// Copies the playable static game and its screenshot set into the output folder,
// checks them against the scorer's caps before handing anything over, then writes
// /output/dossier.json with the vendored make.fun dossier library. No build step:
// the browser loads game/index.html and its ES modules directly.
import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier } from "./vendor/makefun-game.ts";

const here = fileURLToPath(new URL(".", import.meta.url));
const outRoot = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
const gameRoot = join(here, "game");
const shotsRoot = join(here, "screenshots");
const outGame = join(outRoot, "game");
const outShots = join(outRoot, "screenshots");

// The scorer's caps, copied from the kit's reference gate.
const CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function walk(dir) {
  const found = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) found.push(...walk(full));
    else found.push(full);
  }
  return found;
}

function fail(message) {
  console.error(`verdant-drift: ${message}`);
  process.exit(1);
}

if (!existsSync(gameRoot)) fail("game/ is missing beside main.ts");
const gameFiles = walk(gameRoot);
if (gameFiles.length > CAPS.game_max_files) fail(`${gameFiles.length} game files exceeds ${CAPS.game_max_files}`);
let gameBytes = 0;
for (const file of gameFiles) {
  const rel = relative(here, file);
  const size = statSync(file).size;
  gameBytes += size;
  if (Buffer.byteLength(rel, "utf8") > CAPS.game_path_max_bytes) fail(`${rel} has a path over ${CAPS.game_path_max_bytes} bytes`);
}
if (gameBytes > CAPS.game_max_bytes) fail(`game/ is ${gameBytes} bytes, over the ${CAPS.game_max_bytes} cap`);

const shots = existsSync(shotsRoot)
  ? readdirSync(shotsRoot).filter((name) => /\.(jpe?g|png|webp)$/i.test(name)).sort()
  : [];
if (shots.length === 0) fail("screenshots/ holds no image; the cover is the first by name");
if (shots.length > CAPS.screenshots.max) fail(`${shots.length} screenshots, cap is ${CAPS.screenshots.max}`);
for (const name of shots) {
  const size = statSync(join(shotsRoot, name)).size;
  if (size > CAPS.screenshots.max_bytes) fail(`${name} is ${size} bytes, over ${CAPS.screenshots.max_bytes}`);
}

mkdirSync(outGame, { recursive: true });
cpSync(gameRoot, outGame, { recursive: true });
mkdirSync(outShots, { recursive: true });
cpSync(shotsRoot, outShots, { recursive: true });
if (existsSync(join(here, "shots.json"))) cpSync(join(here, "shots.json"), join(outRoot, "shots.json"));

const dossier = buildDossier(outRoot, CAPS);
writeFileSync(join(outRoot, "dossier.json"), dossier);

const dossierBytes = statSync(join(outRoot, "dossier.json")).size;
console.log(`verdant-drift: ${gameFiles.length} game files (${gameBytes} bytes), ${shots.length} screenshots`);
console.log(`verdant-drift: dossier.json ${dossierBytes} bytes at ${outRoot}`);
