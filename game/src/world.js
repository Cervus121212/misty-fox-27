// Voxel world: three seeded floating islands, their trees, glowcaps, camp and
// the heartstone. Generation is deterministic from a single seed.

import { BLOCK } from './blocks.js';
import { ISLANDS, CAMP, CONFIG } from './config.js';
import { makeRng, hash3 } from './random.js';

const keyOf = (x, y, z) => `${x},${y},${z}`;

export class World {
  constructor(seed) {
    this.seed = seed;
    this.rng = makeRng((seed ^ 0x9e3779b9) >>> 0);
    this.data = new Map();
    this.sunspores = new Set();      // keys of glowcaps holding a sunspore
    this.ground = new Map();         // "x,z" -> top solid y from terrain
    this.heart = null;               // {x,y,z} heartstone block
    this.heartBase = 0;
    this.islands = ISLANDS;
    this.spawn = { x: 2, y: 24, z: 8 };
    this.sporeCount = 0;
    this.decoration = [];
    this.generate();
  }

  key(x, y, z) {
    return keyOf(x, y, z);
  }

  get(x, y, z) {
    return this.data.get(keyOf(x, y, z)) || BLOCK.AIR;
  }

  set(x, y, z, id) {
    const k = keyOf(x, y, z);
    if (id === BLOCK.AIR) this.data.delete(k);
    else this.data.set(k, id);
  }

  solid(x, y, z) {
    return this.get(x, y, z) !== BLOCK.AIR;
  }

  entries() {
    return this.data.entries();
  }

  // Only blocks with at least one exposed face are drawn.
  isExposed(x, y, z) {
    return !this.solid(x + 1, y, z) || !this.solid(x - 1, y, z)
      || !this.solid(x, y + 1, z) || !this.solid(x, y - 1, z)
      || !this.solid(x, y, z + 1) || !this.solid(x, y, z - 1);
  }

  forEachSurface(cb) {
    for (const [k, id] of this.data) {
      const parts = k.split(',');
      const x = +parts[0];
      const y = +parts[1];
      const z = +parts[2];
      if (this.isExposed(x, y, z)) cb(x, y, z, id);
    }
  }

  generate() {
    for (const isle of this.islands) this.buildIsland(isle);
    for (const isle of this.islands) this.plantTrees(isle);
    this.buildCamp();
    this.buildHeart();
    this.seedSunspores();
    this.recomputeSpawn();
  }

  buildIsland(isle) {
    const rng = this.rng;
    for (let dx = -isle.rx; dx <= isle.rx; dx += 1) {
      for (let dz = -isle.rz; dz <= isle.rz; dz += 1) {
        const nx = dx / isle.rx;
        const nz = dz / isle.rz;
        const d = nx * nx + nz * nz;
        if (d > 1) continue;
        const edge = 1 - Math.sqrt(d);
        const x = isle.cx + dx;
        const z = isle.cz + dz;
        const wobble = (hash3(x, isle.id, z) - 0.5) * 2.2;
        const top = isle.cy + Math.round(Math.cos(Math.sqrt(d) * 2.6) * 2.4 + wobble);
        const bottom = isle.cy - Math.round(5 + edge * isle.depth + hash3(x, 77, z) * 2);
        this.ground.set(`${x},${z}`, top);
        for (let y = bottom; y <= top; y += 1) {
          const h = hash3(x, y, z);
          let id = BLOCK.SKYSTONE;
          if (y === top) {
            id = h > 0.86 && d < 0.55 ? BLOCK.BLOOMSTONE : BLOCK.LOAM;
          } else if (y >= top - 3) {
            id = h < 0.28 ? BLOCK.MOSSROCK : BLOCK.LOAM;
          } else if (y === bottom + 1) {
            id = BLOCK.MOSSROCK;
          } else if (h > 0.9) {
            id = BLOCK.MOSSROCK;
          }
          this.set(x, y, z, id);
        }
      }
    }
  }

  topAt(x, z) {
    const g = this.ground.get(`${x},${z}`);
    if (g !== undefined) return g;
    for (let y = 40; y > -30; y -= 1) {
      if (this.solid(x, y, z)) return y;
    }
    return null;
  }

