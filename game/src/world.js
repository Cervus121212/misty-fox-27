// The sky-chain itself: one solid voxel grid holding three seeded islands, rendered
// as one InstancedMesh per block kind. Also answers the two questions the rest of the
// game asks constantly — "is this block solid?" and "what am I looking at?".
import * as THREE from "three";
import { B, BLOCKS, createBlockArt, isSolid } from "./blocks.js";
import { ISLANDS, WORLD } from "./config.js";
import { fbm2, hash2, mulberry32 } from "./random.js";

const SX = WORLD.maxX - WORLD.minX + 1;
const SY = WORLD.maxY - WORLD.minY + 1;
const SZ = WORLD.maxZ - WORLD.minZ + 1;

export class World {
  constructor(scene, seed) {
    this.scene = scene;
    this.seed = seed;
    this.cells = new Int8Array(SX * SY * SZ);
    this.art = createBlockArt();
    this.meshes = new Map();
    this.group = new THREE.Group();
    this.group.name = "sky-islands";
    scene.add(this.group);
    this.dirty = false;
    this.heights = new Map();
    this.generate();
    this.rebuild();
  }

  index(x, y, z) {
    return (y - WORLD.minY) * SX * SZ + (z - WORLD.minZ) * SX + (x - WORLD.minX);
  }

  inside(x, y, z) {
    return x >= WORLD.minX && x <= WORLD.maxX && y >= WORLD.minY && y <= WORLD.maxY && z >= WORLD.minZ && z <= WORLD.maxZ;
  }

  get(x, y, z) {
    if (!this.inside(x, y, z)) return B.AIR;
    return this.cells[this.index(x, y, z)];
  }

  set(x, y, z, id) {
    if (!this.inside(x, y, z)) return false;
    this.cells[this.index(x, y, z)] = id;
    this.dirty = true;
    return true;
  }

  solidAt(x, y, z) {
    return isSolid(this.get(x, y, z));
  }

  // Highest solid block in a column, or null over the void.
  topAt(x, z) {
    for (let y = WORLD.maxY; y >= WORLD.minY; y -= 1) {
      if (this.solidAt(x, y, z)) return y;
    }
    return null;
  }

  surfaceAt(x, z) {
    const y = this.topAt(x, z);
    return y === null ? null : y + 1;
  }

  reset() {
    this.cells.fill(0);
    this.heights.clear();
    this.generate();
    this.rebuild();
  }

  generate() {
    for (const island of ISLANDS) this.carveIsland(island);
    this.plantHeartstonePlinth();
    this.scatterRocks();
    this.plantGlowcaps();
    this.plantOldTrees();
    this.cacheHeights();
  }

  islandRadius(island, x, z) {
    const nx = (x - island.cx) / island.rx;
    const nz = (z - island.cz) / island.rz;
    const wobble = (fbm2(x * 0.09 + 11, z * 0.09 - 7, this.seed) - 0.5) * 0.17;
    return Math.sqrt(nx * nx + nz * nz) + wobble;
  }

