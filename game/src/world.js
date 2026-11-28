// Verdant Drift world: three seeded floating islands in one voxel grid.
// The grid is a flat Uint8Array keyed by (x, y, z); meshing is face-culled and
// chunked so mining a block only rebuilds one 16x16 column.

import * as THREE from 'three';
import { B, BLOCK, CHUNK, ISLANDS, DEFAULT_SEED } from './config.js';
import { fbm2, hash3, mulberry32 } from './random.js';
import { createBlockMaterials, createGrowthMaterials, FACE_SHADE } from './blocks.js';

const MIN_X = -62;
const MAX_X = 82;
const MIN_Z = -40;
const MAX_Z = 74;
const MIN_Y = 0;
const MAX_Y = 72;
const SX = MAX_X - MIN_X + 1;
const SY = MAX_Y - MIN_Y + 1;
const SZ = MAX_Z - MIN_Z + 1;

/** Six cube faces: corner offsets (counter-clockwise from outside) and a shade. */
const FACES = [
  { n: [1, 0, 0], key: 'east', corners: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]] },
  { n: [-1, 0, 0], key: 'west', corners: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]] },
  { n: [0, 1, 0], key: 'top', corners: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]] },
  { n: [0, -1, 0], key: 'bottom', corners: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]] },
  { n: [0, 0, -1], key: 'north', corners: [[0, 0, 0], [0, 1, 0], [1, 1, 0], [1, 0, 0]] },
  { n: [0, 0, 1], key: 'south', corners: [[1, 0, 1], [1, 1, 1], [0, 1, 1], [0, 0, 1]] },
];

const UVS = [[0, 1], [0, 0], [1, 0], [1, 1]];
const OPAQUE = new Set([B.LOAM, B.MOSSROCK, B.BLOOMSTONE, B.GLOWCAP, B.CLOUDWOOD, B.LEAFBLOOM, B.HEARTWOOD, B.SKYSTONE]);

export class World {
  constructor(seed = DEFAULT_SEED) {
    this.seed = seed >>> 0;
    this.data = new Uint8Array(SX * SY * SZ);
    this.group = new THREE.Group();
    this.group.name = 'islands';
    this.materials = createBlockMaterials(this.seed);
    this.growthMaterials = createGrowthMaterials();
    this.chunks = new Map();
    this.dirty = new Set();
    this.planted = new Set(); // "x,y,z" of blocks grown from seed: they yield extra
    this.heart = { x: 0, y: 0, z: 0, planted: false, fed: 0, bloomed: false };
    this.camp = { x: 0, y: 0, z: 0 };
    this.generated = false;
    this.generate();
  }

  index(x, y, z) {
    const xi = x - MIN_X;
    const yi = y - MIN_Y;
    const zi = z - MIN_Z;
    if (xi < 0 || xi >= SX || yi < 0 || yi >= SY || zi < 0 || zi >= SZ) return -1;
    return xi + SX * (zi + SZ * yi);
  }

  get(x, y, z) {
    const i = this.index(x, y, z);
    return i < 0 ? B.AIR : this.data[i];
  }

  isSolid(x, y, z) {
    return OPAQUE.has(this.get(x, y, z));
  }

  set(x, y, z, kind) {
    if (y < MIN_Y || y > MAX_Y) return false;
    const i = this.index(x, y, z);
    if (i < 0) return false;
    const prev = this.data[i];
    if (prev === kind) return false;
    this.data[i] = kind;
    if (kind === B.AIR) this.planted.delete(`${x},${y},${z}`);
    this.markDirty(x, z);
    if ((x - MIN_X) % CHUNK === 0) this.markDirty(x - 1, z);
    if ((x - MIN_X) % CHUNK === CHUNK - 1) this.markDirty(x + 1, z);
    if ((z - MIN_Z) % CHUNK === 0) this.markDirty(x, z - 1);
    if ((z - MIN_Z) % CHUNK === CHUNK - 1) this.markDirty(x, z + 1);
    return true;
  }

  markDirty(x, z) {
    const cx = Math.floor((x - MIN_X) / CHUNK);
    const cz = Math.floor((z - MIN_Z) / CHUNK);
    this.dirty.add(`${cx},${cz}`);
  }

  /** Topmost solid block at a column, or -1. */
  surfaceY(x, z) {
    for (let y = MAX_Y; y >= MIN_Y; y -= 1) {
      if (this.isSolid(x, y, z)) return y;
    }
    return -1;
  }

  /** True when the column is open sky (used to find island gaps for shots). */
  isVoid(x, z) {
    return this.surfaceY(x, z) < 0;
  }

