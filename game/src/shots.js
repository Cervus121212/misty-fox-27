// Debug screenshot scenes: ?shot=title|play|build|win&seed=N
// Each one stages the real game (same world, same growth, same HUD) so the
// screenshots are genuine renders rather than mock-ups.

import { B, PLAYER, SUNSPORE_GOAL, UI } from './config.js';

/** Yaw that points the camera along a horizontal direction. */
function yawToward(dx, dz) {
  return Math.atan2(-dx, -dz);
}

function standOn(world, player, x, z, lift = 1.05) {
  const y = world.surfaceY(Math.round(x), Math.round(z));
  player.position.set(x, (y < 0 ? PLAYER.spawn.y : y + lift), z);
  player.velocity.set(0, 0, 0);
}

/** Plant a row of seedbeds at fixed growth stages so the twist is readable. */
function stageBeds(game) {
  const { world, growth } = game;
  const baseX = world.camp.x + 11;
  const baseZ = world.camp.z - 1;
  let planted = 0;
  for (let i = 0; i < 4; i += 1) {
    for (let j = 0; j < 2; j += 1) {
      const x = baseX + i * 2;
      const z = baseZ + j * 2;
      const y = world.surfaceY(x, z);
      if (y < 0) continue;
      world.set(x, y, z, B.LOAM);
      world.set(x, y + 1, z, B.AIR);
      world.set(x, y + 2, z, B.AIR);
      const plant = growth.plant(x, y, z);
      if (!plant) continue;
      const stage = (i + j) % 3;
      plant.age = stage === 0 ? plant.need * 0.18 : stage === 1 ? plant.need * 0.5 : plant.need * 0.84;
      plant.stage = stage;
      growth.rebuildStage(plant);
      if (i === 1) {
        growth.water(plant);
        plant.age = plant.need * 0.72;
        plant.stage = 2;
        growth.rebuildStage(plant);
      }
      planted += 1;
    }
  }
  return planted;
}

function buildBridge(game) {
  const { world } = game;
  const startX = world.camp.x + 18;
  const startZ = world.camp.z + 6;
  const endX = 56 - 12;
  const endZ = 28 - 8;
  const startGround = world.surfaceY(startX, startZ);
  const y = (startGround < 0 ? 25 : startGround) + 2;
  const steps = Math.max(Math.abs(endX - startX), Math.abs(endZ - startZ));
  const dx = (endX - startX) / steps;
  const dz = (endZ - startZ) / steps;
  let laid = 0;
  for (let i = 0; i <= steps; i += 1) {
    const x = Math.round(startX + dx * i);
    const z = Math.round(startZ + dz * i);
    if (world.surfaceY(x, z) > y - 1) continue; // already ground: keep walking
    for (let w = 0; w < 2; w += 1) {
      world.set(x, y - 1, z + w, B.CLOUDWOOD);
      world.set(x, y, z + w, B.AIR);
      world.set(x, y + 1, z + w, B.AIR);
      laid += 1;
    }
  }
  return { startX, startZ, dx, dz, laid, y };
}

/**
 * Stage the requested scene. Returns a label, or null for the normal game.
 * The loop keeps physics and growth frozen while a shot is on screen.
 */
export function applyShot(game, name) {
  const { world, player, ui } = game;
  game.shotMode = name;
  game.frozen = true;

  if (name === 'title') {
    standOn(world, player, world.camp.x + 1.5, world.camp.z + 15);
    player.yaw = yawToward(world.camp.x - 1.5, world.camp.z - 15);
    player.pitch = -0.12;
    ui.update(game.hudState(), 0);
    return 'title';
  }

  if (name === 'play') {
    stageBeds(game);
    standOn(world, player, world.camp.x + 4, world.camp.z + 0.5);
    player.yaw = yawToward(52, 27) + 0.12;
    player.pitch = -0.16;
    player.sunspores = 6;
    player.seeds = 4;
    player.dew = 2;
    player.inventory[B.CLOUDWOOD] = 9;
    player.planted = 8;
    player.watered = 1;
    player.mined = 14;
    player.selected = 1;
    game.sunsporesCollected = 6;
    game.timeLeft = 318;
    ui.update(game.hudState(), 0);
    return 'play';
  }

  if (name === 'build') {
    const bridge = buildBridge(game);
    const along = 6;
    player.position.set(bridge.startX + bridge.dx * along + 0.5, bridge.y + 0.05, bridge.startZ + bridge.dz * along + 1.5);
    player.velocity.set(0, 0, 0);
    player.yaw = yawToward(bridge.dx, bridge.dz);
    player.pitch = -0.07;
    player.inventory[B.CLOUDWOOD] = 6;
    player.selected = 1;
    player.sunspores = 9;
    game.sunsporesCollected = 9;
    game.timeLeft = 201;
    player.planted = 11;
    ui.update(game.hudState(), 0);
    return 'build';
  }

  if (name === 'win') {
    world.bloomHeart();
    world.heart.planted = true;
    world.heart.bloomed = true;
    world.heart.fed = 8;
    game.sunsporesCollected = SUNSPORE_GOAL;
    player.sunspores = 4;
    player.planted = 9;
    player.watered = 5;
    player.mined = 63;
    player.placed = 41;
    game.timeLeft = 260;
    const camX = world.camp.x + 12;
    const camZ = world.camp.z + 10;
    standOn(world, player, camX, camZ);
    player.yaw = yawToward(world.heart.x + 0.5 - camX, world.heart.z + 0.5 - camZ) - 0.3;
    player.pitch = 0.18;
    game.won = true;
    game.winTimer = 1;
    document.getElementById('end').classList.add('shot-win');
    ui.update(game.hudState(), 0);
    ui.showEnd('win', game.stats('win'));
    void UI.goalBloom;
    return 'win';
  }

  return null;
}
