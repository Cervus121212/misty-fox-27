// Seedgrowth: planted seeds rise through three visible stages.
// A plant at full stage can be harvested for a pile of blocks and a seed back.

import * as THREE from 'three';
import { CONFIG } from './config.js';
import { KINDS } from './blocks.js';

const GEO = {
  sproutStem: new THREE.BoxGeometry(0.12, 0.34, 0.12),
  leaf: new THREE.BoxGeometry(0.34, 0.05, 0.16),
  stem: new THREE.BoxGeometry(0.2, 0.72, 0.2),
  cube: new THREE.BoxGeometry(0.5, 0.5, 0.5),
  small: new THREE.BoxGeometry(0.3, 0.3, 0.3),
  crystal: new THREE.ConeGeometry(0.24, 0.7, 4),
  bush: new THREE.IcosahedronGeometry(0.62, 0),
  canopy: new THREE.IcosahedronGeometry(1.05, 0),
  trunk: new THREE.BoxGeometry(0.44, 1, 0.44),
  cap: new THREE.SphereGeometry(0.34, 6, 4, 0, Math.PI * 2, 0, Math.PI * 0.6),
};

const matCache = new Map();
function matFor(color, emissive = 0, opacity = 1) {
  const key = `${color}-${emissive}-${opacity}`;
  if (!matCache.has(key)) {
    matCache.set(key, new THREE.MeshLambertMaterial({
      color, emissive, emissiveIntensity: emissive ? 0.9 : 0,
      transparent: opacity < 1, opacity,
    }));
  }
  return matCache.get(key);
}

function kindColors(name) {
  const def = KINDS[name] || KINDS.loam;
  return {
    base: new THREE.Color(def.base).getHex(),
    top: new THREE.Color(def.top).getHex(),
    accent: new THREE.Color(def.accent).getHex(),
    emissive: def.emissive || 0,
  };
}

export class Growth {
  constructor(scene, world, hooks = {}) {
    this.scene = scene;
    this.world = world;
    this.hooks = hooks;          // onStage(plant), onHarvest(plant) -> results
    this.plants = [];
    this.byKey = new Map();
    this.group = new THREE.Group();
    this.group.name = 'seedbeds';
    scene.add(this.group);
    this.totalGrown = 0;
  }

  canPlantAt(x, y, z) {
    if (this.byKey.has(`${x},${y},${z}`)) return false;
    return !this.world.solid(x, y, z) && !this.world.solid(x, y + 1, z);
  }

  plant(kind, x, y, z) {
    if (!KINDS[kind] || !this.canPlantAt(x, y, z)) return null;
    const total = CONFIG.growthSeconds[kind] || 30;
    const p = {
      kind,
      x, y, z,
      t: 0,
      total,
      stage: 0,
      watered: 0,
      group: new THREE.Group(),
    };
    p.group.position.set(x + 0.5, y, z + 0.5);
    this.buildStage(p);
    this.group.add(p.group);
    this.plants.push(p);
    this.byKey.set(`${x},${y},${z}`, p);
    return p;
  }

  clearVisual(p) {
    while (p.group.children.length) p.group.remove(p.group.children[0]);
  }

  buildStage(p) {
    this.clearVisual(p);
    const c = kindColors(p.kind);
    const add = (geo, mat, x, y, z, sx = 1, sy = 1, sz = 1) => {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, y, z);
      mesh.scale.set(sx, sy, sz);
      p.group.add(mesh);
      return mesh;
    };

    if (p.stage === 0) {
      add(GEO.sproutStem, matFor(c.top), 0, 0.17, 0);
      add(GEO.leaf, matFor(c.accent), 0.12, 0.3, 0);
      add(GEO.leaf, matFor(c.accent), -0.1, 0.24, 0.06);
      return;
    }

    if (p.stage === 1) {
      add(GEO.stem, matFor(c.base), 0, 0.36, 0);
      add(GEO.leaf, matFor(c.top), 0.2, 0.55, 0, 1, 1, 1.3);
      add(GEO.leaf, matFor(c.accent), -0.18, 0.45, 0.1, 1.2, 1, 1);
      add(GEO.leaf, matFor(c.top), 0, 0.66, -0.16, 1, 1, 1.2);
      return;
    }

    // stage 2 — the full grown form, ready for harvest
    if (p.kind === 'cloudwood') {
      add(GEO.trunk, matFor(c.base), 0, 0.5, 0);
      add(GEO.trunk, matFor(c.base), 0, 1.5, 0);
      add(GEO.trunk, matFor(c.base), 0, 2.3, 0, 1, 0.6, 1);
      const canopyMat = matFor(0x5fae5c);
      add(GEO.canopy, canopyMat, 0, 2.9, 0, 1.3, 0.9, 1.3);
      add(GEO.canopy, canopyMat, 0.85, 2.4, 0.2, 0.7, 0.6, 0.7);
      add(GEO.canopy, canopyMat, -0.7, 2.55, -0.4, 0.65, 0.6, 0.65);
      return;
    }