  generate() {
    const seed = this.seed;
    for (const island of ISLANDS) {
      const rng = mulberry32(seed ^ (island.cx * 73856093) ^ (island.cz * 19349663));
      for (let x = Math.ceil(island.cx - island.rx - 3); x <= Math.floor(island.cx + island.rx + 3); x += 1) {
        for (let z = Math.ceil(island.cz - island.rz - 3); z <= Math.floor(island.cz + island.rz + 3); z += 1) {
          const nx = (x - island.cx) / island.rx;
          const nz = (z - island.cz) / island.rz;
          const wobble = (fbm2(x * 0.11, z * 0.11, seed + 17, 3) - 0.5) * 0.55;
          const e = nx * nx + nz * nz + wobble;
          if (e > 1) continue;
          const rim = 1 - e;
          const bump = (fbm2(x * 0.19, z * 0.19, seed + 91, 2) - 0.5) * 2 * island.bump;
          const top = Math.round(island.top + bump * Math.min(1, rim * 3.2));
          const thick = Math.max(2, Math.round(island.depth * Math.pow(rim, 0.55) + 1));
          for (let d = 0; d < thick; d += 1) {
            const y = top - d;
            let kind;
            if (d === 0 || d === 1) kind = B.LOAM;
            else if (d < thick - 2) {
              const vein = hash3(x, y, z, seed + 5);
              kind = vein > 0.94 ? B.BLOOMSTONE : B.MOSSROCK;
            } else kind = B.SKYSTONE;
            this.data[this.index(x, y, z)] = kind;
          }
          // Dangling skystone roots make the islands read as floating.
          if (rim < 0.55 && hash3(x, 7, z, seed + 300) > 0.9) {
            const drips = 1 + Math.floor(hash3(x, 11, z, seed + 301) * 3);
            for (let k = 1; k <= drips; k += 1) {
              this.data[this.index(x, top - thick - k, z)] = B.SKYSTONE;
            }
          }
        }
      }

      // Surface plants: glowcap crystals and cloudwood trees, placed deterministically.
      const placedSpots = [];
      const spot = (minRim) => {
        for (let attempt = 0; attempt < 220; attempt += 1) {
          const a = rng() * Math.PI * 2;
          const r = Math.sqrt(rng()) * 0.88;
          const x = Math.round(island.cx + Math.cos(a) * r * island.rx);
          const z = Math.round(island.cz + Math.sin(a) * r * island.rz);
          const y = this.surfaceY(x, z);
          if (y < 0) continue;
          if (y < island.top - 6) continue;
          const nx = (x - island.cx) / island.rx;
          const nz = (z - island.cz) / island.rz;
          if (Math.sqrt(nx * nx + nz * nz) > minRim) continue;
          if (placedSpots.some((s) => Math.abs(s[0] - x) < 4 && Math.abs(s[1] - z) < 4)) continue;
          placedSpots.push([x, z]);
          return { x, y, z };
        }
        return null;
      };

      for (let g = 0; g < island.glowcaps; g += 1) {
        const s = spot(0.82);
        if (!s) continue;
        const height = 1 + (g % 2);
        for (let h = 1; h <= height; h += 1) this.data[this.index(s.x, s.y + h, s.z)] = B.GLOWCAP;
      }
      for (let t = 0; t < island.trees; t += 1) {
        const s = spot(0.6);
        if (!s) continue;
        this.plantTree(s.x, s.y + 1, s.z, island.id === 'camp' ? 3 : 4, false);
      }

      if (island.id === 'camp') {
        this.camp = { x: island.cx, y: island.top, z: island.cz };
        this.buildCamp(island);
      }
    }

    // Beacon spires: a tall glowcap needle on each island, visible across the void.
    for (const island of ISLANDS) {
      if (island.id === 'camp') continue;
      const x = island.cx;
      const z = island.cz;
      const base = this.surfaceY(x, z);
      if (base < 0) continue;
      for (let k = 1; k <= 7; k += 1) this.data[this.index(x, base + k, z)] = k === 7 ? B.GLOWCAP : B.MOSSROCK;
    }

    this.generated = true;
    this.buildAllChunks();
  }

  plantTree(x, y, z, trunk, grown) {
    for (let i = 0; i < trunk; i += 1) {
      this.data[this.index(x, y + i, z)] = B.CLOUDWOOD;
      if (grown) this.planted.add(`${x},${y + i},${z}`);
    }
    const crownY = y + trunk;
    for (let dx = -2; dx <= 2; dx += 1) {
      for (let dz = -2; dz <= 2; dz += 1) {
        for (let dy = 0; dy <= 2; dy += 1) {
          const d = Math.abs(dx) + Math.abs(dz) + dy;
          if (d > 3) continue;
          if (dx === 0 && dz === 0 && dy < 2) continue;
          const px = x + dx;
          const py = crownY + dy;
          const pz = z + dz;
          if (this.get(px, py, pz) !== B.AIR) continue;
          this.data[this.index(px, py, pz)] = B.LEAFBLOOM;
        }
      }
    }
    this.data[this.index(x, crownY + 2, z)] = B.LEAFBLOOM;
  }

