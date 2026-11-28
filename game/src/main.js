// Verdant Drift — boot and the one loop. A run is seven minutes of daylight on three
// drifting islands: mine a little, plant a lot, bridge the gaps, and grow the Heart
// Tree before dusk. All simulation runs in fixed 1/60 s steps.
import * as THREE from "three";
import { AudioDeck } from "./audio.js";
import { B, BLOCKS, BLOCK_BY_KEY } from "./blocks.js";
import {
  DAY_SECONDS, DEFAULT_SEED, HOTBAR, MAX_LIVES, SPAWN, SPORES_GOAL, SPORES_TO_FEED, START_DEW,
} from "./config.js";
import { Growth } from "./growth.js";
import { createInput } from "./input.js";
import { Particles } from "./particles.js";
import { Player } from "./player.js";
import { Sky } from "./sky.js";
import { UI } from "./ui.js";
import { World } from "./world.js";
import { stageShot } from "./shots.js";

const STEP = 1 / 60;
const params = new URLSearchParams(window.location.search);
const shotName = params.get("shot");
const seedParam = Number.parseInt(params.get("seed") ?? "", 10);
const seed = Number.isInteger(seedParam) ? seedParam : DEFAULT_SEED;

const canvas = document.getElementById("view");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.06;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.08, 480);
camera.rotation.order = "YXZ";

const sky = new Sky(scene, seed);
const world = new World(scene, seed);
const particles = new Particles(scene, seed);
const audio = new AudioDeck();

const state = {
  mode: "title",
  timeLeft: DAY_SECONDS,
  spores: 0,
  dew: START_DEW,
  lives: MAX_LIVES,
  inventory: { blocks: { loam: 12, cloudwood: 4, bloomstone: 3, mossrock: 8, skystone: 4 } },
  seeds: { cloud: 2, bloom: 2 },
  slot: 0,
  seedKind: "cloud",
  mined: 0,
  grown: 0,
  respawnIn: 0,
  winIn: 0,
  breakCooldown: 0,
  placeCooldown: 0,
  hudT: 0,
  warned: 60,
  titleTime: 0,
};

const spawnX = Math.round(SPAWN.x);
const spawnZ = Math.round(SPAWN.z);
const spawnY = world.surfaceAt(spawnX, spawnZ) ?? 1;

const player = new Player(scene, camera, world, { x: SPAWN.x, y: spawnY, z: SPAWN.z });
player.lookAt({ x: 0.5, y: spawnY + 2, z: 0.5 });

const ui = new UI(document.getElementById("hud"), document.getElementById("screens"), document.getElementById("fade"));

const growth = new Growth(scene, world, audio, particles, {
  onStage(plant, stage) {
    if (stage === 1) ui.toast(`Your ${plant.kind}seed has taken root — sapling stage`, "");
  },
  onMature(plant) {
    state.grown += 1;
    if (plant.kind === "cloud") ui.toast("Cloudseed grown: cloudwood and leafbloom ready to harvest", "gold");
    else ui.toast("Bloomseed opened: glowcaps and bloomstone are ready", "gold");
  },
});

const input = createInput(canvas);
let runningShot = Boolean(shotName);
let winShown = false;
let pausedFromLock = false;

function setMuted(muted) {
  audio.setMuted(muted);
  ui.toast(muted ? "Sound muted (M)" : "Sound on (M)", "");
}

function toggleMute() {
  setMuted(!audio.muted);
}

function resetRun() {
  world.reset();
  growth.reset();
  particles.pool.length = 0;
  state.mode = "play";
  state.timeLeft = DAY_SECONDS;
  state.spores = 0;
  state.dew = START_DEW;
  state.lives = MAX_LIVES;
  state.inventory.blocks = { loam: 12, cloudwood: 4, bloomstone: 3, mossrock: 8, skystone: 4 };
  state.seeds = { cloud: 2, bloom: 2 };
  state.slot = 0;
  state.seedKind = "cloud";
  state.mined = 0;
  state.grown = 0;
  state.respawnIn = 0;
  state.winIn = 0;
  state.breakCooldown = 0;
  state.placeCooldown = 0;
  state.warned = 60;
  winShown = false;

  const y = world.surfaceAt(spawnX, spawnZ) ?? 1;
  player.setSpawn(SPAWN.x, y, SPAWN.z);
  player.reset();
  player.frozen = false;
  player.lookAt({ x: 0.5, y: y + 2, z: 0.5 });

  ui.clearScreen();
  ui.clearToast();
  ui.fade(false);
  ui.setHudVisible(true);
  audio.setDusk(1);
}

