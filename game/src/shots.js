import * as THREE from '../vendor/three.min.js';
import { BLOCK } from './config.js';

export function stageShot(name, game) {
  const G = game;
  if (name === 'title') {
    G.resetGame();
    G.setMode('title');
    G.ui.showTitle();
    return;
  }
  G.resetGame();
  G.startGame();
  if (name === 'play') {
    G.growth.plantSeed(-18, 1, -1);
    G.growth.plantSeed(-17, 1, 0);
    G.growth.plantSeed(-19, 1, 1);
    G.growth.waterNearest(-20, 3, 0);
    G.growth.waterNearest(-20, 3, 0);
    G.growth.waterNearest(-20, 3, 0);
    G.growth.update(8);
    G.sky.time = 60;
    G.sky.apply();
    G.rebuildBlocks();
    // camera: above home island looking down
    G.player.pos.set(-18, 6, 4);
    G.player.yaw = 0.4;
    G.player.pitch = -0.55;
    G.player.camera.position.set(-18, 7.6, 4);
    G.player.camera.rotation.order = 'YXZ';
    G.player.camera.rotation.y = G.player.yaw;
    G.player.camera.rotation.x = G.player.pitch;
  } else if (name === 'build') {
    for (let x = -13; x <= -7; x++) {
      G.world.set(x, 1, 0, 5);
      G.world.set(x, 1, 1, 5);
    }
    G.rebuildBlocks();
    G.player.pos.set(-10, 6, 6);
    G.player.yaw = -0.3;
    G.player.pitch = -0.6;
    G.player.camera.position.set(-10, 7.6, 6);
    G.player.camera.rotation.order = 'YXZ';
    G.player.camera.rotation.y = G.player.yaw;
    G.player.camera.rotation.x = G.player.pitch;
  } else if (name === 'win') {
    G.growth.sunspores = 8;
    G.growth.plantHeartseed();
    G.growth.feedHeartseed(8);
    // ensure full scale
    if (G.growth.heartseed.mesh) G.growth.heartseed.mesh.scale.setScalar(1.8);
    G.sky.time = 60;
    G.sky.apply();
    G.rebuildBlocks();
    G.setMode('win');
    G.ui.showOverlay('Heart Tree Blooms!', 'You grew the Heart Tree before dusk.');
    const ov = document.getElementById('overlay');
    if (ov) ov.style.background = 'rgba(0,0,0,0.45)';
    G.player.pos.set(-4, 6, 4);
    G.player.yaw = 0.5;
    G.player.pitch = -0.5;
    G.player.camera.position.set(-4, 7.6, 4);
    G.player.camera.rotation.order = 'YXZ';
    G.player.camera.rotation.y = G.player.yaw;
    G.player.camera.rotation.x = G.player.pitch;
  }
}