  carveIsland(island) {
    const reachX = Math.ceil(island.rx * 1.2);
    const reachZ = Math.ceil(island.rz * 1.2);
    for (let x = island.cx - reachX; x <= island.cx + reachX; x += 1) {
      for (let z = island.cz - reachZ; z <= island.cz + reachZ; z += 1) {
        const r = this.islandRadius(island, x, z);
        if (r > 1) continue;

        const bump = fbm2(x * 0.16 + 3, z * 0.16 + 9, this.seed + 77);
        let topY = island.top + (bump > 0.61 ? 1 : 0);
        const heartDist = Math.hypot(x - 0, z - 0);
        if (island.name === "Hearth" && heartDist < 3.6) topY = island.top;

        const depth = Math.max(3, Math.round(island.depth * (1 - 0.52 * r * r)));
        const patch = fbm2(x * 0.23 + 50, z * 0.23 - 31, this.seed + 9);
        let surfaceId = B.LOAM;
        if (patch > 0.65) surfaceId = B.MOSSROCK;
        else if (patch < 0.3) surfaceId = B.BLOOMSTONE;

        this.set(x, topY, z, surfaceId);
        for (let dy = 1; dy < depth; dy += 1) {
          const y = topY - dy;
          let id = dy < depth * 0.45 ? B.MOSSROCK : B.SKYSTONE;
          if (dy === depth - 1) id = B.SKYSTONE;
          const vein = fbm2(x * 0.31 - 8, (y + z) * 0.27, this.seed + 33);
          if (dy > 1 && vein > 0.72) id = B.BLOOMSTONE;
          this.set(x, y, z, id);
        }

        // A looser keel of stone hangs under the middle so the island reads as floating.
        if (r < 0.62) {
          const extra = Math.round((0.62 - r) * (6 + island.depth * 0.6) * (0.55 + fbm2(x * 0.4, z * 0.4, this.seed + 5) * 0.8));
          for (let k = 0; k < extra; k += 1) this.set(x, topY - depth - k, z, B.SKYSTONE);
        }
        this.heights.set(`${x},${z}`, topY);
      }
    }
  }

  plantHeartstonePlinth() {
    const island = ISLANDS[0];
    const topY = island.top;
    for (let dx = -2; dx <= 2; dx += 1) {
      for (let dz = -2; dz <= 2; dz += 1) {
        const x = dx;
        const z = dz;
        for (let y = topY + 1; y <= topY + 5; y += 1) this.set(x, y, z, B.AIR);
        if (Math.abs(dx) === 2 || Math.abs(dz) === 2) {
          this.set(x, topY, z, B.SKYSTONE);
          if (Math.abs(dx) === 2 && Math.abs(dz) === 2) this.set(x, topY + 1, z, B.SKYSTONE);
        }
      }
    }
    // Four little heartwood posts frame the planting spot.
    for (const [dx, dz] of [[-2, 0], [2, 0], [0, -2], [0, 2]]) {
      this.set(dx, topY, dz, B.SKYSTONE);
      this.set(dx, topY + 1, dz, B.SKYSTONE);
    }
    this.heights.set("0,0", topY);
  }

  scatterRocks() {
    const rng = mulberry32(this.seed ^ 0x51ed);
    for (const island of ISLANDS) {
      const tries = 13;
      for (let i = 0; i < tries; i += 1) {
        const a = rng() * Math.PI * 2;
        const rad = Math.sqrt(rng()) * 0.82;
        const x = Math.round(island.cx + Math.cos(a) * rad * island.rx);
        const z = Math.round(island.cz + Math.sin(a) * rad * island.rz);
        if (Math.hypot(x, z) < 6) continue;
        const top = this.topAt(x, z);
        if (top === null) continue;
        const kind = rng() < 0.55 ? B.MOSSROCK : B.BLOOMSTONE;
        this.set(x, top + 1, z, kind);
        if (rng() > 0.6) this.set(x + 1, top + 1, z, kind);
        if (rng() > 0.78) this.set(x, top + 2, z, kind);
      }
    }
  }

  plantGlowcaps() {
    const counts = [4, 5, 4];
    const rng = mulberry32(this.seed ^ 0x9a3f);
    ISLANDS.forEach((island, index) => {
      let placed = 0;
      let guard = 0;
      while (placed < counts[index] && guard < 400) {
        guard += 1;
        const a = rng() * Math.PI * 2;
        const rad = 0.2 + rng() * 0.62;
        const x = Math.round(island.cx + Math.cos(a) * rad * island.rx);
        const z = Math.round(island.cz + Math.sin(a) * rad * island.rz);
        if (Math.hypot(x, z) < 6) continue;
        const top = this.topAt(x, z);
        if (top === null) continue;
        if (this.get(x, top, z) === B.LEAFBLOOM || this.get(x, top + 1, z) !== B.AIR) continue;
        this.set(x, top, z, B.BLOOMSTONE);
        this.set(x, top + 1, z, B.GLOWCAP);
        if (rng() > 0.55) this.set(x + 1, top + 1, z, B.GLOWCAP);
        placed += 1;
      }
    });
  }