function startFromTitle() {
  audio.unlock();
  ui.clearScreen();
  resetRun();
  input.requestLock();
  ui.toast("Plant seeds on loam — every block you build comes from a seed", "gold");
}

function pauseGame() {
  if (state.mode !== "play") return;
  state.mode = "paused";
  player.frozen = true;
  if (document.pointerLockElement) document.exitPointerLock();
  ui.showPause(resumeGame);
}

function resumeGame() {
  if (state.mode !== "paused") return;
  state.mode = "play";
  player.frozen = false;
  ui.clearScreen();
  input.requestLock();
}

function finishWin() {
  if (winShown) return;
  winShown = true;
  state.mode = "win";
  player.frozen = true;
  ui.setHudVisible(false);
  ui.showResult("win", { stats: statsLine(), onRestart: resetRun });
  if (document.pointerLockElement) document.exitPointerLock();
}

function loseRun(reason) {
  if (state.mode === "win" || state.mode === "lose") return;
  state.mode = "lose";
  state.winIn = 0;
  player.frozen = true;
  audio.lose();
  ui.fade(false);
  ui.setHudVisible(false);
  ui.showResult("lose", { reason, stats: statsLine(), onRestart: resetRun });
  if (document.pointerLockElement) document.exitPointerLock();
}

function statsLine() {
  return {
    timeLeft: state.timeLeft,
    mined: state.mined,
    grown: state.grown,
    spores: state.spores,
    lives: state.lives,
  };
}

function addItem(key, count = 1) {
  state.inventory.blocks[key] = (state.inventory.blocks[key] ?? 0) + count;
}

function addSpore(count = 1) {
  state.spores += count;
  audio.spore();
  ui.toast(`+${count} sunspore${count > 1 ? "s" : ""}  (${Math.min(state.spores, SPORES_GOAL)}/${SPORES_GOAL})`, "spore");
}

function applyBonus(def) {
  const bonus = def.bonus ?? {};
  if (bonus.spore) addSpore(bonus.spore);
  if (bonus.dew) {
    state.dew += bonus.dew;
    ui.toast(`+${bonus.dew} dew — Q waters a sapling`, "");
  }
  if (bonus.seed && Math.random() < bonus.chance) {
    state.seeds[bonus.seed] += 1;
    ui.toast(`Found a ${bonus.seed}seed`, "gold");
  }
}

function breakOnce() {
  if (state.mode !== "play" || player.frozen) return;
  const hit = player.breakTarget();
  if (!hit) return;
  if (hit.protected) {
    audio.dig("heartwood");
    ui.toast("Heartwood is bound to the Heart Tree — it cannot be broken", "bad");
    return;
  }
  const def = BLOCKS[hit.id];
  if (!def) return;
  state.mined += 1;
  if (def.drop) addItem(def.drop.item, def.drop.count);
  applyBonus(def);
  audio.dig(def.key);
  particles.emit({
    kind: "burst",
    x: hit.x + 0.5,
    y: hit.y + 0.5,
    z: hit.z + 0.5,
    color: def.spark,
    count: 14,
    spread: 0.55,
    rise: 2.2,
  });
  world.refresh();
}

function placeOnce() {
  if (state.mode !== "play" || player.frozen) return;
  const key = HOTBAR[state.slot];
  const def = BLOCK_BY_KEY[key];
  const have = state.inventory.blocks[key] ?? 0;
  if (have <= 0) {
    ui.toast(`No ${def.label.toLowerCase()} left — plant a seed and grow more`, "bad");
    return;
  }
  const placed = player.placeTarget(def.id);
  if (!placed) return;
  state.inventory.blocks[key] = have - 1;
  audio.place();
  particles.emit({
    kind: "spark",
    x: placed.x + 0.5,
    y: placed.y + 0.3,
    z: placed.z + 0.5,
    color: def.spark,
    count: 5,
    spread: 0.35,
    rise: 1.2,
  });
  world.refresh();
}

