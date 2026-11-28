// End-to-end playtest of Verdant Drift in headless Chrome, driven over Chrome
// DevTools Protocol (no npm packages). Every check plays the real game code.
//
//   node tools/playtest.mjs
//
// Checks: boot -> title -> start -> spawn -> mine -> place -> plant -> water ->
// fall/respawn -> dusk wither -> win (Heart Tree bloom).

import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SERVE_PORT = 8138;
const DEBUG_PORT = 9338;
const BASE = `http://127.0.0.1:${SERVE_PORT}/game/index.html`;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const CHROME_CANDIDATES = [
  process.env.CHROME_BIN,
  '/home/hatch/.cache/chrome-for-testing/chrome-linux64/chrome',
  '/home/hatch/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
].filter(Boolean);

function findChrome() {
  for (const candidate of CHROME_CANDIDATES) if (candidate && existsSync(candidate)) return candidate;
  throw new Error('No Chrome found. Set CHROME_BIN.');
}

async function waitForHttp(url, attempts = 80) {
  for (let i = 0; i < attempts; i += 1) {
    try {
      const response = await fetch(url);
      if (response.ok) return response;
    } catch {
      // not up yet
    }
    await sleep(150);
  }
  throw new Error(`Timed out waiting for ${url}`);
}

class Cdp {
  constructor(socket) {
    this.socket = socket;
    this.nextId = 1;
    this.pending = new Map();
    this.errors = [];
    socket.addEventListener('message', (event) => {
      const message = JSON.parse(event.data);
      if (message.method === 'Runtime.exceptionThrown') {
        this.errors.push(message.params?.exceptionDetails?.text ?? 'exception');
      }
      if (message.method === 'Runtime.consoleAPICalled' && message.params?.type === 'error') {
        this.errors.push(message.params.args?.map((a) => a.value ?? a.description).join(' ') ?? 'console error');
      }
      if (message.id && this.pending.has(message.id)) {
        const { resolve, reject } = this.pending.get(message.id);
        this.pending.delete(message.id);
        if (message.error) reject(new Error(message.error.message));
        else resolve(message.result);
      }
    });
  }

  static async connect(url) {
    const socket = new WebSocket(url);
    await new Promise((resolve, reject) => {
      socket.addEventListener('open', resolve, { once: true });
      socket.addEventListener('error', () => reject(new Error(`CDP socket failed: ${url}`)), { once: true });
    });
    return new Cdp(socket);
  }

  send(method, params = {}) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.socket.send(JSON.stringify({ id, method, params }));
      setTimeout(() => {
        if (this.pending.has(id)) {
          this.pending.delete(id);
          reject(new Error(`CDP timeout: ${method}`));
        }
      }, 30000);
    });
  }

  async evaluate(expression) {
    const result = await this.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (result.exceptionDetails) {
      throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text ?? 'eval failed');
    }
    return result.result?.value;
  }
}

const results = [];
function check(name, ok, detail = '') {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
}

async function openPage(cdp, query) {
  cdp.errors.length = 0;
  await cdp.send('Page.navigate', { url: `${BASE}${query}` });
  for (let i = 0; i < 160; i += 1) {
    await sleep(100);
    const ready = await cdp.evaluate('!!window.__game');
    if (ready) return;
  }
  throw new Error('game never booted');
}

