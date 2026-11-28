// Procedural pixel-art textures and materials for the eight Verdant Drift block kinds.
// Nothing is loaded from disk or the network: every tile is painted on a 16x16 canvas
// from a seeded hash, so the look is identical on every run.

import * as THREE from 'three';
import { B, BLOCK_ORDER } from './config.js';
import { hash3, mulberry32 } from './random.js';

const TILE = 16;

/** Base palette per block: top, side, and a speckle colour. */
const PALETTE = {
  [B.LOAM]: { top: '#5c7f3a', side: '#63482f', speck: '#7d5c3a', rim: '#476327' },
  [B.MOSSROCK]: { top: '#4d7a5a', side: '#4a5751', speck: '#5f8f6b', rim: '#33493d' },
  [B.BLOOMSTONE]: { top: '#c06a8f', side: '#8a4a68', speck: '#ffd9e6', rim: '#6b3550' },
  [B.GLOWCAP]: { top: '#7ef3d8', side: '#2fbfae', speck: '#d9fff6', rim: '#1b7f7c' },
  [B.CLOUDWOOD]: { top: '#c9b393', side: '#a88c69', speck: '#e7d8bd', rim: '#7d6448' },
  [B.LEAFBLOOM]: { top: '#86d36a', side: '#5fae57', speck: '#c9f39a', rim: '#3f7f42' },
  [B.HEARTWOOD]: { top: '#e8a0a8', side: '#a3525f', speck: '#ffe3d0', rim: '#70313d' },
  [B.SKYSTONE]: { top: '#9aa6bd', side: '#7a869e', speck: '#c3cddd', rim: '#5d687e' },
};

/** A canvas texture painted from a seeded pixel function. */
function paint(kind, face, seed) {
  const canvas = document.createElement('canvas');
  canvas.width = TILE;
  canvas.height = TILE;
  const ctx = canvas.getContext('2d');
  const pal = PALETTE[kind];
  const rng = mulberry32(seed ^ (kind * 2654435761));
  ctx.fillStyle = face === 'top' ? pal.top : pal.side;
  ctx.fillRect(0, 0, TILE, TILE);

  // Grain: one hash-driven speck per pixel keeps the tile noisy but deterministic.
  for (let y = 0; y < TILE; y += 1) {
    for (let x = 0; x < TILE; x += 1) {
      const n = hash3(x, y, kind * 7 + (face === 'top' ? 1 : 3), seed);
      if (n > 0.78) {
        ctx.fillStyle = pal.speck;
        ctx.globalAlpha = 0.55 + n * 0.35;
        ctx.fillRect(x, y, 1, 1);
        ctx.globalAlpha = 1;
      } else if (n < 0.16) {
        ctx.fillStyle = pal.rim;
        ctx.globalAlpha = 0.5;
        ctx.fillRect(x, y, 1, 1);
        ctx.globalAlpha = 1;
      }
    }
  }

  if (kind === B.LOAM) {
    // Grass blades on top, root flecks on the side.
    for (let i = 0; i < 10; i += 1) {
      const x = Math.floor(rng() * TILE);
      const y = Math.floor(rng() * TILE);
      ctx.fillStyle = rng() > 0.5 ? '#7fa94a' : '#3f5c26';
      ctx.fillRect(x, y, 1, face === 'top' ? 2 : 1);
    }
  } else if (kind === B.GLOWCAP) {
    // Crystal facets: bright core with darker shards.
    ctx.fillStyle = '#eafffb';
    ctx.fillRect(6, 4, 4, 8);
    ctx.fillStyle = '#8ef7e2';
    ctx.fillRect(5, 6, 6, 3);
    ctx.fillStyle = '#1f8f8c';
    ctx.fillRect(6, 11, 4, 2);
  } else if (kind === B.CLOUDWOOD) {
    // Growth rings on the cut ends, fine vertical grain on the sides.
    if (face === 'top' || face === 'bottom') {
      ctx.strokeStyle = '#8d7350';
      ctx.beginPath();
      ctx.arc(8, 8, 5.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(8, 8, 2.5, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      for (let x = 2; x < TILE; x += 4) {
        ctx.fillStyle = '#8d7350';
        ctx.globalAlpha = 0.45;
        ctx.fillRect(x, 0, 1, TILE);
        ctx.globalAlpha = 1;
      }
    }
  } else if (kind === B.HEARTWOOD) {
    // A softly pulsing heart scar on every face.
    ctx.fillStyle = '#ffe9e0';
    ctx.fillRect(7, 5, 2, 2);
    ctx.fillRect(5, 6, 6, 4);
    ctx.fillRect(6, 10, 4, 2);
    ctx.fillStyle = '#7d2f3d';
    ctx.fillRect(7, 7, 2, 2);
  } else if (kind === B.BLOOMSTONE) {
    for (let i = 0; i < 6; i += 1) {
      ctx.fillStyle = '#ffe0ec';
      ctx.fillRect(Math.floor(rng() * TILE), Math.floor(rng() * TILE), 2, 1);
    }
  } else if (kind === B.SKYSTONE) {
    ctx.strokeStyle = '#5b6579';
    ctx.globalAlpha = 0.6;
    ctx.beginPath();
    ctx.moveTo(2, 11);
    ctx.lineTo(8, 3);
    ctx.lineTo(13, 9);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

/**
 * Build one material per block kind, plus the shared overlay materials.
 * Faces of a kind share their texture but top gets its own tile.
 */
export function createBlockMaterials(seed) {
  const materials = {};
  for (const kind of BLOCK_ORDER) {
    const top = paint(kind, 'top', seed);
    const side = paint(kind, 'side', seed);
    const glow = kind === B.GLOWCAP || kind === B.HEARTWOOD || kind === B.BLOOMSTONE;
    materials[kind] = new THREE.MeshLambertMaterial({
      map: side,
      vertexColors: true,
      emissive: glow ? new THREE.Color(PALETTE[kind].side).multiplyScalar(0.35) : 0x000000,
    });
    materials[kind].userData.topMap = top;
    materials[kind].userData.sideMap = side;
  }
  return materials;
}

/** A vertex colour per face direction: cheap ambient occlusion baked into geometry. */
export const FACE_SHADE = {
  top: 1.0,
  bottom: 0.52,
  north: 0.82,
  south: 0.74,
  east: 0.88,
  west: 0.68,
};

/** Colour a particle burst should use for a broken block. */
export function blockColor(kind) {
  const pal = PALETTE[kind] ?? PALETTE[B.LOAM];
  return new THREE.Color(pal.speck);
}

/** A flat material for growth-stage meshes (sprout, sapling, young tree). */
export function createGrowthMaterials() {
  return {
    stem: new THREE.MeshLambertMaterial({ color: '#8a6a44', flatShading: true }),
    leaf: new THREE.MeshLambertMaterial({ color: '#7ad06a', flatShading: true, emissive: new THREE.Color('#204a1c') }),
    bud: new THREE.MeshLambertMaterial({ color: '#c9f39a', flatShading: true, emissive: new THREE.Color('#315c22') }),
  };
}
