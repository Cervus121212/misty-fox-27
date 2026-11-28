// Capture the four dossier screenshots from the game's own renders.
//
//   node tools/capture.mjs            → screenshots/1-title.jpg … 4-bloom.jpg
//   node tools/capture.mjs --only 2   → re-shoot a single scene
//
// Needs playwright-core (already used by tools/playtest.mjs) and a Chromium
// build; set CHROME_PATH to point at one. Everything is local: the script
// starts its own static server on a random port and makes no outside request.

import { createReadStream, existsSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, relative, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';
import { dirname } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const shotsDir = join(root, 'screenshots');
const SHOTS = [
  { file: '1-title.jpg', query: '?shot=title&seed=8128' },
  { file: '2-play.jpg', query: '?shot=play&seed=8128' },
  { file: '3-bridge.jpg', query: '?shot=build&seed=8128' },
  { file: '4-bloom.jpg', query: '?shot=win&seed=8128' },
];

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

function startServer() {
  const server = createServer((req, res) => {
    const path = decodeURIComponent((req.url || '/').split('?')[0]);
    const target = normalize(join(root, path === '/' ? '/game/index.html' : path));
    const rel = relative(root, target);
    if (rel.startsWith('..') || isAbsolute(rel) || !existsSync(target) || !statSync(target).isFile()) {
      res.writeHead(404).end('not found');
      return;
    }
    res.writeHead(200, { 'content-type': MIME[extname(target)] || 'application/octet-stream', 'cache-control': 'no-store' });
    createReadStream(target).pipe(res);
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port }));
  });
}

async function main() {
  const onlyArg = process.argv.indexOf('--only');
  const only = onlyArg >= 0 ? Number(process.argv[onlyArg + 1]) : null;
  const { chromium } = await import('playwright-core');
  const executablePath = findChrome();
  if (!executablePath) throw new Error('no Chromium found; set CHROME_PATH');
  mkdirSync(shotsDir, { recursive: true });

  const { server, port } = await startServer();
  const browser = await chromium.launch({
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

  try {
    for (let i = 0; i < SHOTS.length; i += 1) {
      if (only !== null && i + 1 !== only) continue;
      const shot = SHOTS[i];
      const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
      const errors = [];
      page.on('pageerror', (e) => errors.push(String(e)));
      await page.goto(`http://127.0.0.1:${port}/game/index.html${shot.query}`, { waitUntil: 'load' });
      await page.waitForFunction('window.__shotReady === true', null, { timeout: 25000 });
      await page.waitForTimeout(900);
      await page.evaluate(() => document.getElementById('loading')?.classList.add('hidden'));

      let size = 0;
      for (const quality of [88, 82, 76, 70, 64]) {
        await page.screenshot({ path: join(shotsDir, shot.file), type: 'jpeg', quality });
        size = statSync(join(shotsDir, shot.file)).size;
        if (size <= 256 * 1024) break;
      }
      console.log(`${shot.file}  ${(size / 1024).toFixed(1)} KiB${errors.length ? `  (errors: ${errors.join(' | ')})` : ''}`);
      await page.close();
    }
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