  buildCamp(island) {
    const { cx, cz } = island;
    const top = this.surfaceY(cx, cz);
    for (let x = cx - 4; x <= cx + 4; x += 1) {
      for (let z = cz - 4; z <= cz + 4; z += 1) {
        const d = Math.max(Math.abs(x - cx), Math.abs(z - cz));
        if (d > 4) continue;
        const y = this.surfaceY(x, z);
        if (y < 0) continue;
        const ring = d === 4;
        this.setRaw(x, y, z, ring ? B.BLOOMSTONE : B.LOAM);
        for (let k = 1; k <= 3; k += 1) this.setRaw(x, y + k, z, B.AIR);
      }
    }
    // Heartstone dais: 3x3 heartwood with the heartstone one step above the middle.
    const y = top;
    for (let x = cx - 1; x <= cx + 1; x += 1) {
      for (let z = cz - 1; z <= cz + 1; z += 1) {
        const edge = x === cx && z === cz ? B.HEARTWOOD : B.CLOUDWOOD;
        this.setRaw(x, y, z, edge);
        this.setRaw(x, y + 1, z, B.AIR);
        this.setRaw(x, y + 2, z, B.AIR);
      }
    }
    this.setRaw(cx, y + 1, cz, B.HEARTWOOD);
    this.heart = { x: cx, y: y + 1, z: cz, planted: false, fed: 0, bloomed: false };
    this.camp = { x: cx, y: y + 1, z: cz };
  }

  setRaw(x, y, z, kind) {
    const i = this.index(x, y, z);
    if (i >= 0) this.data[i] = kind;
  }

  /** Grow the Heart Tree over the dais: the win state, fully deterministic. */
  bloomHeart() {
    const { x, y, z } = this.heart;
    this.heart.bloomed = true;
    this.set(x, y, z, B.HEARTWOOD);
    const trunk = 7;
    for (let i = 1; i < trunk; i += 1) this.set(x, y + i, z, B.HEARTWOOD);
    for (let i = 1; i < trunk; i += 1) {
      this.set(x + 1, y + i, z, B.HEARTWOOD);
      this.set(x, y + i, z + 1, B.HEARTWOOD);
    }
    const top = y + trunk;
    for (let dx = -4; dx <= 4; dx += 1) {
      for (let dz = -4; dz <= 4; dz += 1) {
        for (let dy = -1; dy <= 3; dy += 1) {
          const d = Math.sqrt(dx * dx + dz * dz) + Math.abs(dy) * 1.15;
          if (d > 5.2) continue;
          if (d > 4.3 && Math.abs(dx) + Math.abs(dz) > 6) continue;
          const px = x + dx;
          const py = top + dy;
          const pz = z + dz;
          if (this.get(px, py, pz) !== B.AIR) continue;
          this.set(px, py, pz, (dx + dz + dy) % 5 === 0 ? B.BLOOMSTONE : (dy > 1 ? B.HEARTWOOD : B.LEAFBLOOM));
        }
      }
    }
    this.set(x, top + 3, z, B.GLOWCAP);
  }

  /** Voxel ray cast (Amanatides-Woo). Returns the first solid block and its face normal. */
  raycast(origin, direction, maxDist = 6.5) {
    let x = Math.floor(origin.x);
    let y = Math.floor(origin.y);
    let z = Math.floor(origin.z);
    const dx = direction.x;
    const dy = direction.y;
    const dz = direction.z;
    const stepX = Math.sign(dx);
    const stepY = Math.sign(dy);
    const stepZ = Math.sign(dz);
    const tDeltaX = dx === 0 ? Infinity : Math.abs(1 / dx);
    const tDeltaY = dy === 0 ? Infinity : Math.abs(1 / dy);
    const tDeltaZ = dz === 0 ? Infinity : Math.abs(1 / dz);
    let tMaxX = dx === 0 ? Infinity : ((stepX > 0 ? x + 1 - origin.x : origin.x - x) / Math.abs(dx));
    let tMaxY = dy === 0 ? Infinity : ((stepY > 0 ? y + 1 - origin.y : origin.y - y) / Math.abs(dy));
    let tMaxZ = dz === 0 ? Infinity : ((stepZ > 0 ? z + 1 - origin.z : origin.z - z) / Math.abs(dz));
    let normal = { x: 0, y: 0, z: 0 };
    let guard = 0;
    while (guard < 256) {
      guard += 1;
      const kind = this.get(x, y, z);
      if (kind !== B.AIR) {
        return { x, y, z, kind, normal, distance: Math.min(tMaxX, tMaxY, tMaxZ) };
      }
      if (tMaxX < tMaxY && tMaxX < tMaxZ) {
        if (tMaxX > maxDist) break;
        x += stepX;
        tMaxX += tDeltaX;
        normal = { x: -stepX, y: 0, z: 0 };
      } else if (tMaxY < tMaxZ) {
        if (tMaxY > maxDist) break;
        y += stepY;
        tMaxY += tDeltaY;
        normal = { x: 0, y: -stepY, z: 0 };
      } else {
        if (tMaxZ > maxDist) break;
        z += stepZ;
        tMaxZ += tDeltaZ;
        normal = { x: 0, y: 0, z: -stepZ };
      }
    }
    return null;
  }

