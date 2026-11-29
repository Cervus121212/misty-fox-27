import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';

const root = process.cwd();
const shots = [
  '?shot=title&seed=20261128',
  '?shot=play&seed=20261128',
  '?shot=build&seed=20261128',
  '?shot=win&seed=20261128',
];

const server = spawn('node', ['serve.ts'], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'] });
let ready = false;
server.stdout.on('data', (d) => { if (d.toString().includes('game/ is on')) ready = true; });
server.stderr.on('data', (d) => { process.stderr.write(d); });
await new Promise((res) => {
  const check = setInterval(() => { if (ready) { clearInterval(check); res(); } }, 100);
  setTimeout(() => { clearInterval(check); res(); }, 10000);
});

const browser = await chromium.launch({ executablePath: chromium.executablePath(), headless: true, args: ['--no-sandbox'] });
let passed = 0, total = 0;
const errors = [];

for (const q of shots) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const consoleErrors = [];
  page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
  page.on('pageerror', (e) => consoleErrors.push(e.message));
  await page.goto('http://localhost:8080/' + q, { waitUntil: 'domcontentloaded' });
  total++;
  let ok = true;
  try {
    await page.waitForFunction(() => window.__shotReady === true, { timeout: 120000 });
  } catch (e) {
    ok = false;
    errors.push(q + ': __shotReady not set');
    console.log('FAIL', q, e.message);
  }
  // canvas exists
  const hasCanvas = await page.evaluate(() => !!document.querySelector('canvas'));
  if (!hasCanvas) { ok = false; errors.push(q + ': no canvas'); }
  if (consoleErrors.length) {
    ok = false;
    errors.push(q + ': console errors: ' + consoleErrors.join('; '));
    console.log('  console errors:', consoleErrors);
  }
  if (ok) { passed++; console.log('PASS', q); }
  await page.close();
}

await browser.close();
server.kill();

console.log(`\nPlaytest: ${passed}/${total} passed`);
if (errors.length) { console.log('Errors:', errors); process.exit(1); }
process.exit(0);
