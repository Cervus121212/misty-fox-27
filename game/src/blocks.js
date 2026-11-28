// Block palette, procedural textures and the instanced voxel renderer.
// No image files: every texture is painted into a canvas at load time.

import * as THREE from 'three';
import { makeRng } from './random.js';

export const BLOCK = {
  AIR: 0,
  LOAM: 1,
  MOSSROCK: 2,
  BLOOMSTONE: 3,
  GLOWCAP: 4,
  CLOUDWOOD: 5,
  LEAFBLOOM: 6,
  HEARTWOOD: 7,
  SKYSTONE: 8,
};

export const KINDS = {
  loam: {
    id: BLOCK.LOAM, label: 'Loam', block: true,
    base: '#5f7f3c', top: '#7fae4c', dark: '#3d5528', accent: '#b6d477',
    emissive: 0x000000, seedChanceOnMine: 0.5, gives: 'loam',
  },
  mossrock: {
    id: BLOCK.MOSSROCK, label: 'Mossrock', block: true,
    base: '#6d7a70', top: '#7d8f78', dark: '#485349', accent: '#9fb79a',
    emissive: 0x000000, gives: 'loam',
  },
  bloomstone: {
    id: BLOCK.BLOOMSTONE, label: 'Bloomstone', block: true,
    base: '#a86f9d', top: '#c08ab0', dark: '#6e4368', accent: '#ffc2ee',
    emissive: 0x2a0a24, gives: 'bloomstone',
  },
  glowcap: {
    id: BLOCK.GLOWCAP, label: 'Glowcap', block: true,
    base: '#3f8f86', top: '#66d8c2', dark: '#235c58', accent: '#c8fff2',
    emissive: 0x1d6b5e, gives: 'glowcap',
  },
  cloudwood: {
    id: BLOCK.CLOUDWOOD, label: 'Cloudwood', block: true,
    base: '#a8835f', top: '#c09a6f', dark: '#6f5540', accent: '#e5c49a',
    emissive: 0x000000, gives: 'cloudwood',
  },
  leafbloom: {
    id: BLOCK.LEAFBLOOM, label: 'Leafbloom', block: true,
    base: '#4f9b58', top: '#6dc46b', dark: '#2f5f36', accent: '#d6ffb0',
    emissive: 0x081a08, gives: 'leafbloom',
  },
  heartwood: {
    id: BLOCK.HEARTWOOD, label: 'Heartwood', block: true,
    base: '#c76f9a', top: '#e393b6', dark: '#7d3d5c', accent: '#ffe0ee',
    emissive: 0x3a0c23, gives: null,
  },
  skystone: {
    id: BLOCK.SKYSTONE, label: 'Skystone', block: true,
    base: '#5c6f9e', top: '#7689b8', dark: '#39435f', accent: '#b9c8f0',
    emissive: 0x070d20, gives: null,
  },
};

export const KIND_BY_ID = Object.fromEntries(
  Object.entries(KINDS).map(([name, def]) => [def.id, { name, ...def }]),
);

function textureCanvas() {
  const canvas = document.createElement('canvas');
  canvas.width = 32;
  canvas.height = 32;
  return canvas;
}

