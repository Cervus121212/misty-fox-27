// Verdant Drift: tuning, world layout and block ids in one place.

/** Fixed default seed so the islands are the same on every load. */
export const DEFAULT_SEED = 20261128;

/** Voxel ids. Air is 0 so a falsy lookup means "nothing here". */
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

/** The eight kinds, in dossier-friendly order, with their display names. */
export const BLOCK_ORDER = [B.LOAM, B.MOSSROCK, B.BLOOMSTONE, B.GLOWCAP, B.CLOUDWOOD, B.LEAFBLOOM, B.HEARTWOOD, B.SKYSTONE];

export const BLOCK = {
  [B.LOAM]: { name: 'loam', label: 'Loam', hardness: 1.6, seedbed: true },
  [B.MOSSROCK]: { name: 'mossrock', label: 'Mossrock', hardness: 2.4 },
  [B.BLOOMSTONE]: { name: 'bloomstone', label: 'Bloomstone', hardness: 2.0 },
  [B.GLOWCAP]: { name: 'glowcap crystal', label: 'Glowcap', hardness: 1.2, glow: true },
  [B.CLOUDWOOD]: { name: 'cloudwood', label: 'Cloudwood', hardness: 1.4 },
  [B.LEAFBLOOM]: { name: 'leafbloom', label: 'Leafbloom', hardness: 0.7 },
  [B.HEARTWOOD]: { name: 'heartwood', label: 'Heartwood', hardness: 4.0 },
  [B.SKYSTONE]: { name: 'skystone', label: 'Skystone', hardness: 2.8 },
};

/** Floating island chain. rx/rz are the ellipse radii at the rim. */
export const ISLANDS = [
  { id: 'camp', cx: 0, cz: 0, rx: 27, rz: 21, top: 24, depth: 12, bump: 2.2, glowcaps: 4, trees: 2 },
  { id: 'east', cx: 56, cz: 28, rx: 18, rz: 15, top: 28, depth: 9, bump: 1.6, glowcaps: 5, trees: 3 },
  { id: 'south', cx: -22, cz: 46, rx: 16, rz: 14, top: 22, depth: 9, bump: 1.4, glowcaps: 5, trees: 3 },
];

export const CHUNK = 16;
export const WORLD_FLOOR = -8;
export const WORLD_CEIL = 72;

/** Player feel. */
export const PLAYER = {
  width: 0.62,
  height: 1.78,
  eye: 1.62,
  speed: 5.4,
  friction: 11,
  jump: 8.6,
  gravity: 24,
  reach: 6.5,
  spawn: { x: 0.5, y: 26.5, z: 12.5, yaw: Math.PI },
};

export const LIVES = 3;
export const DAY_SECONDS = 420; // seven minutes of daylight, then the wither
export const GROW_SECONDS = 28; // sprout -> sapling -> young tree -> harvest
export const STAGE_SPLIT = [0.34, 0.68]; // stage boundaries as a fraction of growth
export const WATER_FACTOR = 0.5; // dew halves the remaining growth time
export const SUNSPORE_GOAL = 12;
export const HEART_FEED = 8;
export const MAX_PLANTS = 64;

/** Hotbar: five kinds the player can place. */
export const HOTBAR = [B.LOAM, B.CLOUDWOOD, B.MOSSROCK, B.BLOOMSTONE, B.HEARTWOOD];

export const START_KIT = {
  blocks: { [B.LOAM]: 10, [B.CLOUDWOOD]: 4, [B.MOSSROCK]: 6, [B.BLOOMSTONE]: 2, [B.HEARTWOOD]: 0 },
  seeds: 3,
  dew: 0,
  sunspores: 0,
  heartseed: 1,
};

/** Growth yields: what a mature seed-tree gives when cut. */
export const PLANT_YIELD = { blocks: 3, seeds: 1 };

export const UI = {
  goalSeed: 'Plant the Heartseed at the heartstone',
  goalFeed: 'Feed 8 sunspores to the Heartseed',
  goalBloom: 'The Heart Tree has bloomed',
};