function plantOrFeed() {
  if (state.mode !== "play" || player.frozen) return;
  const eye = player.eyePosition();
  if (growth.nearHeart(eye)) {
    if (!growth.heart.planted) {
      growth.plantHeart();
      ui.toast("Heartseed planted at the heartstone — feed it 8 sunspores", "gold");
      return;
    }
    if (!growth.heart.bloomed) {
      if (state.spores >= SPORES_TO_FEED) {
        state.spores -= SPORES_TO_FEED;
        growth.bloomHeart();
        state.mode = "bloom";
        state.winIn = 1.9;
        player.frozen = true;
        ui.toast("The Heartseed drinks the sunspores…", "gold");
      } else {
        ui.toast(`The Heartseed needs ${SPORES_TO_FEED - state.spores} more sunspores`, "bad");
      }
    }
    return;
  }

  const kind = state.seedKind;
  if ((state.seeds[kind] ?? 0) <= 0) {
    ui.toast(`No ${kind}seeds left — mine bloomstone or loam for more`, "bad");
    return;
  }
  const res = growth.plantAt(player.target, kind);
  if (!res.ok) {
    ui.toast(res.reason, "bad");
    return;
  }
  state.seeds[kind] -= 1;
  audio.plant();
  ui.toast(`${kind === "cloud" ? "Cloud" : "Bloom"}seed planted — E again won't help; Q waters it`, "");
}

function water() {
  if (state.mode !== "play" || player.frozen) return;
  if (state.dew <= 0) {
    ui.toast("No dew left — harvest glowcaps for more", "bad");
    return;
  }
  const plant = growth.waterAt(player.eyePosition(), player.aimDirection());
  if (!plant) {
    ui.toast("Aim at a growing seed (within 5 blocks) to water it", "bad");
    return;
  }
  state.dew -= 1;
  audio.water();
  ui.toast("Watered: the rest of its growth is halved", "spore");
}

function handlePresses() {
  for (const code of input.takePresses()) {
    if (code === "KeyM") {
      toggleMute();
      continue;
    }
    if (code === "KeyR") {
      resetRun();
      input.requestLock();
      continue;
    }
    if (code === "Escape") {
      if (state.mode === "play") pauseGame();
      else if (state.mode === "paused") resumeGame();
      continue;
    }
    if (state.mode !== "play") continue;
    if (code.startsWith("Digit")) {
      const n = Number(code.slice(5));
      if (n >= 1 && n <= HOTBAR.length) state.slot = n - 1;
    } else if (code === "KeyE") plantOrFeed();
    else if (code === "KeyQ") water();
    else if (code === "KeyF") {
      state.seedKind = state.seedKind === "cloud" ? "bloom" : "cloud";
      ui.toast(`Planting ${state.seedKind}seeds`, "");
    }
  }
  const wheel = input.takeWheel();
  if (wheel !== 0 && state.mode === "play") {
    state.slot = (state.slot + wheel + HOTBAR.length) % HOTBAR.length;
  }
}

function promptFor() {
  const eye = player.eyePosition();
  if (growth.nearHeart(eye)) return growth.heartPrompt(eye);
  if (player.target) {
    const hit = player.target;
    if (hit.id === B.LOAM && (state.seeds[state.seedKind] ?? 0) > 0) {
      return `E  plant ${state.seedKind}seed  ·  Q  water`;
    }
    if (hit.id === B.GLOWCAP) return "Left click — crack the glowcap for a sunspore + dew";
  }
  if (state.dew > 0) {
    const near = growth.plants.some((p) => !p.done && !p.watered && Math.hypot(p.x + 0.5 - eye.x, p.z + 0.5 - eye.z) < 4.5);
    if (near) return "Q  water this seedbed with dew";
  }
  return null;
}

function updateHud(force = false) {
  state.hudT += STEP;
  if (!force && state.hudT < 0.1) return;
  state.hudT = 0;
  const prompt = promptFor();
  ui.update({
    spores: state.spores,
    seeds: state.seeds,
    dew: state.dew,
    lives: state.lives,
    timeLeft: state.timeLeft,
    dayLength: DAY_SECONDS,
    inventory: state.inventory,
    slot: state.slot,
    seedKind: state.seedKind,
    heartPlanted: growth.heart.planted,
    heartBloomed: growth.heart.bloomed,
    prompt,
    growHint: Boolean(prompt && (prompt.startsWith("E") || prompt.startsWith("Q"))),
  });
}