// Paint a 32x32 block face: base tone, per-pixel grain, then a detail pass that
// gives each kind its own read at a glance.
function paintTexture(kind, face) {
  const canvas = textureCanvas();
  const ctx = canvas.getContext('2d');
  const rng = makeRng((kind.id * 977 + (face === 'top' ? 13 : face === 'bottom' ? 29 : 47)) >>> 0);
  const base = face === 'top' ? kind.top : face === 'bottom' ? kind.dark : kind.base;
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 32, 32);

  for (let i = 0; i < 260; i += 1) {
    const x = Math.floor(rng.next() * 32);
    const y = Math.floor(rng.next() * 32);
    const size = rng.chance(0.55) ? 1 : 2;
    const shade = rng.float(-0.16, 0.16);
    ctx.fillStyle = shadeColor(base, shade);
    ctx.fillRect(x, y, size, size);
  }

  switch (kind.id) {
    case BLOCK.LOAM: {
      // grass blades on top, flecks of soil on the sides
      ctx.fillStyle = kind.accent;
      for (let i = 0; i < 26; i += 1) {
        const x = rng.int(1, 30);
        const y = rng.int(1, 30);
        ctx.fillRect(x, y, 1, rng.int(1, 3));
      }
      break;
    }
    case BLOCK.MOSSROCK: {
      ctx.strokeStyle = 'rgba(40, 52, 42, 0.55)';
      ctx.lineWidth = 1;
      for (let i = 0; i < 4; i += 1) {
        ctx.beginPath();
        const x = rng.int(2, 30);
        const y = rng.int(2, 30);
        ctx.moveTo(x, y);
        ctx.lineTo(x + rng.int(-8, 8), y + rng.int(-7, 7));
        ctx.stroke();
      }
      break;
    }
    case BLOCK.BLOOMSTONE: {
      for (let i = 0; i < 5; i += 1) {
        const x = rng.int(3, 27);
        const y = rng.int(3, 27);
        ctx.fillStyle = kind.accent;
        ctx.fillRect(x, y, 3, 3);
        ctx.fillStyle = 'rgba(255,255,255,0.7)';
        ctx.fillRect(x + 1, y + 1, 1, 1);
      }
      break;
    }
    case BLOCK.GLOWCAP: {
      const grad = ctx.createRadialGradient(16, 16, 2, 16, 16, 22);
      grad.addColorStop(0, '#e8fff8');
      grad.addColorStop(0.45, kind.top);
      grad.addColorStop(1, kind.dark);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 32, 32);
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      for (let i = 0; i < 4; i += 1) {
        ctx.beginPath();
        ctx.moveTo(rng.int(6, 26), rng.int(4, 12));
        ctx.lineTo(rng.int(10, 24), rng.int(18, 28));
        ctx.lineTo(rng.int(6, 26), rng.int(20, 30));
        ctx.fill();
      }
      break;
    }
    case BLOCK.CLOUDWOOD: {
      ctx.fillStyle = kind.dark;
      for (let i = 0; i < 6; i += 1) {
        ctx.fillRect(rng.int(0, 30), 0, 1, 32);
      }
      ctx.fillStyle = kind.accent;
      for (let i = 0; i < 10; i += 1) {
        ctx.fillRect(rng.int(0, 30), rng.int(0, 31), 2, 1);
      }
      break;
    }
    case BLOCK.LEAFBLOOM: {
      ctx.fillStyle = kind.accent;
      for (let i = 0; i < 14; i += 1) {
        ctx.fillRect(rng.int(0, 30), rng.int(0, 30), rng.int(1, 3), rng.int(1, 2));
      }
      ctx.fillStyle = 'rgba(255, 226, 130, 0.5)';
      for (let i = 0; i < 3; i += 1) {
        ctx.fillRect(rng.int(4, 28), rng.int(4, 28), 2, 2);
      }
      break;
    }
    case BLOCK.HEARTWOOD: {
      ctx.strokeStyle = kind.accent;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(16, 16, 8, 0.4, 5.2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(16, 16, 4, 2.4, 8.0);
      ctx.stroke();
      break;
    }
    case BLOCK.SKYSTONE: {
      ctx.fillStyle = 'rgba(210, 225, 255, 0.75)';
      for (let i = 0; i < 9; i += 1) {
        ctx.fillRect(rng.int(1, 30), rng.int(1, 30), 1, 1);
      }
      break;
    }
    default:
      break;
  }

  // soft inner rim for a hand-cut voxel edge
  ctx.strokeStyle = 'rgba(20, 26, 18, 0.18)';
  ctx.lineWidth = 1;
  ctx.strokeRect(0.5, 0.5, 31, 31);

  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestMipmapNearestFilter;
  tex.generateMipmaps = true;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function shadeColor(hex, amount) {
  const c = new THREE.Color(hex);
  c.offsetHSL(0, 0, amount);
  return `#${c.getHexString()}`;
}

const materialCache = new Map();

function blockMaterials(kind) {
  if (materialCache.has(kind.id)) return materialCache.get(kind.id);
  const side = paintTexture(kind, 'side');
  const top = paintTexture(kind, 'top');
  const bottom = paintTexture(kind, 'bottom');
  const make = (map) => new THREE.MeshLambertMaterial({
    map,
    emissive: kind.emissive,
    emissiveIntensity: kind.emissive ? 1 : 0,
  });
  const mats = [make(side), make(side), make(top), make(bottom), make(side), make(side)];
  materialCache.set(kind.id, mats);
  return mats;
}

const geometry = new THREE.BoxGeometry(1, 1, 1);
const dummy = new THREE.Object3D();
const tint = new THREE.Color();