    if (p.kind === 'glowcap') {
      const glow = matFor(c.top, 0x2f8a78);
      add(GEO.stem, matFor(c.base), 0, 0.25, 0);
      for (let i = 0; i < 4; i += 1) {
        const a = (i / 4) * Math.PI * 2;
        add(GEO.cap, glow, Math.cos(a) * 0.3, 0.55 + (i % 2) * 0.16, Math.sin(a) * 0.3);
      }
      add(GEO.crystal, matFor(c.accent, 0x3fb7a0), 0, 0.9, 0, 0.6, 0.6, 0.6);
      return;
    }

    if (p.kind === 'bloomstone') {
      for (let i = 0; i < 5; i += 1) {
        const a = (i / 5) * Math.PI * 2;
        add(GEO.crystal, matFor(i % 2 ? c.top : c.base, c.emissive),
          Math.cos(a) * 0.26, 0.34, Math.sin(a) * 0.26, 1, 0.9 + (i % 3) * 0.3, 1);
      }
      add(GEO.crystal, matFor(c.accent, 0x3a1030), 0, 0.5, 0, 1.2, 1.4, 1.2);
      return;
    }

    if (p.kind === 'leafbloom') {
      const bush = matFor(c.base);
      add(GEO.bush, bush, 0, 0.5, 0, 1.1, 1, 1.1);
      add(GEO.bush, matFor(c.top), 0.45, 0.35, 0.25, 0.7, 0.7, 0.7);
      add(GEO.bush, matFor(c.accent), -0.4, 0.42, -0.3, 0.6, 0.6, 0.6);
      return;
    }

    // loam mound
    const loamMat = matFor(c.base);
    add(GEO.cube, loamMat, 0, 0.25, 0);
    add(GEO.cube, matFor(c.top), 0.5, 0.25, 0.2, 0.9, 0.9, 0.9);
    add(GEO.cube, loamMat, -0.45, 0.25, 0.35, 0.9, 0.9, 0.9);
    add(GEO.sproutStem, matFor(c.accent), 0, 0.7, 0);
  }

  update(dt) {
    for (const p of this.plants) {
      if (p.stage >= 2) continue;
      p.t = Math.min(p.total, p.t + dt);
      const ratio = p.t / p.total;
      const stage = ratio >= 0.67 ? 2 : ratio >= 0.34 ? 1 : 0;
      if (stage !== p.stage) {
        p.stage = stage;
        this.buildStage(p);
        this.hooks.onStage?.(p);
        if (stage === 2) this.totalGrown += 1;
      }
    }
  }

  pickPlant(origin, direction, maxDist = 5) {
    let best = null;
    let bestT = Infinity;
    for (const p of this.plants) {
      const cx = p.x + 0.5;
      const cy = p.y + (p.stage === 2 ? 0.9 : 0.4);
      const cz = p.z + 0.5;
      // Vector from the eye to the plant, projected onto the view ray.
      const vx = cx - origin.x;
      const vy = cy - origin.y;
      const vz = cz - origin.z;
      const t = vx * direction.x + vy * direction.y + vz * direction.z;
      if (t < 0 || t > maxDist) continue;
      const px = vx - direction.x * t;
      const py = vy - direction.y * t;
      const pz = vz - direction.z * t;
      const radius = p.stage === 2 ? 1.05 : 0.6;
      if (px * px + py * py + pz * pz > radius * radius) continue;
      if (t < bestT) {
        bestT = t;
        best = p;
      }
    }
    return best;
  }

  nearestPlant(position, direction, maxDist = 5) {
    return this.pickPlant(position, direction, maxDist);
  }

  water(p) {
    if (!p || p.stage >= 2) return false;
    p.t = p.total - (p.total - p.t) * CONFIG.wateredFactor;
    p.watered += 1;
    if (p.stage === 0 && p.t / p.total >= 0.34) {
      p.stage = 1;
      this.buildStage(p);
      this.hooks.onStage?.(p);
    }
    return true;
  }

  harvest(p) {
    if (!p || p.stage < 2) return null;
    const idx = this.plants.indexOf(p);
    if (idx >= 0) this.plants.splice(idx, 1);
    this.byKey.delete(`${p.x},${p.y},${p.z}`);
    this.group.remove(p.group);
    this.clearVisual(p);
    const result = this.hooks.onHarvest?.(p) || null;
    return { plant: p, ...result };
  }

  removeAll() {
    for (const p of this.plants) {
      this.group.remove(p.group);
      this.clearVisual(p);
    }
    this.plants = [];
    this.byKey.clear();
    this.totalGrown = 0;
  }

  stageCounts() {
    const counts = [0, 0, 0];
    for (const p of this.plants) counts[p.stage] += 1;
    return counts;
  }

  dispose() {
    this.removeAll();
    this.scene.remove(this.group);
  }
}
