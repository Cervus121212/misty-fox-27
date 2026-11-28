// Local QA helper: drives the installed Chrome-for-Testing over CDP, waits for
// window.__shotReady, reports console errors and saves a 1280x720 JPEG.
// Usage: node tools/capture.mjs <url> <out.jpg>
import { writeFileSync } from "node:fs";

const url = process.argv[2];
const out = process.argv[3] ?? "shot.jpg";
const port = process.env.CDP_PORT ?? "9223";

const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
const page = targets.find((t) => t.type === "page");
if (!page) throw new Error("no page target");
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((resolve, reject) => {
  ws.addEventListener("open", resolve, { once: true });
  ws.addEventListener("error", reject, { once: true });
});

let nextId = 1;
const pending = new Map();
const events = [];
ws.addEventListener("message", (event) => {
  const msg = JSON.parse(event.data);
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    if (msg.error) reject(new Error(JSON.stringify(msg.error)));
    else resolve(msg.result);
  } else if (msg.method) {
    events.push(msg);
  }
});

function send(method, params = {}) {
  const id = nextId++;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
}

await send("Page.enable");
await send("Runtime.enable");
await send("Log.enable");
await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
await send("Page.navigate", { url });

const deadline = Date.now() + 25000;
let ready = false;
while (Date.now() < deadline) {
  await new Promise((r) => setTimeout(r, 250));
  const res = await send("Runtime.evaluate", { expression: "Boolean(window.__shotReady)", returnByValue: true });
  if (res.result?.value) {
    ready = true;
    break;
  }
}

const errors = [];
const logs = [];
for (const e of events) {
  if (e.method === "Runtime.exceptionThrown") errors.push(e.params.exceptionDetails?.exception?.description ?? e.params.exceptionDetails?.text);
  if (e.method === "Runtime.consoleAPICalled" && e.params.type === "error") {
    errors.push(e.params.args.map((a) => a.value ?? a.description).join(" "));
  }
  if (e.method === "Log.entryAdded") {
    const entry = e.params.entry;
    logs.push(`${entry.level}: ${entry.text}`);
    if (entry.level === "error") errors.push(entry.text);
  }
}

const info = await send("Runtime.evaluate", {
  expression: `(() => {
    const v = window.__verdant;
    if (!v) return null;
    return {
      shot: v.shot ?? null,
      calls: v.renderer.info.render.calls,
      triangles: v.renderer.info.render.triangles,
      geometries: v.renderer.info.memory.geometries,
      textures: v.renderer.info.memory.textures,
      canvas: [v.renderer.domElement.width, v.renderer.domElement.height],
      blocks: v.state ? v.state.mined : null,
      player: [Number(v.player.position.x.toFixed(2)), Number(v.player.position.y.toFixed(2)), Number(v.player.position.z.toFixed(2))],
    };
  })()`,
  returnByValue: true,
});

const shotResult = await send("Page.captureScreenshot", { format: "jpeg", quality: 88 });
writeFileSync(out, Buffer.from(shotResult.data, "base64"));
console.log(JSON.stringify({ ready, info: info.result?.value ?? null, errors, logs: logs.slice(0, 12) }, null, 2));
ws.close();