  plantTrees(isle) {
    const rng = this.rng;
    for (let i = 0; i < isle.trees; i += 1) {
      const angle = rng.float(0, Math.PI * 2);
      const radius = rng.float(0.25, 0.62);
      const x = isle.cx + Math.round(Math.cos(angle) * isle.rx * radius);
      const z = isle.cz + Math.round(Math.sin(angle) * isle.rz * radius);
      const top = this.ground.get(`${x},${z}`);
      if (top === undefined) continue;
      // never grow through the camp or the heartstone plaza
      if (isle.id === 0 && Math.abs(x - CAMP.x) < 7 && Math.abs(z - CAMP.z) < 7) continue;
      if (isle.id === 2 && Math.abs(x - isle.cx) < 8 && Math.abs(z - isle.cz) < 8) continue;
      const height = rng.int(4, 6);
      for (let h = 1; h <= height; h += 1) this.set(x, top + h, z, BLOCK.CLOUDWOOD);
      const canopyY = top + height;
      for (let ox = -2; ox <= 2; ox += 1) {
        for (let oz = -2; oz <= 2; oz += 1) {
          for (let oy = 0; oy <= 2; oy += 1) {
            const dist = Math.abs(ox) + Math.abs(oz) + oy;
            if (dist > 3) continue;
            if (dist === 3 && rng.chance(0.45)) continue;
            if (this.solid(x + ox, canopyY + oy, z + oz)) continue;
            this.set(x + ox, canopyY + oy, z + oz, BLOCK.LEAFBLOOM);
          }
        }
      }
      this.decoration.push({ type: 'tree', x, y: top, z });
    }
  }

  buildCamp() {
    const top = this.ground.get(`${CAMP.x},${CAMP.z}`);
    if (top === undefined) return;
    // a low mossrock hearth ring and cloudwood posts with a leafbloom awning
    for (let ox = -2; ox <= 2; ox += 1) {
      for (let oz = -2; oz <= 2; oz += 1) {
        if (Math.abs(ox) === 2 || Math.abs(oz) === 2) {
          if ((ox + oz) % 2 === 0) this.set(CAMP.x + ox, top + 1, CAMP.z + oz, BLOCK.MOSSROCK);
        }
      }
    }
    this.set(CAMP.x + 2, top + 1, CAMP.z - 1, BLOCK.CLOUDWOOD);
    this.set(CAMP.x + 2, top + 2, CAMP.z - 1, BLOCK.CLOUDWOOD);
    this.set(CAMP.x + 2, top + 3, CAMP.z - 1, BLOCK.LEAFBLOOM);
    this.set(CAMP.x - 2, top + 1, CAMP.z + 1, BLOCK.CLOUDWOOD);
    this.set(CAMP.x - 2, top + 2, CAMP.z + 1, BLOCK.CLOUDWOOD);
    this.set(CAMP.x - 2, top + 3, CAMP.z + 1, BLOCK.LEAFBLOOM);
    this.set(CAMP.x, top + 1, CAMP.z, BLOCK.GLOWCAP);
    this.decoration.push({ type: 'camp', x: CAMP.x, y: top + 1, z: CAMP.z });
  }

  buildHeart() {
    const isle = this.islands[2];
    const top = this.ground.get(`${isle.cx},${isle.cz}`);
    if (top === undefined) return;
    // flatten a small plaza, then raise the heartstone on a heartwood plinth
    for (let ox = -4; ox <= 4; ox += 1) {
      for (let oz = -4; oz <= 4; oz += 1) {
        const x = isle.cx + ox;
        const z = isle.cz + oz;
        const dist = Math.abs(ox) + Math.abs(oz);
        if (dist > 5) continue;
        for (let y = top + 1; y <= top + 6; y += 1) this.set(x, y, z, BLOCK.AIR);
        this.set(x, top, z, dist <= 2 ? BLOCK.HEARTWOOD : BLOCK.MOSSROCK);
      }
    }
    this.set(isle.cx, top + 1, isle.cz, BLOCK.HEARTWOOD);
    this.set(isle.cx, top + 2, isle.cz, BLOCK.HEARTWOOD);
    this.heart = { x: isle.cx, y: top + 2, z: isle.cz };
    this.heartBase = top;
    for (const [ox, oz] of [[3, 0], [-3, 0], [0, 3], [0, -3]]) {
      this.set(isle.cx + ox, top + 1, isle.cz + oz, BLOCK.GLOWCAP);
    }
    this.decoration.push({ type: 'heart', x: isle.cx, y: top + 2, z: isle.cz });
  }

