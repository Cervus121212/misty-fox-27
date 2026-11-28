// Deterministic randomness. Every island, texture and decoration comes from one
// mulberry32 stream, so a given seed always builds the same sky-chain.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hash2(x, z, seed) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(z | 0, 668265263) ^ Math.imul(seed | 0, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// Smooth value noise over two dimensions, in [0, 1].
export function valueNoise2(x, z, seed) {
  const xi = Math.floor(x);
  const zi = Math.floor(z);
  const xf = x - xi;
  const zf = z - zi;
  const u = xf * xf * (3 - 2 * xf);
  const v = zf * zf * (3 - 2 * zf);
  const a = hash2(xi, zi, seed);
  const b = hash2(xi + 1, zi, seed);
  const c = hash2(xi, zi + 1, seed);
  const d = hash2(xi + 1, zi + 1, seed);
  return (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v;
}

export function fbm2(x, z, seed, octaves = 3) {
  let total = 0;
  let amp = 0.6;
  let norm = 0;
  let freq = 1;
  for (let i = 0; i < octaves; i += 1) {
    total += valueNoise2(x * freq, z * freq, seed + i * 131) * amp;
    norm += amp;
    amp *= 0.55;
    freq *= 2.1;
  }
  return total / norm;
}

export function pick(list, rng) {
  return list[Math.min(list.length - 1, Math.floor(rng() * list.length))];
}
