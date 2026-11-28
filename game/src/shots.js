// Deterministic screenshot scenes behind ?shot=title|play|build|win&seed=N.
// Each scene sets up real game state, then parks a camera for the capture tool.

import * as THREE from 'three';
import { CONFIG } from './config.js';

function topOf(world, x, z) {
  const top = world.topAt(x, z);
  return top === null ? 12 : top;
}

function grow(game, kind, x, z, ratio) {
  const y = topOf(game.world, x, z) + 1;
  const p = game.growth.plant(kind, x, y, z);
  if (!p) return p;
  p.t = p.total * ratio;
  p.stage = ratio >= 0.67 ? 2 : ratio >= 0.34 ? 1 : 0;
  game.growth.buildStage(p);
  return p;
}

function buildBridge(game) {
  const { world } = game;
  // A grown cloudwood walkway from Dawnhollow's east rim to Mistrest's west rim.
  const start = { x: 22, z: 1 };
  const end = { x: 34, z: 8 };
  const startY = topOf(world, start.x - 1, start.z) + 1;
  const endY = topOf(world, end.x + 1, end.z) + 1;
  const steps = 18;
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const x = Math.round(start.x + (end.x - start.x) * t);
    const z = Math.round(start.z + (end.z - start.z) * t);
    const y = Math.round(startY + (endY - startY) * t);
    for (let w = -1; w <= 0; w += 1) {
      world.set(x, y, z + w, 5);
      if (i % 3 === 0) world.set(x, y - 1, z + w, 5);
    }
    if (i % 4 === 0) {
      world.set(x, y - 2, z, 6);
    }
  }
  game.blocksPlaced += steps * 2;
  game.voxels.rebuild(world);
}

function statsFor(game) {
  return game.statsHtml();
}

