// Deterministic screenshot scenes: ?shot=title|play|build|win&seed=N.
// Each one stages real game state and lets the normal renderer paint it, then sets
// window.__shotReady. Nothing here is a separate mock-up — it is the game itself.
import { B } from "./blocks.js";
import { DAY_SECONDS, SPORES_GOAL } from "./config.js";

function ground(world, x, z) {
  const y = world.surfaceAt(Math.round(x), Math.round(z));
  return y === null ? 1 : y;
}

function placeCamera(player, camera, feet, target) {
  player.position.set(feet.x, feet.y, feet.z);
  player.frozen = true;
  player.lookAt(target);
  player.update(0.016, { down: () => false }, false);
  player.highlight.visible = false;
  player.ghost.visible = false;
  camera.updateProjectionMatrix();
}

// A tended plot with all three visible growth stages plus their grown results.
function seedbed(world, growth) {
  // Clear the plot of scattered boulders and level its surface to loam.
  for (let x = 3; x <= 13; x += 1) {
    for (let z = 8; z <= 16; z += 1) {
      const top = world.topAt(x, z);
      if (top === null) continue;
      for (let y = top + 1; y <= top + 4; y += 1) world.set(x, y, z, 0);
      if (world.get(x, top, z) !== B.SKYSTONE) world.set(x, top, z, B.LOAM);
    }
  }

  const spots = [
    { kind: "cloud", x: 5, z: 11, t: 2.5 },
    { kind: "bloom", x: 8, z: 11, t: 8 },
    { kind: "cloud", x: 11, z: 11, t: 14 },
  ];
  for (const spot of spots) {
    const sy = ground(world, spot.x, spot.z);
    growth.spawnPlant(spot.kind, spot.x, sy, spot.z, spot.t);
  }

  const bx = 11;
  const bz = 14;
  const by = ground(world, bx, bz);
  world.set(bx, by, bz, B.BLOOMSTONE);
  world.set(bx + 1, by, bz, B.GLOWCAP);
  world.set(bx, by, bz + 1, B.GLOWCAP);
  world.set(bx - 1, by, bz + 1, B.BLOOMSTONE);

  const ty = ground(world, 14, 3);
  world.growTree(14, ty, 3, 3);
  const ty2 = ground(world, 2, 5);
  world.growTree(2, ty2, 5, 2);
  world.rebuild();
}

function hud(state, overrides = {}) {
  return {
    spores: state.spores,
    seeds: state.seeds,
    dew: state.dew,
    lives: state.lives,
    timeLeft: state.timeLeft,
    dayLength: DAY_SECONDS,
    inventory: state.inventory,
    slot: state.slot,
    seedKind: state.seedKind,
    heartPlanted: false,
    heartBloomed: false,
    prompt: "E  plant cloudseed  ·  Q  water",
    growHint: true,
    ...overrides,
  };
}

export function stageShot(name, ctx) {
  const { camera, world, sky, player, growth, ui, state, seed, particles } = ctx;
  state.mode = "play";
  state.timeLeft = 248;
  state.spores = 7;
  state.dew = 3;
  state.seeds = { cloud: 2, bloom: 1 };
  state.inventory.blocks = { loam: 9, cloudwood: 6, bloomstone: 4, mossrock: 11, skystone: 5 };
  state.lives = 3;
  state.mined = 17;
  state.grown = 3;
  state.seedKind = "cloud";
  state.slot = 1;

  if (name === "title") {
    world.growTree(-9, ground(world, -9, 9), 9, 4);
    world.growTree(14, ground(world, 14, -7), -7, 3);
    world.rebuild();
    camera.position.set(38, 26, 44);
    camera.lookAt(-6, 0.5, 8);
    sky.update(0.9, 0.016);
    particles.update(0.016);
    ui.showTitle(seed, () => {});
    return { dayRatio: 0.9 };
  }

  if (name === "play") {
    seedbed(world, growth);
    growth.spawnPlant("bloom", 12, ground(world, 12, 12), 12, 6);
    world.rebuild();
    const feet = { x: 8.2, y: ground(world, 8, 16), z: 16.1 };
    placeCamera(player, camera, feet, { x: 8.2, y: feet.y + 1.0, z: 10.6 });
    sky.update(0.78, 0.016);
    particles.update(0.016);
    ui.setHudVisible(true);
    ui.clearScreen();
    ui.update(hud(state));
    return { dayRatio: 0.78 };
  }

  if (name === "build") {
    seedbed(world, growth);
    const z = 5;
    for (let i = 0; i < 11; i += 1) {
      world.set(23 + i, 1, z, B.CLOUDWOOD);
      world.set(23 + i, 1, z + 1, B.CLOUDWOOD);
    }
    world.set(26, 2, z + 1, B.BLOOMSTONE);
    world.set(29, 2, z, B.MOSSROCK);
    world.set(31, 2, z + 1, B.CLOUDWOOD);
    world.set(33, 2, z, B.LEAFBLOOM);
    world.rebuild();
    const feet = { x: 20.5, y: 3.4, z: 10.8 };
    placeCamera(player, camera, feet, { x: 36.5, y: 2.0, z: 5.4 });
    sky.update(0.62, 0.016);
    particles.update(0.016);
    ui.setHudVisible(true);
    ui.clearScreen();
    ui.update(hud(state, {
      spores: 9,
      dew: 2,
      lives: 2,
      timeLeft: 171,
      seeds: { cloud: 1, bloom: 2 },
      inventory: { blocks: { loam: 7, cloudwood: 3, bloomstone: 2, mossrock: 6, skystone: 3 } },
      prompt: "Right click to lay cloudwood — bridge the gap to Fernstep",
      growHint: false,
    }));
    return { dayRatio: 0.62 };
  }

  // Win scene: Heart Tree in full bloom, golden dusk, result card over the view.
  growth.demoHeart(true);
  growth.spawnPlant("bloom", 9, ground(world, 9, 8), 8, 14);
  growth.spawnPlant("cloud", 12, ground(world, 12, 4), 4, 3);
  world.rebuild();
  state.timeLeft = 96;
  state.spores = SPORES_GOAL;
  state.mined = 42;
  state.grown = 9;
  sky.update(0.56, 0.016);
  particles.update(0.016);
  camera.position.set(10.6, 6.1, 13.6);
  camera.lookAt(3.9, 9.1, 1.2);
  ui.setHudVisible(false);
  ui.showResult("win", {
    stats: { timeLeft: 96, mined: 42, grown: 9, spores: 12, lives: 3 },
    onRestart: () => {},
  });
  return { dayRatio: 0.56 };
}
