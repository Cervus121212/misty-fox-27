import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = process.cwd();
const shots = JSON.parse(readFileSync(join(root, 'shots.json'), 'utf8'));

const server = spawn('node', ['serve.ts'], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'] });
let ready = false;
server.stdout.on('data', (d) => { if (d.toString().includes('game/ is on')) ready = true; });
await new Promise((res) => {
  const check = setInterval(() => { if (ready) { clearInterval(check); res(); } }, 100);
  setTimeout(() => { clearInterval(check); res(); }, 10000);
});

mkdirSync(join(root, 'screenshots'), { recursive: true });

const browser = await chromium.launch({ executablePath: chromium.executablePath(), headless: true, args: ['--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });

for (const shot of shots) {
  const url = 'http://localhost:8080/' + shot.query;
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__shotReady === true, { timeout: 120000 });
  await page.waitForTimeout(200);
  const buf = await page.screenshot({ type: 'jpeg', quality: 85 });
  writeFileSync(join(root, 'screenshots', shot.name), buf);
  console.log('saved', shot.name, buf.length, 'bytes');
}

await browser.close();
server.kill();
console.log('done');
process.exit(0);