  plantOldTrees() {
    const rng = mulberry32(this.seed ^ 0x77aa);
    const spots = [
      { island: 0, count: 1 },
      { island: 1, count: 3 },
      { island: 2, count: 2 },
    ];
    for (const spot of spots) {
      const island = ISLANDS[spot.island];
      let made = 0;
      let guard = 0;
      while (made < spot.count && guard < 300) {
        guard += 1;
        const a = rng() * Math.PI * 2;
        const rad = 0.3 + rng() * 0.55;
        const x = Math.round(island.cx + Math.cos(a) * rad * island.rx);
        const z = Math.round(island.cz + Math.sin(a) * rad * island.rz);
        if (Math.hypot(x, z) < 7) continue;
        const top = this.topAt(x, z);
        if (top === null || this.get(x, top + 1, z) !== B.AIR) continue;
        this.growTree(x, top + 1, z, 3 + Math.floor(rng() * 2));
        made += 1;
      }
    }
  }

  // Used both for scenery and for the player's fully grown cloudseed trees.
  growTree(x, y, z, trunkHeight) {
    for (let i = 0; i < trunkHeight; i += 1) this.set(x, y + i, z, B.CLOUDWOOD);
    const crownY = y + trunkHeight;
    for (let dx = -2; dx <= 2; dx += 1) {
      for (let dz = -2; dz <= 2; dz += 1) {
        for (let dy = 0; dy <= 2; dy += 1) {
          const corner = Math.abs(dx) === 2 && Math.abs(dz) === 2;
          if (corner && dy !== 1) continue;
          if (Math.abs(dx) + Math.abs(dz) + Math.abs(dy - 1) > 3) continue;
          if (this.get(x + dx, crownY + dy, z + dz) === B.AIR) {
            this.set(x + dx, crownY + dy, z + dz, B.LEAFBLOOM);
          }
        }
      }
    }
    this.set(x, crownY + 1, z, B.LEAFBLOOM);
  }

  cacheHeights() {
    this.heights.clear();
    for (const island of ISLANDS) {
      const reachX = Math.ceil(island.rx * 1.1);
      const reachZ = Math.ceil(island.rz * 1.1);
      for (let x = island.cx - reachX; x <= island.cx + reachX; x += 1) {
        for (let z = island.cz - reachZ; z <= island.cz + reachZ; z += 1) {
          if (this.heights.has(`${x},${z}`)) continue;
          const top = this.topAt(x, z);
          if (top !== null) this.heights.set(`${x},${z}`, top);
        }
      }
    }
  }

  exposed(x, y, z) {
    return (
      !this.solidAt(x + 1, y, z) || !this.solidAt(x - 1, y, z) ||
      !this.solidAt(x, y + 1, z) || !this.solidAt(x, y - 1, z) ||
      !this.solidAt(x, y, z + 1) || !this.solidAt(x, y, z - 1)
    );
  }