async function main() {
  const chrome = findChrome();
  const server = spawn(process.execPath, ['serve.ts', '--port', String(SERVE_PORT)], { cwd: ROOT, stdio: ['ignore', 'ignore', 'pipe'] });
  server.stderr.on('data', (data) => process.stderr.write(`[serve] ${data}`));
  await waitForHttp(`${BASE}`);

  const profile = join(tmpdir(), `verdant-play-${process.pid}`);
  const browser = spawn(
    chrome,
    [
      '--headless=new',
      '--no-sandbox',
      '--disable-dev-shm-usage',
      '--mute-audio',
      '--enable-unsafe-swiftshader',
      '--use-angle=swiftshader',
      '--window-size=1280,720',
      `--user-data-dir=${profile}`,
      `--remote-debugging-port=${DEBUG_PORT}`,
      'about:blank',
    ],
    { stdio: ['ignore', 'ignore', 'ignore'] },
  );

  let exitCode = 0;
  try {
    await waitForHttp(`http://127.0.0.1:${DEBUG_PORT}/json/version`);
    const targets = await (await waitForHttp(`http://127.0.0.1:${DEBUG_PORT}/json/list`)).json();
    const page = targets.find((target) => target.type === 'page');
    const cdp = await Cdp.connect(page.webSocketDebuggerUrl);
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');

    // 1. Boot + title screen.
    await openPage(cdp, '?seed=20261128');
    const titleVisible = await cdp.evaluate(`!document.getElementById('title').classList.contains('hidden')`);
    const titleText = await cdp.evaluate(`document.querySelector('#title h1').innerText.replace(/\\s+/g, ' ')`);
    check('boot: title screen renders', titleVisible && /Verdant/.test(titleText), titleText);
    check('boot: no page errors', cdp.errors.length === 0, cdp.errors.slice(0, 2).join(' | '));

    // 2. Start.
    await cdp.evaluate('window.__game.start()');
    await cdp.evaluate('window.__game.advance(0.4, 0.1)');
    const started = await cdp.evaluate('window.__game.state()');
    const hudVisible = await cdp.evaluate(`!document.getElementById('hud').classList.contains('hidden')`);
    check('start: state is play and HUD shows', started === 'play' && hudVisible, started);

    // 3. Spawn on the camp island.
    const spawn = await cdp.evaluate(`(() => { const s = window.__game.snapshot(); return { ...s, ground: window.__game.surfaceY(s.position.x, s.position.z) }; })()`);
    check('spawn: standing on island blocks', spawn.position.y > 20 && spawn.ground > 0, `y=${spawn.position.y.toFixed(1)} ground=${spawn.ground}`);
    check('spawn: 3 lives and 12-sunspore goal', spawn.lives === 3 && (await cdp.evaluate(`document.getElementById('sunspores').innerText.includes('/12')`)));

    // 4. Mine loam (break the block under the crosshair).
    await cdp.evaluate(`(() => {
      const g = window.__verdant; const c = g.world.camp;
      const x = c.x + 3, z = c.z + 8;
      const y = g.world.surfaceY(x, z);
      g.player.position.set(x + 0.5, y + 1.05, z + 0.5);
      g.player.velocity.set(0, 0, 0);
      g.player.yaw = 0; g.player.pitch = -1.5;
      return y;
    })()`);
    await cdp.evaluate('window.__game.advance(0.2, 0.1)');
    const mined = await cdp.evaluate(`(() => { const before = window.__game.snapshot(); window.__game.mine(); const after = window.__game.snapshot(); return { before: before.mined, after: after.mined, seeds: after.seeds }; })()`);
    check('mine: block broken and counted', mined.after === mined.before + 1, `mined ${mined.before} -> ${mined.after}`);

    // 5. Place a block on the exposed ground in front of the player.
    await cdp.evaluate(`(() => {
      const g = window.__verdant; const c = g.world.camp;
      const x = c.x + 2, z = c.z + 4;
      const y = g.world.surfaceY(x, z);
      g.player.position.set(x + 0.5, y + 1.05, z + 3.2);
      g.player.yaw = Math.PI; g.player.pitch = -0.42;
      g.player.inventory[1] = 8;
      g.player.selected = 0;
    })()`);
    await cdp.evaluate('window.__game.advance(0.2, 0.1)');
    const placed = await cdp.evaluate(`(() => { const before = window.__game.snapshot(); window.__game.place(); const after = window.__game.snapshot(); return { before: before.placed, after: after.placed }; })()`);
    check('place: block placed and counted', placed.after > placed.before, `placed ${placed.before} -> ${placed.after}`);

    // 6. Plant a seed on loam.
    await cdp.evaluate(`(() => {
      const g = window.__verdant; const c = g.world.camp;
      const x = c.x - 3, z = c.z + 6;
      const y = g.world.surfaceY(x, z);
      g.world.set(x, y, z, 1);
      g.world.set(x, y + 1, z, 0); g.world.set(x, y + 2, z, 0);
      g.player.position.set(x + 0.5, y + 1.05, z + 3);
      g.player.yaw = Math.PI; g.player.pitch = -0.45;
      g.player.seeds = 5;
    })()`);
    await cdp.evaluate('window.__game.advance(0.2, 0.1)');
    const planted = await cdp.evaluate(`(() => { window.__game.interact(); return window.__game.snapshot(); })()`);
    check('plant: seed sown on loam', planted.plants === 1, `plants=${planted.plants}`);

    // 7. Water the seed with dew.
    const watered = await cdp.evaluate(`(() => {
      const g = window.__verdant;
      g.player.dew = 2;
      window.__game.water();
      const s = window.__game.snapshot();
      return { dew: s.dew, watered: g.player.watered };
    })()`);
    check('water: dew spent and seedbed watered', watered.dew === 1 && watered.watered === 1, `dew=${watered.dew}`);

    // 8. Growth advances in real time.
    const growthDelta = await cdp.evaluate(`(() => { const g = window.__verdant; const p = g.growth.plants[0]; if (!p) return null; return { age: p.age, need: p.need, watered: p.watered }; })()`);
    check('growth: seed is progressing faster after dew', growthDelta && growthDelta.watered && growthDelta.need < 28, growthDelta ? `need=${growthDelta.need.toFixed(1)}s` : 'no plant');

    // 9. Fall off the world: lose a life, respawn at camp.
    await cdp.evaluate(`(() => { window.__verdant.player.position.set(0, -20, 0); })()`);
    await cdp.evaluate('window.__game.advance(0.6, 0.1)');
    const afterFall = await cdp.evaluate('window.__game.snapshot()');
    check('fall: life lost and respawned at camp', afterFall.lives === 2 && afterFall.position.y > 20, `lives=${afterFall.lives} y=${afterFall.position.y.toFixed(1)}`);

    // 10. Dusk runs out: wither screen.
    await cdp.evaluate('window.__game.setTimeLeft(0.05)');
    await cdp.evaluate('window.__game.advance(0.6, 0.1)');
    const withered = await cdp.evaluate(`(() => ({ state: window.__game.state(), title: document.getElementById('end-title').innerText, shown: !document.getElementById('end').classList.contains('hidden') }))()`);
    check('dusk: timer ends the run with the wither screen', withered.state === 'over' && withered.shown && /WITHER/.test(withered.title), `${withered.state}/${withered.title}`);

    // 11. Win: collect a glowcap, plant the Heartseed, feed it 8 sunspores.
    await openPage(cdp, '?seed=20261128');
    await cdp.evaluate('window.__game.start()');
    await cdp.evaluate('window.__game.advance(0.4, 0.1)');
    const glow = await cdp.evaluate(`(() => {
      const g = window.__verdant;
      const found = window.__game.findBlock(4);
      if (!found) return null;
      g.player.position.set(found.x + 0.5, found.y + 3, found.z + 0.5);
      g.player.velocity.set(0, 0, 0);
      g.player.yaw = 0; g.player.pitch = -1.5;
      const before = window.__game.snapshot();
      window.__game.mine();
      const after = window.__game.snapshot();
      return { before: before.sunspores, after: after.sunspores, dew: after.dew, x: found.x, y: found.y, z: found.z };
    })()`);
    check('glowcap: cutting one yields a sunspore and dew', glow && glow.after === glow.before + 1 && glow.dew >= 1, glow ? `sunspores ${glow.before} -> ${glow.after}` : 'no glowcap found');

    const heartResult = await cdp.evaluate(`(() => {
      const g = window.__verdant;
      const h = window.__game.heart();
      window.__game.giveSunspores(8);
      g.player.position.set(h.x + 0.5, h.y + 1, h.z + 3.4);
      g.player.velocity.set(0, 0, 0);
      g.player.yaw = 0; g.player.pitch = -0.56;
      window.__game.interact();
      const plantedHeart = window.__game.heart();
      window.__game.interact();
      const after = window.__game.heart();
      return { plantedHeart: plantedHeart.planted, bloomed: after.bloomed, state: window.__game.state() };
    })()`);
    check('heartseed: planted and fed at the heartstone', heartResult.plantedHeart === true, `planted=${heartResult.plantedHeart}`);
    check('win: Heart Tree blooms', heartResult.bloomed === true && heartResult.state === 'won', `state=${heartResult.state}`);
    await cdp.evaluate('window.__game.advance(3.0, 0.1)');
    const winScreen = await cdp.evaluate(`(() => ({ shown: !document.getElementById('end').classList.contains('hidden'), title: document.getElementById('end-title').innerText, stats: document.querySelectorAll('#end-stats > div').length }))()`);
    check('win: bloom screen with run stats', winScreen.shown && /BLOOMS/.test(winScreen.title) && winScreen.stats === 6, `${winScreen.title}, ${winScreen.stats} stats`);

    check('final: no uncaught page errors', cdp.errors.length === 0, cdp.errors.slice(0, 2).join(' | '));

    const failed = results.filter((r) => !r.ok).length;
    console.log(`\n${results.length - failed}/${results.length} checks passed`);
    exitCode = failed === 0 ? 0 : 1;
  } catch (error) {
    console.error(`playtest crashed: ${error.message}`);
    exitCode = 1;
  } finally {
    browser.kill('SIGKILL');
    server.kill('SIGTERM');
  }
  process.exit(exitCode);
}

main();
