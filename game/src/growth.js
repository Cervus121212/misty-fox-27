import * as THREE from '../vendor/three.min.js';
import { BLOCK } from './config.js';

export class Growth {
  constructor(world, scene, audio, particles) {
    this.world = world;
    this.scene = scene;
    this.audio = audio;
    this.particles = particles;
    this.seeds = 5;
    this.spores = 0;
    this.sunspores = 0;
    this.plants = []; // {x,y,z, stage, t, max, watered, mesh}
    this.heartseed = { planted: false, x: world.heartstone.x, y: world.heartstone.y, z: world.heartstone.z, fed: 0, mesh: null };
  }

  plantSeed(x, y, z) {
    if (this.seeds <= 0) return false;
    if (this.world.get(x,y,z) !== 0) return false;
    if (this.world.get(x,y-1,z) === 0) return false; // need ground
    this.seeds--;
    const max = 20 + Math.random()*20;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.3,0.3,0.3), new THREE.MeshLambertMaterial({color:0x88ff88}));
    mesh.position.set(x+0.5, y+0.15, z+0.5);
    this.scene.add(mesh);
    this.plants.push({ x, y, z, stage:0, t:0, max, watered:false, mesh });
    this.audio.plant();
    this.particles.burst({x:x+0.5,y:y+0.5,z:z+0.5}, 0x88ff88, 8);
    return true;
  }

  waterNearest(px, py, pz) {
    let best = null, bestD = 4;
    for (const p of this.plants) {
      const d = Math.hypot(p.x+0.5-px, p.y+0.5-py, p.z+0.5-pz);
      if (d < bestD) { bestD = d; best = p; }
    }
    if (best && !best.watered) {
      best.watered = true;
      best.max *= 0.5;
      this.audio.water();
      this.particles.burst({x:best.x+0.5,y:best.y+0.5,z:best.z+0.5}, 0x6ae0ff, 6);
      return true;
    }
    return false;
  }

  plantHeartseed() {
    const h = this.heartseed;
    if (h.planted) return false;
    // require at heartstone air? heartstone is solid; plant on top
    const x = h.x, y = h.y+1, z = h.z;
    if (this.world.get(x,y,z) !== 0) return false;
    h.planted = true;
    h.fed = 0;
    const mesh = new THREE.Mesh(new THREE.ConeGeometry(0.5,1,6), new THREE.MeshLambertMaterial({color:0xff6ad5}));
    mesh.position.set(x+0.5, y+0.5, z+0.5);
    this.scene.add(mesh);
    h.mesh = mesh;
    this.audio.plant();
    return true;
  }

  feedHeartseed(n=1) {
    if (!this.heartseed.planted) return false;
    const amt = Math.min(n, this.sunspores);
    this.sunspores -= amt;
    this.heartseed.fed += amt;
    if (this.heartseed.mesh) {
      this.heartseed.mesh.scale.setScalar(1 + this.heartseed.fed*0.15);
    }
    this.audio.growth();
    return true;
  }

  update(dt) {
    // plants
    for (let i = this.plants.length-1; i>=0; i--) {
      const p = this.plants[i];
      p.t += dt;
      const progress = Math.min(1, p.t / p.max);
      // stage 0 sprout <0.33, 1 sapling <0.66, 2 full
      const newStage = progress < 0.33 ? 0 : (progress < 0.66 ? 1 : 2);
      if (newStage !== p.stage) {
        p.stage = newStage;
        this.audio.growth();
        this.particles.burst({x:p.x+0.5,y:p.y+0.5,z:p.z+0.5}, 0x88ff88, 6);
      }
      // scale mesh
      const s = 0.3 + progress*0.7;
      p.mesh.scale.setScalar(s);
      p.mesh.position.y = p.y + 0.15 + progress*0.5;
      if (progress >= 1) {
        // convert to block
        this.scene.remove(p.mesh);
        p.mesh.geometry.dispose(); p.mesh.material.dispose();
        this.world.set(p.x, p.y, p.z, BLOCK.CLOUDWOOD);
        this.world.rebuild();
        this.plants.splice(i,1);
      }
    }
    // heartseed growth visual
    if (this.heartseed.planted && this.heartseed.mesh) {
      const s = 1 + this.heartseed.fed*0.1;
      this.heartseed.mesh.scale.setScalar(s);
    }
  }
}
