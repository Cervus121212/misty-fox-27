// Capture the four dossier screenshots from the real game in headless Chrome.
// No Playwright, no npm install: Chrome DevTools Protocol over Node's built-in WebSocket.
//
//   node tools/capture.mjs            writes screenshots/1-title.jpg ... 4-bloom.jpg
//   CHROME_BIN=/path/to/chrome node tools/capture.mjs

import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SERVE_PORT = 8137;
const DEBUG_PORT = 9337;
const WIDTH = 1280;
const HEIGHT = 720;
const MAX_BYTES = 256 * 1024;

const CHROME_CANDIDATES = [
  process.env.CHROME_BIN,
  '/home/hatch/.cache/chrome-for-testing/chrome-linux64/chrome',
  '/home/hatch/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
].filter(Boolean);

function findChrome() {
  for (const candidate of CHROME_CANDIDATES) {
    if (candidate && existsSync(candidate)) return candidate;
  }
  throw new Error('No Chrome found. Set CHROME_BIN.');
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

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
    socket.addEventListener('message', (event) => {
      const message = JSON.parse(event.data);
      if (message.id && this.pending.has(message.id)) {
        const { resolve, reject } = this.pending.get(message.id);
        this.pending.delete(message.id);
        if (message.error) reject(new Error(`${message.error.message}`));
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
      }, 120000);
    });
  }

  async evaluate(expression) {
    const result = await this.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.text ?? 'evaluate failed');
    return result.result?.value;
  }
}

async function main() {
  const chrome = findChrome();
  const shots = JSON.parse(readFileSync(join(ROOT, 'shots.json'), 'utf8'));
  const outDir = join(ROOT, 'screenshots');
  mkdirSync(outDir, { recursive: true });

  const server = spawn(process.execPath, ['serve.ts', '--port', String(SERVE_PORT)], {
    cwd: ROOT,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  server.stderr.on('data', (data) => process.stderr.write(`[serve] ${data}`));
  await waitForHttp(`http://127.0.0.1:${SERVE_PORT}/game/index.html`);

  const profile = join(tmpdir(), `verdant-shot-${process.pid}`);
  const browser = spawn(
    chrome,
    [
      '--headless=new',
      '--no-sandbox',
      '--disable-dev-shm-usage',
      '--hide-scrollbars',
      '--mute-audio',
      '--no-first-run',
      '--enable-unsafe-swiftshader',
      '--use-angle=swiftshader',
      '--force-device-scale-factor=1',
      `--window-size=${WIDTH},${HEIGHT}`,
      `--user-data-dir=${profile}`,
      `--remote-debugging-port=${DEBUG_PORT}`,
      'about:blank',
    ],
    { stdio: ['ignore', 'ignore', 'pipe'] },
  );
  browser.stderr.on('data', () => {});

  try {
    await waitForHttp(`http://127.0.0.1:${DEBUG_PORT}/json/version`);
    const targets = await (await waitForHttp(`http://127.0.0.1:${DEBUG_PORT}/json/list`)).json();
    const page = targets.find((target) => target.type === 'page');
    if (!page) throw new Error('No page target in headless Chrome');
    const cdp = await Cdp.connect(page.webSocketDebuggerUrl);
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: WIDTH,
      height: HEIGHT,
      deviceScaleFactor: 1,
      mobile: false,
    });

    const renderer = await cdp.evaluate(
      `(() => { const c = document.createElement('canvas'); const gl = c.getContext('webgl2') || c.getContext('webgl'); if (!gl) return 'no-webgl'; const ext = gl.getExtension('WEBGL_debug_renderer_info'); return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'webgl'; })()`,
    );
    console.log(`WebGL renderer: ${renderer}`);

    for (const shot of shots) {
      const url = `http://127.0.0.1:${SERVE_PORT}/game/index.html${shot.query}`;
      await cdp.send('Page.navigate', { url });
      let booted = false;
      for (let i = 0; i < 200; i += 1) {
        await sleep(100);
        booted = await cdp.evaluate('!!window.__game');
        if (booted) break;
      }
      if (!booted) throw new Error('game never booted');
      // Headless Chrome throttles requestAnimationFrame; step the real loop ourselves.
      await cdp.evaluate('window.__game.advance(0.5, 0.1)');
      const ready = await cdp.evaluate('window.__shotReady === true');
      if (!ready) {
        const error = await cdp.evaluate('window.__bootError ? String(window.__bootError) : "no __shotReady"');
        throw new Error(`Scene ${shot.query} never became ready: ${error}`);
      }
      await sleep(420); // settle the HUD animation and the first cloud drift
      const result = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 90, captureBeyondViewport: false });
      let buffer = Buffer.from(result.data, 'base64');
      let quality = 92;
      while (buffer.length > MAX_BYTES && quality > 45) {
        quality -= 10;
        const retry = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality, captureBeyondViewport: false });
        buffer = Buffer.from(retry.data, 'base64');
      }
      const target = join(outDir, shot.name);
      writeFileSync(target, buffer);
      console.log(`${shot.name}: ${buffer.length} bytes (q${quality}) ${buffer.length > MAX_BYTES ? 'OVER CAP' : 'ok'}`);
    }
    const sizeCheck = shots.map((shot) => `${shot.name} ${statSync(join(outDir, shot.name)).size}`).join(', ');
    console.log(`screenshots: ${sizeCheck}`);
  } finally {
    browser.kill('SIGKILL');
    server.kill('SIGTERM');
  }
}

main().catch((error) => {
  console.error(`capture failed: ${error.message}`);
  process.exit(1);
});
