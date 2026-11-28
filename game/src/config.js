// Verdant Drift — tunable numbers in one place: world size, day clock, movement,
// island layout and the palette the whole game draws from.
export const GAME_TITLE = "Verdant Drift";
export const DEFAULT_SEED = 4160523;
export const DAY_SECONDS = 420;
export const MAX_LIVES = 3;
export const SPORES_GOAL = 12;
export const SPORES_TO_FEED = 8;
export const START_DEW = 2;

export const PLAYER = {
  eye: 1.62,
  halfWidth: 0.3,
  height: 1.8,
  walkSpeed: 5.1,
  jumpSpeed: 8.1,
  gravity: 24,
  reach: 6,
  swimDrag: 0.82,
};

export const WORLD = {
  minX: -34,
  maxX: 78,
  minY: -14,
  maxY: 22,
  minZ: -30,
  maxZ: 64,
};

export const ISLANDS = [
  { name: "Hearth", cx: 0, cz: 0, rx: 24, rz: 19, top: 0, depth: 9 },
  { name: "Fernstep", cx: 47, cz: 5, rx: 16, rz: 14, top: 1, depth: 7 },
  { name: "High Bloom", cx: 30, cz: 39, rx: 12, rz: 11, top: 2, depth: 6 },
];

export const SPAWN = { x: 6.5, y: 0, z: 7.5 };
export const HEARTSTONE = { x: 0, y: 0, z: 0 };

export const HOTBAR = ["loam", "cloudwood", "bloomstone", "mossrock", "skystone"];
export const SEED_KINDS = ["cloud", "bloom"];

export const SKY = {
  dayTop: 0x77b9c9,
  dayHorizon: 0xd8e8cf,
  duskTop: 0x3a3a63,
  duskHorizon: 0xe09a6a,
  nightTop: 0x131a33,
  nightHorizon: 0x5a3f5c,
};

export const COLORS = {
  ink: "#eef7e4",
  moss: "#7dc07a",
  gold: "#f2c96b",
  spore: "#8ff2d0",
  danger: "#ef8a7a",
};