export function applyShot(game, mode) {
  game.shotMode = mode;
  game.ui.setLoading(true);
  game.input.enabled = false;
  game.voxels.highlight.visible = false;
  game.ui.hint('');

  if (mode === 'title') {
    game.state = 'title';
    game.ui.showTitle();
    game.ui.hideAll();
    game.ui.showTitle();
    game.shotPose = {
      position: new THREE.Vector3(30, 30, 42),
      target: new THREE.Vector3(10, 12, 0),
    };
    return;
  }

  game.state = 'playing';
  game.ui.showPlaying();
  game.ui.hidePause();
  // review screenshots read cleaner without the corner controls
  for (const id of ['pause-btn', 'mute-btn']) {
    const el = document.getElementById(id);
    if (el) el.style.display = 'none';
  }

  if (mode === 'play') {
    // A raised seedbed on Dawnhollow's south rim, with all three growth stages
    // in a readable row against the sky instead of tangled in a tree canopy.
    game.sky.dusk = 0;
    const bedY = topOf(game.world, 0, 13) + 1;
    for (let x = -4; x <= 4; x += 1) {
      for (let z = 12; z <= 15; z += 1) {
        game.world.set(x, bedY, z, 1);
        for (let y = bedY + 1; y <= bedY + 7; y += 1) game.world.set(x, y, z, 0);
      }
    }
    const bedPlant = (kind, x, z, ratio) => {
      const p = game.growth.plant(kind, x, bedY + 1, z);
      if (!p) return;
      p.t = p.total * ratio;
      p.stage = ratio >= 0.67 ? 2 : ratio >= 0.34 ? 1 : 0;
      game.growth.buildStage(p);
    };
    bedPlant('loam', -1, 14, 0.2);
    bedPlant('glowcap', 1, 14, 0.5);
    bedPlant('cloudwood', -3, 14, 0.95);
    bedPlant('leafbloom', 2, 14, 0.85);
    bedPlant('bloomstone', 0, 15, 0.8);
    bedPlant('cloudwood', 0, 13, 0.45);
    game.inventory.loam += 9;
    game.inventory.cloudwood += 14;
    game.seeds.cloudwood += 2;
    game.sunspores = 5;
    game.heartPlanted = true;
    game.heartFed = 2;
    game.blocksPlaced += 18;
    game.player.position.set(1.5, bedY + 2, 19);
    game.player.yaw = 0.0;
    game.player.pitch = -0.2;
    game.player.syncCamera(0);
    game.shotPose = {
      position: new THREE.Vector3(0.5, bedY + 2.4, 19.6),
      target: new THREE.Vector3(0, bedY + 1.5, 14.4),
    };
    game.voxels.rebuild(game.world);
    game.ui.toast('Water a seedling with Q to halve its growth time', 4000);
    game.ui.setSpores(game.sunspores);
    game.ui.setHeart(true, game.heartFed);
    game.ui.setDew(4);
    game.ui.setHotbar(game.selected, game.inventory, game.seeds);
    game.ui.setGoal('Grow the Heart Tree before dusk');
    game.ui.setTimer(258, CONFIG.dayLength);
    game.ui.setLives(3);
    game.elapsed = 60;
    game.timeLeft = 258;
    return;
  }

  if (mode === 'build') {
    buildBridge(game);
    // a few seedlings tended along the near rim
    grow(game, 'cloudwood', 17, 4, 0.8);
    grow(game, 'leafbloom', 19, -2, 0.4);
    game.sunspores = 7;
    game.heartPlanted = true;
    game.heartFed = 3;
    game.blocksPlaced += 14;
    game.lives = 3;
    game.timeLeft = 214;
    game.elapsed = CONFIG.dayLength - game.timeLeft;
    game.player.position.set(20, topOf(game.world, 20, 2) + 2, 2);
    game.player.yaw = -1.25;
    game.player.pitch = -0.12;
    game.player.syncCamera(0);
    game.shotPose = {
      position: new THREE.Vector3(27, topOf(game.world, 21, 1) + 9.5, -17),
      target: new THREE.Vector3(28, topOf(game.world, 21, 1) + 1.5, 5),
    };
    game.voxels.rebuild(game.world);
    game.ui.setSpores(game.sunspores);
    game.ui.setHeart(true, game.heartFed);
    game.ui.setDew(3);
    game.ui.setHotbar(game.selected, game.inventory, game.seeds);
    game.ui.setGoal('Bridge east to the heartstone on Emberheart');
    game.ui.setTimer(game.timeLeft, CONFIG.dayLength);
    game.ui.setLives(3);
    return;
  }

  if (mode === 'win') {
    const h = game.world.heart;
    game.sunspores = CONFIG.sunsporeTotal;
    game.heartPlanted = true;
    game.heartFed = CONFIG.heartFeed;
    game.lives = 2;
    game.timeLeft = 52;
    game.elapsed = CONFIG.dayLength - game.timeLeft;
    game.blocksPlaced = 63;
    game.harvests = 7;
    game.buildHeartTree(true);
    game.shake = 0;
    if (h) {
      game.player.position.set(h.x + 4, h.y - 0.5, h.z + 5);
      game.player.yaw = Math.atan2(-(h.x - (h.x + 4)), -(h.z - (h.z + 5)));
      game.player.pitch = 0.1;
      game.player.syncCamera(0);
      game.shotPose = {
        position: new THREE.Vector3(h.x + 9, h.y + 5.2, h.z + 14),
        target: new THREE.Vector3(h.x, h.y + 5.5, h.z),
      };
      game.particles.spawn(h.x + 0.5, h.y + 6.5, h.z + 0.5, 0xffb7dd, {
        count: 55, speed: 2.5, up: 2, life: 3, spread: 3,
      });
    }
    game.voxels.syncSpores(game.world, 0);
    game.refreshHud();
    game.state = 'won';
    game.ui.showWin(statsFor(game));
    game.sky.dusk = 0.9;
    game.ui.hint('');
    for (const id of ['crosshair', 'pause-btn', 'mute-btn']) {
      const el = document.getElementById(id);
      if (el) el.style.display = 'none';
    }
    return;
  }

  // Unknown shot: fall back to a playing view.
  game.shotPose = {
    position: new THREE.Vector3(8, 20, 18),
    target: new THREE.Vector3(0, 12, 0),
  };
}
