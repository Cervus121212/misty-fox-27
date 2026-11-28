// Deterministic seeded randomness (mulberry32). Every run with the same seed
// builds exactly the same islands, so a shared screenshot can be reproduced.

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function random() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// A small helper bundle around one stream: integers, picks, chances.
export function makeRng(seed) {
  const next = mulberry32(seed);
  return {
    next,
    int(min, max) {
      return Math.floor(next() * (max - min + 1)) + min;
    },
    float(min, max) {
      return next() * (max - min) + min;
    },
    chance(p) {
      return next() < p;
    },
    pick(list) {
      return list[Math.floor(next() * list.length)];
    },
  };
}

// Hash a world position into 0..1 — stable detail noise without a noise library.
export function hash3(x, y, z) {
  let h = 0x27d4eb2d;
  h = Math.imul(h ^ x, 0x165667b1);
  h = Math.imul(h ^ y, 0x27d4eb2f);
  h = Math.imul(h ^ z, 0x85ebca6b);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}