  seedSunspores() {
    // One glowcap cluster per island rim slot; the last glowcap of each island
    // sits on a raised ledge so it needs a little climb.
    for (const isle of this.islands) {
      for (let i = 0; i < isle.glowcaps; i += 1) {
        const angle = (i / isle.glowcaps) * Math.PI * 2 + isle.id * 0.9;
        const rx = isle.rx * (i % 2 === 0 ? 0.78 : 0.6);
        const rz = isle.rz * (i % 2 === 0 ? 0.78 : 0.6);
        const x = isle.cx + Math.round(Math.cos(angle) * rx);
        const z = isle.cz + Math.round(Math.sin(angle) * rz);
        const top = this.topAt(x, z);
        if (top === null) continue;
        const y = top + 1;
        if (this.solid(x, y, z)) continue;
        this.set(x, y, z, BLOCK.GLOWCAP);
        this.sunspores.add(keyOf(x, y, z));
        this.decoration.push({ type: 'spore', x, y, z });
      }
    }
    // Guarantee the promised twelve even if a rim cell was occupied.
    let guard = 0;
    while (this.sunspores.size < CONFIG.sunsporeTotal && guard < 200) {
      guard += 1;
      const isle = this.islands[guard % this.islands.length];
      const angle = this.rng.float(0, Math.PI * 2);
      const x = isle.cx + Math.round(Math.cos(angle) * isle.rx * 0.5);
      const z = isle.cz + Math.round(Math.sin(angle) * isle.rz * 0.5);
      const top = this.topAt(x, z);
      if (top === null) continue;
      const y = top + 1;
      if (this.solid(x, y, z)) continue;
      this.set(x, y, z, BLOCK.GLOWCAP);
      this.sunspores.add(keyOf(x, y, z));
      this.decoration.push({ type: 'spore', x, y, z });
    }
    this.sporeCount = this.sunspores.size;
  }

  recomputeSpawn() {
    const top = this.topAt(CAMP.x + 2, CAMP.z + 3);
    this.spawn = { x: CAMP.x + 2.5, y: (top ?? 12) + 2.2, z: CAMP.z + 3.5 };
  }

  takeSunspore(x, y, z) {
    const k = keyOf(x, y, z);
    if (!this.sunspores.has(k)) return false;
    this.sunspores.delete(k);
    return true;
  }

  isHeart(x, y, z) {
    return this.heart
      && this.heart.x === x && this.heart.y === y && this.heart.z === z;
  }

  islandAt(x, z) {
    for (const isle of this.islands) {
      const nx = (x - isle.cx) / (isle.rx + 2);
      const nz = (z - isle.cz) / (isle.rz + 2);
      if (nx * nx + nz * nz <= 1) return isle;
    }
    return null;
  }
}

// Amanatides & Woo voxel traversal, used for both mining and placement.
export function raycastVoxel(world, origin, dir, maxDist) {
  let x = Math.floor(origin.x);
  let y = Math.floor(origin.y);
  let z = Math.floor(origin.z);

  const stepX = dir.x > 0 ? 1 : dir.x < 0 ? -1 : 0;
  const stepY = dir.y > 0 ? 1 : dir.y < 0 ? -1 : 0;
  const stepZ = dir.z > 0 ? 1 : dir.z < 0 ? -1 : 0;

  const tDeltaX = stepX === 0 ? Infinity : Math.abs(1 / dir.x);
  const tDeltaY = stepY === 0 ? Infinity : Math.abs(1 / dir.y);
  const tDeltaZ = stepZ === 0 ? Infinity : Math.abs(1 / dir.z);

  let tMaxX = stepX === 0 ? Infinity
    : (stepX > 0 ? (x + 1 - origin.x) : (origin.x - x)) / Math.abs(dir.x);
  let tMaxY = stepY === 0 ? Infinity
    : (stepY > 0 ? (y + 1 - origin.y) : (origin.y - y)) / Math.abs(dir.y);
  let tMaxZ = stepZ === 0 ? Infinity
    : (stepZ > 0 ? (z + 1 - origin.z) : (origin.z - z)) / Math.abs(dir.z);

  let normal = [0, 0, 0];
  let distance = 0;
  for (let guard = 0; guard < 128; guard += 1) {
    const id = world.get(x, y, z);
    if (id !== BLOCK.AIR) {
      return { x, y, z, block: id, normal, distance };
    }
    if (tMaxX < tMaxY && tMaxX < tMaxZ) {
      x += stepX;
      distance = tMaxX;
      tMaxX += tDeltaX;
      normal = [-stepX, 0, 0];
    } else if (tMaxY < tMaxZ) {
      y += stepY;
      distance = tMaxY;
      tMaxY += tDeltaY;
      normal = [0, -stepY, 0];
    } else {
      z += stepZ;
      distance = tMaxZ;
      tMaxZ += tDeltaZ;
      normal = [0, 0, -stepZ];
    }
    if (distance > maxDist) return null;
  }
  return null;
}
