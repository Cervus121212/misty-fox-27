import * as THREE from '../vendor/three.min.js';
import { BLOCK, BLOCK_COLOR } from './config.js';
import { makeRng } from './random.js';

const TYPES = [1,2,3,4,5,6,7,8,9];
const CAP = 40000;

export class World {
  constructor(scene) {
    this.scene = scene;
    this.blocks = new Map(); // key -> type
    this.meshes = {}; // type -> InstancedMesh
    this.positionsByType = {};
    for (const t of TYPES) {
      const geo = new THREE.BoxGeometry(1, 1, 1);
      const mat = new THREE.MeshLambertMaterial({ color: BLOCK_COLOR[t] });
      const m = new THREE.InstancedMesh(geo, mat, CAP);
      m.count = 0;
      m.castShadow = false;
      m.receiveShadow = true;
      scene.add(m);
      this.meshes[t] = m;
      this.positionsByType[t] = [];
    }
    this.heartstone = { x: 0, y: 1, z: 0 };
    this.camp = { x: -20, y: 3, z: 0 };
    this.seed = 20261128;
  }

  key(x, y, z) { return `${x},${y},${z}`; }
  get(x, y, z) {
    return this.blocks.get(this.key(x,y,z)) ?? 0;
  }
  set(x, y, z, type) {
    const k = this.key(x,y,z);
    if (type === 0) this.blocks.delete(k); else this.blocks.set(k, type);
  }

  generate(seed) {
    this.seed = seed;
    this.blocks.clear();
    const rng = makeRng(seed);
    const islands = [
      { cx: -20, cz: 0, rx: 7, rz: 5 },
      { cx: 0, cz: 0, rx: 8, rz: 6 },
      { cx: 20, cz: 0, rx: 7, rz: 5 },
    ];
    for (const isl of islands) {
      for (let dx = -isl.rx; dx <= isl.rx; dx++) {
        for (let dz = -isl.rz; dz <= isl.rz; dz++) {
          const nx = dx / isl.rx, nz = dz / isl.rz;
          if (nx*nx + nz*nz > 1) continue;
          const x = isl.cx + dx;
          const z = isl.cz + dz;
          // top layer
          this.set(x, 0, z, BLOCK.LOAM);
          // subsurface
          this.set(x, -1, z, BLOCK.MOSSROCK);
          this.set(x, -2, z, BLOCK.SKYSTONE);
          if (rng() < 0.35) this.set(x, -3, z, BLOCK.SKYSTONE);
          // bloomstone patches
          if (rng() < 0.08) this.set(x, 0, z, BLOCK.BLOOMSTONE);
          // glowcaps on edges/top
          if (rng() < 0.06) this.set(x, 1, z, BLOCK.GLOWCAP);
        }
      }
    }
    // heartstone on middle island center
    this.set(this.heartstone.x, this.heartstone.y, this.heartstone.z, BLOCK.HEARTSTONE);
    // ensure loam under heartstone
    this.set(this.heartstone.x, 0, this.heartstone.z, BLOCK.LOAM);
    this.rebuild();
  }

  rebuild() {
    // collect positions per type
    const byType = {};
    for (const t of TYPES) byType[t] = [];
    for (const [k, t] of this.blocks) {
      const [x,y,z] = k.split(',').map(Number);
      if (!byType[t]) byType[t] = [];
      byType[t].push({ x, y, z });
    }
    const dummy = new THREE.Object3D();
    for (const t of TYPES) {
      const arr = byType[t] || [];
      this.positionsByType[t] = arr;
      const m = this.meshes[t];
      m.count = arr.length;
      for (let i = 0; i < arr.length; i++) {
        dummy.position.set(arr[i].x, arr[i].y, arr[i].z);
        dummy.updateMatrix();
        m.setMatrixAt(i, dummy.matrix);
      }
      m.instanceMatrix.needsUpdate = true;
    }
  }

  hasBlock(x, y, z) {
    return this.get(Math.floor(x), Math.floor(y), Math.floor(z)) !== 0;
  }

  // collision: returns true if position overlaps solid
  collides(px, py, pz, radius = 0.3, height = 1.7) {
    const minx = Math.floor(px - radius);
    const maxx = Math.floor(px + radius);
    const miny = Math.floor(py);
    const maxy = Math.floor(py + height);
    const minz = Math.floor(pz - radius);
    const maxz = Math.floor(pz + radius);
    for (let x = minx; x <= maxx; x++)
      for (let y = miny; y <= maxy; y++)
        for (let z = minz; z <= maxz; z++) {
          if (this.get(x,y,z) !== 0) return true;
        }
    return false;
  }
}