// Renders the voxel map as one InstancedMesh per block kind, showing only blocks
// that touch air (surface culling keeps a 3-island world cheap to draw).
export class VoxelRenderer {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.name = 'voxels';
    scene.add(this.group);
    this.meshes = new Map();
    this.sporeGroup = new THREE.Group();
    this.sporeGroup.name = 'sunspores';
    scene.add(this.sporeGroup);
    this.sporeMeshes = new Map();
    this.sporeMaterial = new THREE.MeshBasicMaterial({
      color: 0xa9ffe0, transparent: true, opacity: 0.95,
    });
    this.sporeCoreMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.highlight = this.makeHighlight();
    scene.add(this.highlight);
    this.dirty = true;
  }

  makeHighlight() {
    const geo = new THREE.BoxGeometry(1.006, 1.006, 1.006);
    const edges = new THREE.EdgesGeometry(geo);
    const line = new THREE.LineSegments(
      edges,
      new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55 }),
    );
    line.visible = false;
    line.name = 'block-highlight';
    return line;
  }

  markDirty() {
    this.dirty = true;
  }

  rebuild(world) {
    for (const mesh of this.meshes.values()) {
      this.group.remove(mesh);
      mesh.dispose();
    }
    this.meshes.clear();

    const buckets = new Map();
    world.forEachSurface((x, y, z, id) => {
      let list = buckets.get(id);
      if (!list) {
        list = [];
        buckets.set(id, list);
      }
      list.push([x, y, z]);
    });

    for (const [id, keys] of buckets) {
      const kind = KIND_BY_ID[id];
      if (!kind || !kind.block) continue;
      const mesh = new THREE.InstancedMesh(geometry, blockMaterials(kind), keys.length);
      mesh.name = `blocks-${kind.name}`;
      mesh.instanceMatrix.setUsage(THREE.StaticDrawUsage);
      mesh.receiveShadow = false;
      let i = 0;
      for (const [x, y, z] of keys) {
        dummy.position.set(x, y, z);
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
        // tiny tonal variation so flat faces still read as carved stone
        const n = ((x * 73856093) ^ (y * 19349663) ^ (z * 83492791)) >>> 0;
        const shade = 0.9 + ((n % 1000) / 1000) * 0.2;
        tint.setRGB(shade, shade, shade);
        mesh.setColorAt(i, tint);
        i += 1;
      }
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.computeBoundingSphere();
      this.group.add(mesh);
      this.meshes.set(id, mesh);
    }
    this.dirty = false;
  }

  // Floating sunspore crystals: octahedra bobbing above their glowcap.
  syncSpores(world, time) {
    const active = world.sunspores;
    for (const [key, mesh] of [...this.sporeMeshes]) {
      if (!active.has(key)) {
        this.sporeGroup.remove(mesh);
        this.sporeMeshes.delete(key);
      }
    }
    for (const key of active) {
      if (this.sporeMeshes.has(key)) continue;
      const [x, y, z] = key.split(',').map(Number);
      const holder = new THREE.Group();
      const outer = new THREE.Mesh(new THREE.OctahedronGeometry(0.34), this.sporeMaterial);
      const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.15), this.sporeCoreMaterial);
      holder.add(outer, core);
      holder.position.set(x, y + 1.15, z);
      holder.userData.baseY = y + 1.15;
      holder.userData.phase = (x * 0.7 + z * 1.3) % Math.PI;
      this.sporeGroup.add(holder);
      this.sporeMeshes.set(key, holder);
    }
    for (const mesh of this.sporeMeshes.values()) {
      const t = time * 1.6 + mesh.userData.phase;
      mesh.position.y = mesh.userData.baseY + Math.sin(t) * 0.18;
      mesh.rotation.y = t * 0.7;
      mesh.rotation.x = Math.sin(t * 0.5) * 0.2;
    }
  }

  setHighlight(hit) {
    if (!hit || !hit.block) {
      this.highlight.visible = false;
      return;
    }
    this.highlight.visible = true;
    this.highlight.position.set(hit.x, hit.y, hit.z);
  }

  dispose() {
    for (const mesh of this.meshes.values()) {
      this.group.remove(mesh);
      mesh.dispose();
    }
    this.meshes.clear();
    this.scene.remove(this.group);
    this.scene.remove(this.sporeGroup);
    this.scene.remove(this.highlight);
  }
}