  buildAllChunks() {
    for (let cx = 0; cx < Math.ceil(SX / CHUNK); cx += 1) {
      for (let cz = 0; cz < Math.ceil(SZ / CHUNK); cz += 1) {
        if (this.chunkHasBlocks(cx, cz)) this.buildChunk(cx, cz);
      }
    }
  }

  chunkHasBlocks(cx, cz) {
    const x0 = MIN_X + cx * CHUNK;
    const z0 = MIN_Z + cz * CHUNK;
    for (let x = x0; x < x0 + CHUNK; x += 1) {
      for (let z = z0; z < z0 + CHUNK; z += 1) {
        if (this.surfaceY(x, z) >= 0) return true;
      }
    }
    return false;
  }

  buildChunk(cx, cz) {
    const id = `${cx},${cz}`;
    const existing = this.chunks.get(id);
    if (existing) {
      for (const mesh of existing) {
        this.group.remove(mesh);
        mesh.geometry.dispose();
      }
    }
    const x0 = MIN_X + cx * CHUNK;
    const z0 = MIN_Z + cz * CHUNK;
    const buckets = new Map(); // kind -> {side: arrays, top: arrays}
    const bucket = (kind) => {
      let b = buckets.get(kind);
      if (!b) {
        b = { side: { pos: [], nor: [], uv: [], col: [] }, top: { pos: [], nor: [], uv: [], col: [] } };
        buckets.set(kind, b);
      }
      return b;
    };

    for (let x = x0; x < x0 + CHUNK; x += 1) {
      for (let z = z0; z < z0 + CHUNK; z += 1) {
        for (let y = MIN_Y; y <= MAX_Y; y += 1) {
          const kind = this.get(x, y, z);
          if (kind === B.AIR) continue;
          const b = bucket(kind);
          for (const face of FACES) {
            const nx = x + face.n[0];
            const ny = y + face.n[1];
            const nz = z + face.n[2];
            if (this.isSolid(nx, ny, nz)) continue;
            const target = face.key === 'top' ? b.top : b.side;
            const shade = FACE_SHADE[face.key];
            for (let i = 0; i < 4; i += 1) {
              const c = face.corners[i];
              target.pos.push(x + c[0], y + c[1], z + c[2]);
              target.nor.push(face.n[0], face.n[1], face.n[2]);
              target.uv.push(UVS[i][0], UVS[i][1]);
              target.col.push(shade, shade, shade);
            }
          }
        }
      }
    }

    const meshes = [];
    for (const [kind, b] of buckets) {
      meshes.push(...this.buildGeometry(b.side, this.materials[kind], 'side'));
      meshes.push(...this.buildGeometry(b.top, this.materials[kind], 'top'));
    }
    this.chunks.set(id, meshes);
  }

  buildGeometry(arrays, material, tag) {
    if (arrays.pos.length === 0) return [];
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(arrays.pos, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(arrays.nor, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(arrays.uv, 2));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(arrays.col, 3));
    const count = arrays.pos.length / 3;
    const index = [];
    for (let i = 0; i < count; i += 4) index.push(i, i + 1, i + 2, i, i + 2, i + 3);
    geometry.setIndex(index);
    geometry.computeBoundingSphere();
    const useTop = tag === 'top' && material.userData.topMap;
    let mat = material;
    if (useTop) {
      if (!material.userData.topMaterial) {
        material.userData.topMaterial = material.clone();
        material.userData.topMaterial.map = material.userData.topMap;
        material.userData.topMaterial.needsUpdate = true;
      }
      mat = material.userData.topMaterial;
    }
    const mesh = new THREE.Mesh(geometry, mat);
    mesh.frustumCulled = true;
    mesh.matrixAutoUpdate = false;
    this.group.add(mesh);
    return [mesh];
  }

  /** Rebuild chunks touched since the last frame (at most a few per frame). */
  update() {
    let budget = 6;
    for (const id of this.dirty) {
      if (budget <= 0) break;
      const [cx, cz] = id.split(',').map(Number);
      this.buildChunk(cx, cz);
      this.dirty.delete(id);
      budget -= 1;
    }
  }
}