  rebuild() {
    if (!this.visibleByType) this.visibleByType = new Map();
    this.visibleByType.clear();

    for (let y = WORLD.minY; y <= WORLD.maxY; y += 1) {
      for (let z = WORLD.minZ; z <= WORLD.maxZ; z += 1) {
        for (let x = WORLD.minX; x <= WORLD.maxX; x += 1) {
          const id = this.cells[this.index(x, y, z)];
          if (!id) continue;
          if (!this.exposed(x, y, z)) continue;
          let list = this.visibleByType.get(id);
          if (!list) {
            list = [];
            this.visibleByType.set(id, list);
          }
          list.push(x, y, z);
        }
      }
    }

    for (const def of BLOCKS) {
      if (!def) continue;
      const list = this.visibleByType.get(def.id) ?? [];
      const count = list.length / 3;
      let mesh = this.meshes.get(def.id);
      if (!mesh || mesh.instanceMatrix.count < count) {
        if (mesh) {
          this.group.remove(mesh);
          mesh.dispose();
        }
        const capacity = Math.max(64, Math.ceil(count * 1.35) + 32);
        mesh = new THREE.InstancedMesh(this.art.get(def.id).geometry, this.art.get(def.id).materials, capacity);
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        mesh.name = `blocks-${def.key}`;
        mesh.frustumCulled = false;
        mesh.castShadow = false;
        mesh.receiveShadow = false;
        this.group.add(mesh);
        this.meshes.set(def.id, mesh);
      }
      const dummy = this.dummy ?? (this.dummy = new THREE.Object3D());
      const color = this.tintColor ?? (this.tintColor = new THREE.Color());
      for (let i = 0; i < count; i += 1) {
        const x = list[i * 3];
        const y = list[i * 3 + 1];
        const z = list[i * 3 + 2];
        dummy.position.set(x + 0.5, y + 0.5, z + 0.5);
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
        const n = hash2(x * 3 + y * 7, z * 5 - y, this.seed) * 0.16 - 0.08;
        const depthShade = y < 0 ? Math.max(0.72, 1 + y * 0.014) : 1;
        const v = Math.max(0.5, Math.min(1.15, 1 + n)) * depthShade;
        color.setRGB(v, v, v);
        mesh.setColorAt(i, color);
      }
      mesh.count = count;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.visible = count > 0;
    }
    this.dirty = false;
  }

  refresh() {
    if (this.dirty) this.rebuild();
  }

  // Amanatides & Woo voxel walk. Returns the first solid voxel and the face it was hit on.
  raycast(origin, direction, maxDistance = 6) {
    const dx = direction.x;
    const dy = direction.y;
    const dz = direction.z;
    let x = Math.floor(origin.x);
    let y = Math.floor(origin.y);
    let z = Math.floor(origin.z);

    const stepX = Math.sign(dx);
    const stepY = Math.sign(dy);
    const stepZ = Math.sign(dz);
    const tDeltaX = stepX !== 0 ? Math.abs(1 / dx) : Infinity;
    const tDeltaY = stepY !== 0 ? Math.abs(1 / dy) : Infinity;
    const tDeltaZ = stepZ !== 0 ? Math.abs(1 / dz) : Infinity;
    let tMaxX = stepX !== 0 ? (stepX > 0 ? x + 1 - origin.x : origin.x - x) * tDeltaX : Infinity;
    let tMaxY = stepY !== 0 ? (stepY > 0 ? y + 1 - origin.y : origin.y - y) * tDeltaY : Infinity;
    let tMaxZ = stepZ !== 0 ? (stepZ > 0 ? z + 1 - origin.z : origin.z - z) * tDeltaZ : Infinity;

    let normal = [0, 0, 0];
    let distance = 0;
    for (let i = 0; i < 96 && distance <= maxDistance; i += 1) {
      if (this.solidAt(x, y, z)) {
        const id = this.get(x, y, z);
        return { x, y, z, id, normal, distance };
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
    }
    return null;
  }

  // Box-vs-blocks sweep query used by the player controller.
  boxesOverlapping(minX, minY, minZ, maxX, maxY, maxZ, visit) {
    const x0 = Math.floor(minX);
    const x1 = Math.floor(maxX);
    const y0 = Math.floor(minY);
    const y1 = Math.floor(maxY);
    const z0 = Math.floor(minZ);
    const z1 = Math.floor(maxZ);
    for (let y = y0; y <= y1; y += 1) {
      for (let z = z0; z <= z1; z += 1) {
        for (let x = x0; x <= x1; x += 1) {
          if (this.solidAt(x, y, z) && visit(x, y, z)) return true;
        }
      }
    }
    return false;
  }

  probeHeights(x, z, radius = 5) {
    const found = [];
    for (let dz = -radius; dz <= radius; dz += 1) {
      for (let dx = -radius; dx <= radius; dx += 1) {
        const h = this.heights.get(`${x + dx},${z + dz}`);
        if (h !== undefined) found.push(h);
      }
    }
    return found;
  }
}
