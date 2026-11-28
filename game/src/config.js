// Verdant Drift — tunable constants and world layout.
// Every number that shapes the run lives here so balance can be read at a glance.

export const SEED_DEFAULT = 8128;

export const CONFIG = {
  // Session
  dayLength: 420,        // 7-minute race against dusk (seconds)
  lives: 3,
  sunsporeTotal: 12,     // sunspores seeded across the three islands
  heartFeed: 8,          // sunspores the Heartseed needs to bloom
  restartKey: 'r',

  // Movement
  walkSpeed: 5.2,
  jumpSpeed: 8.6,
  gravity: 26,
  eyeHeight: 1.62,
  playerRadius: 0.32,
  playerHeight: 1.8,
  stepHeight: 0.0,       // no auto-step: jump for ledges, like a block game

  // Interaction
  reach: 6,
  placeCooldown: 0.14,
  breakCooldown: 0.12,

  // Growth
  growthSeconds: {
    loam: 24,
    cloudwood: 34,
    leafbloom: 27,
    bloomstone: 30,
    glowcap: 38,
  },
  growthStages: 3,
  wateredFactor: 0.5,    // dew halves the time that is left
  dewStart: 2,
  dewPerGlowcap: 1,

  // Rewards for harvesting a fully grown plant
  harvest: {
    loam: { blocks: 3, seedChance: 0.65 },
    cloudwood: { blocks: 6, seedChance: 0.6 },
    leafbloom: { blocks: 4, seedChance: 0.5 },
    bloomstone: { blocks: 3, seedChance: 0.55 },
    glowcap: { blocks: 2, seedChance: 0.4 },
  },

  // Starting kit: enough to build the first bridge, not enough to skip farming
  startInventory: {
    loam: 20,
    cloudwood: 36,
    leafbloom: 10,
    bloomstone: 6,
    glowcap: 2,
  },
  startSeeds: {
    loam: 6,
    cloudwood: 4,
    leafbloom: 3,
    bloomstone: 2,
    glowcap: 1,
  },

  // Fall / respawn
  voidY: -22,
  respawnDelay: 0.9,
};

// The three floating islands, chained west → east. The gaps are wide enough that
// a player must grow or place cloudwood to cross; no gap can be jumped.
export const ISLANDS = [
  {
    id: 0,
    name: 'Dawnhollow',
    cx: 0, cy: 10, cz: 0,
    rx: 22, rz: 18, depth: 14,
    trees: 6,
    glowcaps: 5,
    heart: false,
  },
  {
    id: 1,
    name: 'Mistrest',
    cx: 52, cy: 12, cz: 12,
    rx: 19, rz: 16, depth: 12,
    trees: 4,
    glowcaps: 4,
    heart: false,
  },
  {
    id: 2,
    name: 'Emberheart',
    cx: 100, cy: 9, cz: -8,
    rx: 22, rz: 18, depth: 15,
    trees: 5,
    glowcaps: 3,
    heart: true,
  },
];

export const HOTBAR = ['loam', 'cloudwood', 'leafbloom', 'bloomstone', 'glowcap'];

export const PALETTE = {
  day: {
    top: 0x6fb7dd,
    horizon: 0xd6ecdf,
    fog: 0xc7e6e2,
    sun: 0xfff2cf,
    light: 0xffffff,
    ambient: 0x9fd3c7,
    cloud: 0xf4fbff,
  },
  dusk: {
    top: 0x2a2450,
    horizon: 0xf2a06a,
    fog: 0x6b5b86,
    sun: 0xffb070,
    light: 0xffc8a0,
    ambient: 0x7f7fa8,
    cloud: 0xe0b6c4,
  },
  spore: 0x9bffcf,
  dew: 0x8fe8ff,
  heart: 0xff9bd1,
  ui: {
    text: '#f3ffe9',
    gold: '#ffe9a8',
    green: '#a8ff9e',
  },
};

// How quickly the sky descends into dusk (fraction of the day after which it starts).
export const DUSK_START = 0.55;

export const CAMP = { x: 4, z: 6 };
