// The eight block kinds of Verdant Drift and the little procedural paintings that
// give each one its face. No image files: every texel is drawn here on a 16x16 canvas.
import * as THREE from "three";
import { mulberry32 } from "./random.js";

export const B = {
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

export const BLOCKS = [
  null,
  {
    id: B.LOAM, key: "loam", label: "Loam", solid: true, color: 0x6f5236, spark: 0x86b06a,
    top: "loamTop", side: "loamSide", bottom: "loamSide",
    drop: { item: "loam", count: 1 }, bonus: { seed: "bloom", chance: 0.22 },
  },
  {
    id: B.MOSSROCK, key: "mossrock", label: "Mossrock", solid: true, color: 0x6b7263, spark: 0x9aa98c,
    top: "mossTop", side: "mossSide", bottom: "mossSide",
    drop: { item: "mossrock", count: 1 }, bonus: { seed: "cloud", chance: 0.18 },
  },
  {
    id: B.BLOOMSTONE, key: "bloomstone", label: "Bloomstone", solid: true, color: 0xb57a63, spark: 0xe6a07e,
    top: "bloomTop", side: "bloomSide", bottom: "bloomSide",
    drop: { item: "bloomstone", count: 1 }, bonus: { seed: "bloom", chance: 0.5 },
  },
  {
    id: B.GLOWCAP, key: "glowcap", label: "Glowcap", solid: true, color: 0x69d6bd, spark: 0x9bffe9,
    top: "glowTop", side: "glowSide", bottom: "glowSide", emissive: 0x2b8d7f,
    drop: { item: "glowcap", count: 1 }, bonus: { spore: 1, dew: 1 },
  },
  {
    id: B.CLOUDWOOD, key: "cloudwood", label: "Cloudwood", solid: true, color: 0xc8a97c, spark: 0xe8d3a8,
    top: "woodTop", side: "woodSide", bottom: "woodTop",
    drop: { item: "cloudwood", count: 1 }, bonus: { seed: "cloud", chance: 0.1 },
  },
  {
    id: B.LEAFBLOOM, key: "leafbloom", label: "Leafbloom", solid: true, color: 0x70a95d, spark: 0x9fdc7f,
    top: "leafTop", side: "leafSide", bottom: "leafSide",
    drop: { item: "leafbloom", count: 1 }, bonus: { seed: "cloud", chance: 0.14 },
  },
  {
    id: B.HEARTWOOD, key: "heartwood", label: "Heartwood", solid: true, color: 0xcf9a54, spark: 0xffd98a,
    top: "heartTop", side: "heartSide", bottom: "heartTop", emissive: 0x59340f, protected: true,
  },
  {
    id: B.SKYSTONE, key: "skystone", label: "Skystone", solid: true, color: 0x8fa7b5, spark: 0xc9e3ee,
    top: "skyTop", side: "skySide", bottom: "skySide",
    drop: { item: "skystone", count: 1 }, bonus: {},
  },
];

export const BLOCK_BY_KEY = Object.fromEntries(BLOCKS.filter(Boolean).map((b) => [b.key, b]));

const SHADES = {
  loamSide: ["#5b422d", "#6d5038", "#7d5e42"],
  loamTop: ["#40643c", "#4e7545", "#5e8851"],
  mossSide: ["#525c50", "#646e5f", "#7a8570"],
  mossTop: ["#4e6b4c", "#5d7d57", "#729469"],
  bloomSide: ["#87614f", "#9b7460", "#b28a74"],
  bloomTop: ["#a4745f", "#b98770", "#d2a288"],
  glowSide: ["#2f6f6a", "#3d8f86", "#59b5a8"],
  glowTop: ["#4fbfae", "#6fdcc9", "#a8fff0"],
  woodSide: ["#a4855c", "#bb9a6e", "#d4b486"],
  woodTop: ["#9a7d57", "#b19368", "#cbb083"],
  leafTop: ["#3d6235", "#4c7541", "#5e8c4f"],
  leafSide: ["#36572f", "#446738", "#537d45"],
  heartSide: ["#96652f", "#b17c3d", "#cf9a54"],
  heartTop: ["#b68244", "#d6a55d", "#f1c67c"],
  skySide: ["#6b8393", "#7f99a9", "#9db8c7"],
  skyTop: ["#8299a9", "#9bb4c4", "#bfd6e2"],
};

function paint(name, seed) {
  const size = 16;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  const rng = mulberry32(seed);
  const shades = SHADES[name];
  ctx.fillStyle = shades[1];
  ctx.fillRect(0, 0, size, size);

  // Pebbles / grain: a scattering of darker and lighter squares.
  for (let i = 0; i < 44; i += 1) {
    const x = Math.floor(rng() * size);
    const y = Math.floor(rng() * size);
    const shade = rng();
    ctx.fillStyle = shade < 0.34 ? shades[0] : shade > 0.72 ? shades[2] : shades[1];
    ctx.globalAlpha = 0.55 + rng() * 0.45;
    ctx.fillRect(x, y, rng() > 0.82 ? 2 : 1, 1);
  }
  ctx.globalAlpha = 1;

  if (name === "loamTop" || name === "mossTop" || name === "leafTop") {
    for (let i = 0; i < 14; i += 1) {
      const x = Math.floor(rng() * size);
      const y = Math.floor(rng() * size);
      ctx.fillStyle = rng() > 0.5 ? shades[2] : shades[0];
      ctx.fillRect(x, y, 1, 2 + Math.floor(rng() * 2));
    }
  }

  if (name === "mossSide" || name === "mossTop") {
    ctx.strokeStyle = shades[0];
    ctx.globalAlpha = 0.55;
    for (let i = 0; i < 3; i += 1) {
      ctx.beginPath();
      let x = rng() * size;
      let y = rng() * size;
      ctx.moveTo(x, y);
      for (let s = 0; s < 4; s += 1) {
        x += (rng() - 0.5) * 6;
        y += 2 + rng() * 2;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  if (name === "bloomSide" || name === "bloomTop") {
    ctx.fillStyle = "#f0d6a4";
    for (let i = 0; i < 5; i += 1) {
      ctx.globalAlpha = 0.7;
      ctx.fillRect(Math.floor(rng() * 14), Math.floor(rng() * 14), 1, 1);
    }
    ctx.globalAlpha = 1;
  }

  if (name === "glowSide" || name === "glowTop") {
    ctx.fillStyle = "#d8fff7";
    for (let i = 0; i < 4; i += 1) {
      const x = 2 + Math.floor(rng() * 12);
      const y = 2 + Math.floor(rng() * 12);
      ctx.globalAlpha = 0.85;
      ctx.fillRect(x, y, 1, 2);
      ctx.fillRect(x - 1, y + 1, 3, 1);
    }
    ctx.globalAlpha = 1;
    ctx.strokeStyle = "#2a655f";
    ctx.strokeRect(0.5, 0.5, size - 1, size - 1);
  }

  if (name === "woodSide") {
    ctx.strokeStyle = shades[0];
    ctx.globalAlpha = 0.6;
    for (let x = 2; x < size; x += 4) {
      ctx.beginPath();
      ctx.moveTo(x + 0.5, 0);
      ctx.lineTo(x + 0.5 + (rng() - 0.5) * 2, size);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  if (name === "woodTop" || name === "heartTop") {
    ctx.strokeStyle = shades[0];
    ctx.globalAlpha = 0.65;
    for (let r = 3; r <= 7; r += 2) {
      ctx.beginPath();
      ctx.arc(8, 8, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  if (name === "heartSide" || name === "heartTop") {
    ctx.fillStyle = "#ffe3a0";
    ctx.globalAlpha = 0.75;
    for (let i = 0; i < 3; i += 1) {
      ctx.fillRect(3 + Math.floor(rng() * 9), 4 + Math.floor(rng() * 8), 1, 3);
    }
    ctx.globalAlpha = 1;
  }

  if (name === "skyTop" || name === "skySide") {
    ctx.fillStyle = "#eafaff";
    for (let i = 0; i < 4; i += 1) {
      ctx.globalAlpha = 0.5;
      ctx.fillRect(Math.floor(rng() * 15), Math.floor(rng() * 15), 1, 1);
    }
    ctx.globalAlpha = 1;
  }

  // A slightly darker rim keeps neighbouring cubes readable at a distance.
  ctx.globalAlpha = 0.2;
  ctx.fillStyle = "#0d1712";
  ctx.fillRect(0, 0, size, 1);
  ctx.fillRect(0, 0, 1, size);
  ctx.fillRect(0, size - 1, size, 1);
  ctx.fillRect(size - 1, 0, 1, size);
  ctx.globalAlpha = 1;
  return canvas;
}

export function createBlockArt() {
  const cache = new Map();
  const canvasFor = (name) => {
    if (!cache.has(name)) cache.set(name, paint(name, 913 + name.length * 7919));
    return cache.get(name);
  };
  const geometry = new THREE.BoxGeometry(1, 1, 1);
  const art = new Map();
  for (const def of BLOCKS) {
    if (!def) continue;
    const sheets = { top: def.top, side: def.side, bottom: def.bottom };
    const materials = new Map();
    for (const [face, texName] of Object.entries(sheets)) {
      if (materials.has(face)) continue;
      const texture = new THREE.CanvasTexture(canvasFor(texName));
      texture.magFilter = THREE.NearestFilter;
      texture.minFilter = THREE.NearestMipmapNearestFilter;
      texture.colorSpace = THREE.SRGBColorSpace;
      const mat = new THREE.MeshLambertMaterial({ map: texture });
      if (def.emissive) {
        mat.emissive = new THREE.Color(def.emissive);
        mat.emissiveIntensity = 0.55;
      }
      materials.set(face, mat);
    }
    const side = materials.get("side");
    art.set(def.id, {
      geometry,
      materials: [side, side, materials.get("top"), materials.get("bottom"), side, side],
    });
  }
  return art;
}

export function isSolid(id) {
  const def = BLOCKS[id];
  return Boolean(def && def.solid);
}