function update(dt) {
  state.breakCooldown = Math.max(0, state.breakCooldown - dt);
  state.placeCooldown = Math.max(0, state.placeCooldown - dt);

  if (state.mode === "title") {
    state.titleTime += dt;
    const t = state.titleTime * 0.09;
    camera.position.set(Math.sin(t) * 33, 19 + Math.sin(t * 1.7) * 1.4, Math.cos(t) * 30);
    camera.lookAt(0, 3.2, 2);
    sky.update(0.82, dt);
    particles.update(dt);
    return;
  }

  if (state.mode === "paused" || state.mode === "win" || state.mode === "lose") {
    sky.update(state.timeLeft / DAY_SECONDS, 0);
    particles.update(0);
    return;
  }

  if (state.mode === "play") {
    if (state.respawnIn > 0) {
      state.respawnIn -= dt;
      if (state.respawnIn <= 0) {
        player.reset();
        player.frozen = false;
        ui.fade(false);
        ui.toast("You wake at camp, a life lighter", "bad");
      }
    } else if (!player.frozen) {
      state.timeLeft -= dt;
      player.update(dt, input, true);
      growth.update(dt, true);
      world.refresh();

      if (input.left && state.breakCooldown <= 0) {
        breakOnce();
        state.breakCooldown = 0.24;
      }
      if (input.right && state.placeCooldown <= 0) {
        placeOnce();
        state.placeCooldown = 0.3;
      }

      if (player.position.y < -27) {
        state.lives -= 1;
        audio.fall();
        ui.shake();
        ui.fade(true);
        if (state.lives <= 0) {
          window.setTimeout(() => loseRun("Swallowed by the drift"), 320);
          player.frozen = true;
        } else {
          state.respawnIn = 0.95;
          player.frozen = true;
        }
      }

      if (state.timeLeft <= 0) {
        state.timeLeft = 0;
        loseRun("Dusk swallowed the islands");
      } else if (state.timeLeft < state.warned) {
        if (state.warned > 30 && state.timeLeft < 60) {
          state.warned = 30;
          audio.heartbeat();
          ui.toast("A minute of light left — feed the Heartseed", "bad");
        } else if (state.timeLeft < 30) {
          state.warned = 0;
        }
      }
    }
  } else if (state.mode === "bloom") {
    state.winIn -= dt;
    player.update(dt, input, false);
    growth.update(dt, true);
    world.refresh();
    if (state.winIn <= 0) finishWin();
  }

  const ratio = state.timeLeft / DAY_SECONDS;
  sky.update(ratio, dt);
  audio.setDusk(ratio);
  particles.update(dt);
  particles.setDusk(ratio);
  updateHud();
}

function render() {
  renderer.render(scene, camera);
}

function resize() {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
}
window.addEventListener("resize", resize);

canvas.addEventListener("mousedown", () => {
  if (runningShot) return;
  if (state.mode === "play" && !input.isLocked()) input.requestLock();
});

input.onLockChange((locked) => {
  if (locked || runningShot) return;
  if (state.mode === "play" && !player.frozen) pauseGame();
});

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min((now - frame.last) / 1000 || 0, 0.1);
  frame.last = now;
  handlePresses();
  if (state.mode === "play" && input.isLocked()) {
    const mouse = input.consumeMouse();
    if (mouse.dx || mouse.dy) player.addLook(mouse.dx, mouse.dy);
  } else {
    input.consumeMouse();
  }
  update(dt);
  render();
}
frame.last = performance.now();

const debugActions = {
  startGame: startFromTitle,
  resetRun,
  breakOnce,
  placeOnce,
  plantOrFeed,
  water,
  pauseGame,
  resumeGame,
  tick(seconds) {
    const steps = Math.max(1, Math.ceil(seconds / STEP));
    for (let i = 0; i < steps; i += 1) update(STEP);
  },
};

function boot() {
  if (shotName) {
    runningShot = true;
    ui.setHudVisible(false);
    ui.clearScreen();
    const shot = stageShot(shotName, {
      THREE, scene, camera, renderer, world, sky, player, growth, particles, ui, state, seed,
    }) ?? {};
    let painted = 0;
    function shotFrame() {
      painted += 1;
      sky.update(shot.dayRatio ?? 0.8, 0.016);
      particles.update(0.016);
      renderer.render(scene, camera);
      if (painted >= 3) {
        window.__shotReady = true;
        return;
      }
      requestAnimationFrame(shotFrame);
    }
    requestAnimationFrame(shotFrame);
    window.__verdant = { world, player, growth, state, scene, renderer, camera, seed, shot: shotName, actions: debugActions };
    return;
  }

  ui.showTitle(seed, startFromTitle);
  ui.setHudVisible(false);
  window.__verdant = { world, player, growth, state, scene, renderer, camera, seed, actions: debugActions };
  requestAnimationFrame(frame);
}

boot();
