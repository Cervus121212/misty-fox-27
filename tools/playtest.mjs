// In-browser gameplay check over CDP. Starts a real run, drives the game's own verbs,
// and asserts the state changes a player would see. Usage: node tools/playtest.mjs <url>
const url = process.argv[2] ?? "http://127.0.0.1:8080/";
const port = process.env.CDP_PORT ?? "9223";

const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
const page = targets.find((t) => t.type === "page");
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((resolve, reject) => {
  ws.addEventListener("open", resolve, { once: true });
  ws.addEventListener("error", reject, { once: true });
});
let nextId = 1;
const pending = new Map();
const errors = [];
ws.addEventListener("message", (event) => {
  const msg = JSON.parse(event.data);
  if (msg.id && pending.has(msg.id)) {
    const p = pending.get(msg.id);
    pending.delete(msg.id);
    msg.error ? p.reject(new Error(JSON.stringify(msg.error))) : p.resolve(msg.result);
  } else if (msg.method === "Runtime.exceptionThrown") {
    errors.push(msg.params.exceptionDetails?.exception?.description ?? msg.params.exceptionDetails?.text);
  } else if (msg.method === "Runtime.consoleAPICalled" && msg.params.type === "error") {
    errors.push(msg.params.args.map((a) => a.value ?? a.description).join(" "));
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
await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
await send("Page.navigate", { url });
{
  const deadline = Date.now() + 20000;
  let ready = false;
  while (Date.now() < deadline && !ready) {
    await new Promise((r) => setTimeout(r, 250));
    const probe = await send("Runtime.evaluate", { expression: "Boolean(window.__verdant)", returnByValue: true });
    ready = Boolean(probe.result?.value);
  }
  if (!ready) console.log("WARN: window.__verdant never appeared");
}

const script = `(async () => {
  const out = [];
  const check = (name, ok, detail) => out.push({ name, ok: Boolean(ok), detail });
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const v = window.__verdant;
  if (!v) return [{ name: "bootstrap", ok: false, detail: "window.__verdant missing" }];
  const { world, player, growth, state, actions, camera } = v;

  check("boot: title mode", state.mode === "title", state.mode);
  actions.startGame();
  await wait(400);
  check("start: play mode", state.mode === "play", state.mode);
  check("start: spawn above island", player.position.y > -2, "y=" + player.position.y.toFixed(2));

  // Find a loam surface block to mine.
  let loam = null;
  for (let x = -12; x <= 16 && !loam; x += 1) {
    for (let z = -12; z <= 14 && !loam; z += 1) {
      const top = world.topAt(x, z);
      if (top === null) continue;
      if (world.get(x, top, z) === 1 && world.get(x, top + 1, z) === 0) loam = { x, y: top, z };
    }
  }
  check("world: loam found", Boolean(loam), JSON.stringify(loam));
  const beforeLoam = state.inventory.blocks.loam;
  if (loam) {
    player.position.set(loam.x + 2.5, loam.y + 1, loam.z + 0.5);
    player.velocity.set(0, 0, 0);
    player.lookAt({ x: loam.x + 0.5, y: loam.y + 0.5, z: loam.z + 0.5 });
    actions.breakOnce();
    await wait(120);
    check("mine: block removed", world.get(loam.x, loam.y, loam.z) === 0, world.get(loam.x, loam.y, loam.z));
    check("mine: loam counted", state.inventory.blocks.loam === beforeLoam + 1, state.inventory.blocks.loam);
  }

  // Place loam back on the ground.
  if (loam) {
    const before = state.inventory.blocks.loam;
    player.position.set(loam.x + 2.5, loam.y + 1, loam.z + 0.5);
    player.lookAt({ x: loam.x + 0.5, y: loam.y + 0.6, z: loam.z + 0.5 });
    state.slot = 0;
    actions.placeOnce();
    await wait(120);
    check("place: block placed", world.get(loam.x, loam.y, loam.z) === 1, world.get(loam.x, loam.y, loam.z));
    check("place: count spent", state.inventory.blocks.loam === before - 1, state.inventory.blocks.loam);
  }

  // Plant a cloudseed on clean loam near the plot, then water it.
  state.seeds.cloud = 4;
  state.slot = 0;
  const plot = { x: 6, z: 9 };
  const py = world.topAt(plot.x, plot.z);
  world.set(plot.x, py, plot.z, 1);
  for (let y = py + 1; y <= py + 3; y += 1) world.set(plot.x, y, plot.z, 0);
  player.position.set(plot.x + 2.4, py + 1, plot.z + 0.5);
  player.lookAt({ x: plot.x + 0.5, y: py + 1.0, z: plot.z + 0.5 });
  player.update(0.016, { down: () => false }, true);
  check("aim: loam top targeted", player.target?.id === 1 && player.target?.normal?.[1] === 1, JSON.stringify(player.target));
  actions.plantOrFeed();
  await wait(100);
  const plant = growth.plants[0];
  check("plant: seed became a sprout", Boolean(plant), growth.plants.length);
  check("plant: seed spent", state.seeds.cloud === 3, state.seeds.cloud);
  if (plant) {
    const dewBefore = state.dew;
    player.position.set(plot.x + 2.0, py + 1, plot.z + 0.5);
    player.lookAt({ x: plot.x + 0.5, y: plant.y + 0.6, z: plot.z + 0.5 });
    actions.water();
    await wait(100);
    check("water: dew spent", state.dew === dewBefore - 1, state.dew);
    check("water: plant watered", plant.watered === true, plant.watered);
    actions.tick(20);
    await wait(120);
    check("growth: ripe blocks appear", growth.plants.length === 0 && world.get(plot.x, plot.z ? py + 1 : py, plot.z) !== 0, growth.plants.length);
  }

  // Heartseed: plant then feed eight spores.
  state.spores = 12;
  player.position.set(2.5, 1, 2.5);
  player.lookAt({ x: 0.5, y: 2, z: 0.5 });
  actions.plantOrFeed();
  await wait(100);
  check("heart: seed planted", growth.heart.planted === true, growth.heart.planted);
  actions.plantOrFeed();
  await wait(120);
  check("heart: bloomed", growth.heart.bloomed === true, growth.heart.bloomed);
  check("heart: eight spores consumed", state.spores === 4, state.spores);
  actions.tick(2.2);
  check("win: result mode", state.mode === "win", state.mode);

  // Restart, then fall into the void.
  actions.resetRun();
  await wait(250);
  check("restart: fresh run", state.mode === "play" && state.spores === 0 && state.lives === 3, state.mode + " spores=" + state.spores + " lives=" + state.lives);
  player.position.y = -40;
  actions.tick(0.2);
  const lostLife = state.lives;
  actions.tick(1.4);
  check("fall: life lost and respawned", state.lives === 2 && player.position.y > -2, state.lives + " y=" + player.position.y.toFixed(1) + " afterTick=" + lostLife);

  // Dusk.
  state.timeLeft = 0.05;
  actions.tick(0.3);
  check("dusk: wither screen", state.mode === "lose", state.mode);

  return out;
})()`;

const result = await send("Runtime.evaluate", { expression: script, awaitPromise: true, returnByValue: true });
const rows = result.result?.value ?? [];
for (const row of rows) console.log(`${row.ok ? "PASS" : "FAIL"}  ${row.name}  ${row.detail ?? ""}`);
console.log(JSON.stringify({ failures: rows.filter((r) => !r.ok).length, pageErrors: errors }, null, 2));
ws.close();
