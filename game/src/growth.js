// Seedgrowth: the twist. A seed planted on loam grows through three visible stages,
// then becomes real cloudwood the player can cut. Dew halves the time left.

import * as THREE from 'three';
import { B, GROW_SECONDS, MAX_PLANTS, PLANT_YIELD, STAGE_SPLIT, WATER_FACTOR } from './config.js';

const TAU = Math.PI * 2;

export class Growth {
  constructor(world, scene) {
    this.world = world;
    this.scene = scene;
    this.plants = [];
    this.group = new THREE.Group();
    this.group.name = 'seedbeds';
    scene.add(this.group);
    this.materials = world.growthMaterials;
    this.time = 0;
  }

  /** Can a seed go here? Loam below, open air above. */
  isSeedbed(x, y, z) {
    return this.world.get(x, y, z) === B.LOAM && this.world.get(x, y + 1, z) === B.AIR;
  }

  plant(x, y, z) {
    if (this.plants.length >= MAX_PLANTS) return null;
    if (!this.isSeedbed(x, y, z)) return null;
    if (this.plants.some((p) => p.x === x && p.y === y && p.z === z)) return null;
    const variant = (Math.abs(x * 7 + z * 13) % 3) + 1;
    const item = {
      x, y, z,
      age: 0,
      need: GROW_SECONDS * (0.82 + ((Math.abs(x * 31 + z * 17) % 40) / 100)), // 23-34 s
      watered: false,
      stage: 0,
      variant,
      alive: true,
      mesh: null,
    };
    item.mesh = this.buildStageMesh(item);
    this.group.add(item.mesh);
    this.plants.push(item);
    return item;
  }

  /** Build the little plant mesh for the current stage. */
  buildStageMesh(item) {
    const g = new THREE.Group();
    g.position.set(item.x + 0.5, item.y + 1, item.z + 0.5);
    const stem = this.materials.stem;
    const leaf = this.materials.leaf;
    const bud = this.materials.bud;
    if (item.stage === 0) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.42, 0.1), leaf);
      blade.position.y = 0.21;
      const blade2 = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.3, 0.09), leaf);
      blade2.position.set(0.1, 0.15, 0.06);
      blade2.rotation.z = -0.5;
      const seed = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.14), bud);
      seed.position.y = 0.06;
      g.add(blade, blade2, seed);
    } else if (item.stage === 1) {
      const trunk = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.9, 0.16), stem);
      trunk.position.y = 0.45;
      const tuft = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.4, 0.55), leaf);
      tuft.position.y = 1.0;
      tuft.rotation.y = item.variant * 0.4;
      const tuft2 = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.24, 0.32), bud);
      tuft2.position.y = 1.28;
      g.add(trunk, tuft, tuft2);
    } else {
      const trunk = new THREE.Mesh(new THREE.BoxGeometry(0.3, 1.5, 0.3), stem);
      trunk.position.y = 0.75;
      const canopy = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.75, 1.0), leaf);
      canopy.position.y = 1.72;
      canopy.rotation.y = item.variant * 0.5;
      const canopy2 = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.55, 0.66), leaf);
      canopy2.position.y = 2.14;
      const spark = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.2), bud);
      spark.position.y = 2.5;
      g.add(trunk, canopy, canopy2, spark);
    }
    return g;
  }

  rebuildStage(item) {
    if (item.mesh) {
      this.group.remove(item.mesh);
      item.mesh.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
      });
    }
    item.mesh = this.buildStageMesh(item);
    this.group.add(item.mesh);
  }

  /** Dew: halve the time still to run. One watering per seed. */
  water(item) {
    if (!item || !item.alive || item.watered) return false;
    item.watered = true;
    item.need = item.age + (item.need - item.age) * WATER_FACTOR;
    if (item.mesh) {
      const waterTint = new THREE.MeshLambertMaterial({ color: '#9ff0ff', transparent: true, opacity: 0.5 });
      const drop = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.18), waterTint);
      drop.position.y = 0.1;
      item.mesh.add(drop);
    }
    return true;
  }

  /** Nearest plant the player is roughly looking at, for the Q water action. */
  targetNear(position, direction, maxDist = 5.5) {
    let best = null;
    let bestScore = -1;
    for (const p of this.plants) {
      if (!p.alive) continue;
      const dx = p.x + 0.5 - position.x;
      const dy = p.y + 0.8 - position.y;
      const dz = p.z + 0.5 - position.z;
      const dist = Math.hypot(dx, dy, dz);
      if (dist > maxDist) continue;
      const facing = (dx * direction.x + dy * direction.y + dz * direction.z) / (dist || 1);
      if (facing < 0.45) continue;
      const score = facing - dist * 0.06;
      if (score > bestScore) {
        bestScore = score;
        best = p;
      }
    }
    return best;
  }

  /**
   * Advance every seed. Emits { grew, matured } events so main.js can play sounds
   * and spawn sparkles without this module knowing about audio or particles.
   */
  update(dt) {
    this.time += dt;
    const events = { grew: [], matured: [], lost: [] };
    for (const p of this.plants.slice()) {
      if (!p.alive) continue;
      const base = this.world.get(p.x, p.y, p.z);
      if (base !== B.LOAM) {
        p.alive = false;
        this.remove(p);
        events.lost.push(p);
        continue;
      }
      p.age += dt;
      const progress = Math.min(1, p.age / p.need);
      const stage = progress >= 1 ? 3 : progress >= STAGE_SPLIT[1] ? 2 : progress >= STAGE_SPLIT[0] ? 1 : 0;
      if (stage !== p.stage && stage < 3) {
        p.stage = stage;
        this.rebuildStage(p);
        events.grew.push(p);
      }
      if (p.mesh) {
        p.mesh.rotation.y = Math.sin(this.time * 0.8 + p.x * 0.7) * 0.08;
        const s = 1 + Math.sin(this.time * 2.2 + p.z) * 0.015;
        p.mesh.scale.setScalar(s);
      }
      if (progress >= 1) this.mature(p, events);
    }
    return events;
  }

  /** A finished seed becomes two cloudwood blocks and a leafbloom crown. */
  mature(p, events) {
    p.alive = false;
    const { x, y, z } = p;
    const placed = this.world.set(x, y + 1, z, B.CLOUDWOOD);
    this.world.set(x, y + 2, z, B.CLOUDWOOD);
    const crown = this.world.set(x, y + 3, z, B.LEAFBLOOM);
    if (placed) {
      this.world.planted.add(`${x},${y + 1},${z}`);
      this.world.planted.add(`${x},${y + 2},${z}`);
    }
    this.remove(p);
    events.matured.push({ x, y, z, crown });
  }

  /** Yield for cutting a grown (planted) cloudwood block. */
  harvestYield(x, y, z) {
    const key = `${x},${y},${z}`;
    if (!this.world.planted.has(key)) return null;
    this.world.planted.delete(key);
    return { blocks: PLANT_YIELD.blocks, seeds: PLANT_YIELD.seeds };
  }

  remove(p) {
    if (p.mesh) {
      this.group.remove(p.mesh);
      p.mesh.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
      });
      p.mesh = null;
    }
    const i = this.plants.indexOf(p);
    if (i >= 0) this.plants.splice(i, 1);
  }

  /** Nearest plant, for the HUD counter. */
  count() {
    return this.plants.length;
  }

  reset() {
    for (const p of this.plants.slice()) this.remove(p);
    this.plants.length = 0;
  }
}

export { TAU };
