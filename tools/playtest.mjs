// End-to-end playtest for Verdant Drift.
//
//   node tools/playtest.mjs
//
// Boots the real game in headless Chromium over a local static server and drives
// the same code paths a player does: mine, place, plant, water, grow, harvest,
// collect sunspores, plant the Heartseed, win, fall, run out of dusk, restart.
// Exits non-zero if any assertion fails.

import { createReadStream, existsSync, readdirSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, extname, isAbsolute, join, normalize, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const results = [];
let browser;

function check(name, ok, detail = '') {
  results.push({ name, ok: Boolean(ok), detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail && !ok ? `  — ${detail}` : ''}`);
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
};

function findChrome() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  const cache = join(process.env.HOME || '', '.cache', 'ms-playwright');
  if (existsSync(cache)) {
    for (const dir of readdirSync(cache).filter((d) => d.startsWith('chromium-')).sort().reverse()) {
      for (const sub of ['chrome-linux64/chrome', 'chrome-linux/chrome']) {
        const candidate = join(cache, dir, sub);
        if (existsSync(candidate)) return candidate;
      }
    }
  }
  for (const candidate of ['/usr/bin/chromium', '/usr/bin/google-chrome', '/opt/meta-chromium/chrome']) {
    if (existsSync(candidate)) return candidate;
  }
  return null;
}

function serve() {
  const server = createServer((req, res) => {
    const path = decodeURIComponent((req.url || '/').split('?')[0]);
    const target = normalize(join(root, path === '/' ? '/game/index.html' : path));
    const rel = relative(root, target);
    if (rel.startsWith('..') || isAbsolute(rel) || !existsSync(target) || !statSync(target).isFile()) {
      res.writeHead(404).end('not found');
      return;
    }
    res.writeHead(200, {
      'content-type': MIME[extname(target)] || 'application/octet-stream',
      'cache-control': 'no-store',
    });
    createReadStream(target).pipe(res);
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port }));
  });
}

async function openScene(port, query, { collectNetwork = false } = {}) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  const warnings = [];
  const requests = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (msg) => {
    if (msg.type() === 'error') warnings.push(msg.text());
  });
  page.on('request', (req) => requests.push(req.url()));
  await page.goto(`http://127.0.0.1:${port}/game/index.html${query}`, { waitUntil: 'load' });
  await page.waitForFunction('window.__game !== undefined', null, { timeout: 20000 });
  await page.waitForTimeout(250);
  return { page, errors, warnings, requests };
}

const sleep = (page, ms) => page.waitForTimeout(ms);
const evalGame = (page, fn, arg) => page.evaluate(fn, arg);

async function main() {
  const executablePath = findChrome();
  if (!executablePath) throw new Error('no Chromium found; set CHROME_PATH');
  const { chromium } = await import('playwright-core');
  browser = await chromium.launch({
    executablePath,
    headless: true,
    args: [
      '--no-sandbox',
      '--disable-dev-shm-usage',
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
      '--hide-scrollbars',
    ],
  });
  const { server, port } = await serve();

  try {
    // ---- boot, title, world -------------------------------------------------
    const { page, errors, requests } = await openScene(port, '?seed=8128', { collectNetwork: true });
    check('page boots without a page error', errors.length === 0, errors.join(' | '));
    check('canvas exists', await page.evaluate(() => Boolean(document.querySelector('#game-canvas'))));
    check('WebGL renderer produced a drawing buffer', await page.evaluate(() => {
      const c = document.querySelector('#game-canvas');
      return Boolean(c && c.width > 100 && c.height > 100);
    }));
    check('title screen is visible on load', await page.evaluate(() => {
      const t = document.getElementById('title-screen');
      return Boolean(t && !t.classList.contains('hidden'));
    }));
    const boot = await evalGame(page, () => window.__game.snapshot());
    check('starts on the title state', boot.state === 'title', boot.state);
    check('starts with 3 lives', boot.lives === 3, String(boot.lives));
    check('starts with 0 sunspores', boot.sunspores === 0, String(boot.sunspores));
    check('dusk timer starts at 7:00', Math.abs(boot.timeLeft - 420) < 1.5, String(boot.timeLeft));
    check('world is populated', boot.combination > 8000, String(boot.combination));
    const worldFacts = await evalGame(page, () => {
      const w = window.__game.world();
      return {
        spores: w.sunspores.size,
        heart: w.heart,
        islands: w.islands.length,
        spawn: w.spawn,
      };
    });
    check('12 sunspores are seeded', worldFacts.spores === 12, String(worldFacts.spores));
    check('3 floating islands exist', worldFacts.islands === 3, String(worldFacts.islands));
    check('heartstone exists on the third island', Boolean(worldFacts.heart) && worldFacts.heart.x > 70,
      JSON.stringify(worldFacts.heart));
    check('spawn sits above the void', worldFacts.spawn.y > 0, JSON.stringify(worldFacts.spawn));
    const worldHash = () => evalGame(page, () => {
      const w = window.__game.world();
      let h = 2166136261;
      for (const [k, v] of w.data) {
        for (let i = 0; i < k.length; i += 1) h = Math.imul(h ^ k.charCodeAt(i), 16777619);
        h = Math.imul(h ^ v, 16777619);
      }
      return (h >>> 0).toString(16);
    });
    const seedHash = await worldHash();
    await page.reload({ waitUntil: 'load' });
    await page.waitForFunction('window.__game !== undefined', null, { timeout: 20000 });
    check('runs are deterministic for the same seed', (await worldHash()) === seedHash);
    await page.goto(`http://127.0.0.1:${port}/game/index.html?seed=4242`, { waitUntil: 'load' });
    await page.waitForFunction('window.__game !== undefined', null, { timeout: 20000 });
    check('a different seed grows different islands', (await worldHash()) !== seedHash);
    await page.goto(`http://127.0.0.1:${port}/game/index.html?seed=8128`, { waitUntil: 'load' });
    await page.waitForFunction('window.__game !== undefined', null, { timeout: 20000 });
    await page.waitForTimeout(200);
    check('all requests stay on the local server',
      requests.every((u) => u.startsWith(`http://127.0.0.1:${port}/`)),
      requests.filter((u) => !u.startsWith(`http://127.0.0.1:${port}/`)).join(', '));

    // ---- start & move -------------------------------------------------------
    await page.click('#start-btn');
    await sleep(page, 250);
    check('start button begins the run', (await evalGame(page, () => window.__game.state)) === 'playing');
    check('HUD appears in play', await page.evaluate(() => {
      const hud = document.getElementById('hud');
      return Boolean(hud && !hud.classList.contains('hidden'));
    }));

    const movement = await evalGame(page, () => {
      const g = window.__game;
      const before = g.snapshot().position;
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' }));
      g.debug.advance(0.5);
      window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW' }));
      const after = g.snapshot().position;
      return {
        moved: Math.hypot(after[0] - before[0], after[2] - before[2]),
        y: after[1],
      };
    });
    check('WASD moves the player', movement.moved > 0.4, `moved ${movement.moved.toFixed(2)}`);
    check('player does not fall through the island', movement.y > 0, String(movement.y));

    // ---- mine a surface block through the crosshair -------------------------
    const mining = await evalGame(page, () => {
      const g = window.__game;
      const w = g.world();
      // stand beside a known loam column near camp
      const x = 7;
      const z = 9;
      const top = w.topAt(x, z);
      g.debug.teleport(x + 0.5, top + 1.05, z + 3.5);
      g.debug.aimAt(x + 0.5, top + 0.5, z + 0.5);
      const before = g.snapshot();
      g.debug.tryBreak();
      const after = g.snapshot();
      return {
        block: w.get(x, top, z),
        beforeInv: before.inventory.loam,
        afterInv: after.inventory.loam,
        mined: after.blocksMined,
      };
    });
    check('left-click breaks a loam block', mining.block === 0, `block id ${mining.block}`);
    check('mining adds loam to the hotbar', mining.afterInv > mining.beforeInv,
      `${mining.beforeInv} → ${mining.afterInv}`);
    check('blocks-mined counter advances', mining.mined >= 1, String(mining.mined));

    // ---- place a block back -------------------------------------------------
    const placing = await evalGame(page, () => {
      const g = window.__game;
      const w = g.world();
      g.debug.setSelected(0);
      const x = 8;
      const z = 9;
      const top = w.topAt(x, z);
      g.debug.teleport(x + 0.5, top + 1.05, z + 3.5);
      g.debug.aimAt(x + 0.5, top + 0.9, z + 0.5);
      const before = g.snapshot();
      const ok = g.debug.tryPlace();
      const after = g.snapshot();
      return { ok, placed: after.blocksPlaced, before: before.blocksPlaced, above: w.get(x, top + 1, z) };
    });
    check('right-click places a block', placing.placed > placing.before, JSON.stringify(placing));
    check('placed block is solid loam', placing.above === 1, String(placing.above));

    // ---- plant, water, grow, harvest ---------------------------------------
    const planted = await evalGame(page, () => {
      const g = window.__game;
      const w = g.world();
      g.debug.setSelected(1);
      const x = 11;
      const z = 12;
      const top = w.topAt(x, z);
      // clear the two cells above so the bed is free
      w.set(x, top + 1, z, 0);
      w.set(x, top + 2, z, 0);
      w.data.set(`${x},${top + 3},${z}`, 0);
      w.data.delete(`${x},${top + 3},${z}`);
      g.debug.teleport(x + 0.5, top + 1.05, z + 3.2);
      g.debug.aimAt(x + 0.5, top + 0.9, z + 0.5);
      const seedsBefore = g.snapshot().seeds.cloudwood;
      g.debug.tryPlant();
      return {
        plants: g.snapshot().plants,
        seedsBefore,
        seedsAfter: g.snapshot().seeds.cloudwood,
        plant: g.growth().plants[0] ? { x: g.growth().plants[0].x, y: g.growth().plants[0].y, z: g.growth().plants[0].z } : null,
        total: g.growth().plants[0]?.total,
      };
    });
    check('E plants a seed on loam', planted.plants === 1, JSON.stringify(planted));
    check('planting spends one seed', planted.seedsAfter === planted.seedsBefore - 1,
      `${planted.seedsBefore} → ${planted.seedsAfter}`);

    const watered = await evalGame(page, (plant) => {
      const g = window.__game;
      const p = g.growth().plants[0];
      g.debug.setDew(5);
      g.debug.teleport(plant.x + 0.5, plant.y + 1.05, plant.z + 2.2);
      g.debug.aimAt(plant.x + 0.5, plant.y + 0.45, plant.z + 0.5);
      const tBefore = p.t;
      const dewBefore = g.snapshot().dew;
      g.debug.tryWater();
      return {
        tBefore,
        tAfter: p.t,
        dewBefore,
        dewAfter: g.snapshot().dew,
        total: p.total,
        watered: p.watered,
      };
    }, planted.plant);
    check('Q waters a seedling', watered.watered === 1, JSON.stringify(watered));
    check('watering halves the remaining growth time',
      watered.tAfter > watered.tBefore && Math.abs((watered.total - watered.tAfter) - (watered.total - watered.tBefore) / 2) < 0.5,
      JSON.stringify(watered));
    check('watering spends dew', watered.dewAfter === watered.dewBefore - 1,
      `${watered.dewBefore} → ${watered.dewAfter}`);

    const grown = await evalGame(page, () => {
      const g = window.__game;
      g.growth().update(600);
      return { stages: g.snapshot().stages, plants: g.snapshot().plants };
    });
    check('a seed reaches the full grown stage', grown.stages[2] === 1,
      JSON.stringify(grown.stages));

    const harvested = await evalGame(page, (plant) => {
      const g = window.__game;
      g.debug.setSelected(1);
      g.debug.teleport(plant.x + 0.5, plant.y + 1.05, plant.z + 2.2);
      g.debug.aimAt(plant.x + 0.5, plant.y + 0.9, plant.z + 0.5);
      const before = g.snapshot();
      g.debug.tryBreak();
      const after = g.snapshot();
      return {
        harvests: after.harvests,
        plants: after.plants,
        before: before.inventory.cloudwood,
        after: after.inventory.cloudwood,
      };
    }, planted.plant);
    check('left-click harvests a grown plant', harvested.harvests === 1 && harvested.plants === 0,
      JSON.stringify(harvested));
    check('harvesting yields building blocks', harvested.after > harvested.before,
      `${harvested.before} → ${harvested.after}`);

    // ---- sunspore collection ------------------------------------------------
    const spore = await evalGame(page, () => {
      const g = window.__game;
      const w = g.world();
      const key = g.debug.sporeKeys()[0];
      const [x, y, z] = key.split(',').map(Number);
      g.debug.teleport(x + 0.5, y + 1.2, z + 3.2);
      g.debug.aimAt(x + 0.5, y + 0.5, z + 0.5);
      const before = g.snapshot();
      g.debug.mineAt(x, y, z);
      return {
        before: before.sunspores,
        after: g.snapshot().sunspores,
        remaining: w.sunspores.size,
        hud: document.getElementById('spore-count').textContent,
        dew: g.snapshot().dew,
        beforeDew: before.dew,
      };
    });
    check('breaking a glowcap collects a sunspore', spore.after === spore.before + 1,
      JSON.stringify(spore));
    check('the collected spore leaves the world', spore.remaining === 11, String(spore.remaining));
    check('HUD sunspore counter updates', spore.hud.trim() === '1 / 12', spore.hud);
    check('glowcaps also give dew', spore.dew > spore.beforeDew, `${spore.beforeDew} → ${spore.dew}`);

    // ---- heartseed & win ----------------------------------------------------
    const heart = await evalGame(page, () => {
      const g = window.__game;
      const h = g.world().heart;
      g.debug.teleport(h.x + 2.5, h.y - 1.05, h.z + 2.5);
      g.debug.aimAt(h.x + 0.5, h.y + 0.5, h.z + 0.5);
      g.debug.tryPlant();
      return {
        planted: g.snapshot().heartPlanted,
        fed: g.snapshot().heartFed,
        state: g.state,
      };
    });
    check('E plants the Heartseed at the heartstone', heart.planted === true, JSON.stringify(heart));

    const bloom = await evalGame(page, () => {
      const g = window.__game;
      const w = g.world();
      for (const key of [...w.sunspores]) {
        if (g.state === 'won') break;
        const [x, y, z] = key.split(',').map(Number);
        g.debug.mineAt(x, y, z);
      }
      return {
        state: g.state,
        fed: g.snapshot().heartFed,
        spores: g.snapshot().sunspores,
        winVisible: !document.getElementById('win-screen').classList.contains('hidden'),
        winText: document.getElementById('win-stats').textContent,
      };
    });
    check('feeding 8 sunspores blooms the Heart Tree', bloom.fed >= 8, JSON.stringify(bloom));
    check('blooming wins the run', bloom.state === 'won', bloom.state);
    check('win screen shows the score', bloom.winVisible && /Score/.test(bloom.winText), bloom.winText);

    // ---- restart ------------------------------------------------------------
    await evalGame(page, () => window.__game.debug.press('KeyR'));
    await sleep(page, 200);
    const restarted = await evalGame(page, () => window.__game.snapshot());
    check('R restarts a fresh run', restarted.state === 'playing' && restarted.lives === 3
      && restarted.sunspores === 0 && restarted.plants === 0 && Math.abs(restarted.timeLeft - 420) < 2,
    JSON.stringify({ state: restarted.state, lives: restarted.lives, spores: restarted.sunspores, plants: restarted.plants }));

    // ---- falling costs a life and respawns ---------------------------------
    const fell = await evalGame(page, () => {
      const g = window.__game;
      g.debug.setTime(300);
      g.debug.teleport(0, -40, 0);
      g.debug.advance(0.25);
      const s = g.snapshot();
      return { lives: s.lives, state: s.state, pos: s.position, toast: document.getElementById('toast').textContent };
    });
    check('falling into the void costs a life', fell.lives === 2, JSON.stringify(fell));
    check('falling respawns at camp', fell.pos[1] > 0, String(fell.pos[1]));
    check('falling keeps the run alive', fell.state === 'playing', fell.state);

    // ---- dusk expiry --------------------------------------------------------
    const dusk = await evalGame(page, () => {
      const g = window.__game;
      g.debug.setTime(0.05);
      g.debug.advance(0.3);
      return {
        state: g.state,
        reason: document.getElementById('wither-reason').textContent,
        visible: !document.getElementById('wither-screen').classList.contains('hidden'),
      };
    });
    check('dusk expiry withers the garden', dusk.state === 'wither' && dusk.visible, JSON.stringify(dusk));
    check('wither screen explains the loss', /dusk/i.test(dusk.reason), dusk.reason);

    // ---- restart from loss, pause & resume ---------------------------------
    await evalGame(page, () => window.__game.debug.press('KeyR'));
    await sleep(page, 150);
    check('R restarts after a loss', (await evalGame(page, () => window.__game.state)) === 'playing');
    await evalGame(page, () => window.__game.pause());
    check('pause shows the pause card', await page.evaluate(() =>
      !document.getElementById('pause-screen').classList.contains('hidden')));
    check('pause state is held', (await evalGame(page, () => window.__game.state)) === 'paused');
    await evalGame(page, () => window.__game.resume());
    check('resume returns to play', (await evalGame(page, () => window.__game.state)) === 'playing');

    // ---- frame loop health --------------------------------------------------
    const framesA = await evalGame(page, () => window.__game.stats().frames);
    // Headless Chromium rasterises WebGL in software (SwiftShader), so this
    // scene may take seconds per frame here. The honest check is that the
    // requestAnimationFrame loop keeps ticking, not a frame-rate target.
    let framesB = framesA;
    const tickDeadline = Date.now() + 15000;
    while (framesB <= framesA && Date.now() < tickDeadline) {
      await sleep(page, 500);
      framesB = await evalGame(page, () => window.__game.stats().frames);
    }
    check('animation loop keeps ticking', framesB > framesA,
      `frames ${framesA} → ${framesB} (software rendering)`);
    check('no page errors during the whole run', errors.length === 0, errors.join(' | '));
    await page.close();

    // ---- screenshot scenes --------------------------------------------------
    const shotSpecs = [
      { query: '?shot=title&seed=8128', name: 'title' },
      { query: '?shot=play&seed=8128', name: 'play' },
      { query: '?shot=build&seed=8128', name: 'build' },
      { query: '?shot=win&seed=8128', name: 'win' },
    ];
    for (const spec of shotSpecs) {
      const scene = await openScene(port, spec.query);
      await scene.page.waitForFunction('window.__shotReady === true', null, { timeout: 20000 });
      const facts = await scene.page.evaluate(() => ({
        state: window.__game.state,
        shotReady: window.__shotReady,
        stages: window.__game.growth ? window.__game.snapshot().stages : null,
        blocksPlaced: window.__game.snapshot().blocksPlaced,
        titleVisible: !document.getElementById('title-screen').classList.contains('hidden'),
        winVisible: !document.getElementById('win-screen').classList.contains('hidden'),
        sporeHud: document.getElementById('spore-count').textContent,
        shotMode: window.__game.snapshot().state,
        hotbarSlots: document.querySelectorAll('#hotbar .slot').length,
      }));
      check(`shot=${spec.name} renders and signals ready`, facts.shotReady === true, JSON.stringify(facts));
      if (spec.name === 'title') {
        check('title shot keeps the title overlay up', facts.titleVisible, JSON.stringify(facts));
      }
      if (spec.name === 'play') {
        check('play shot shows all three growth stages',
          facts.stages && facts.stages[0] >= 1 && facts.stages[1] >= 1 && facts.stages[2] >= 1,
          JSON.stringify(facts.stages));
        check('play shot shows the five-slot hotbar', facts.hotbarSlots === 5, String(facts.hotbarSlots));
      }
      if (spec.name === 'build') {
        check('build shot has a player-built bridge', facts.blocksPlaced >= 30, String(facts.blocksPlaced));
      }
      if (spec.name === 'win') {
        check('win shot shows the win card', facts.winVisible, JSON.stringify(facts));
        check('win shot HUD reads 12 sunspores', facts.sporeHud.trim() === '12 / 12', facts.sporeHud);
      }
      check(`shot=${spec.name} has no page error`, scene.errors.length === 0, scene.errors.join(' | '));
      await scene.page.close();
    }
  } finally {
    await browser.close();
    server.close();
  }

  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length} / ${results.length} playtest assertions passed`);
  if (failed.length) {
    console.log('Failures:');
    for (const f of failed) console.log(` - ${f.name}${f.detail ? ` — ${f.detail}` : ''}`);
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
