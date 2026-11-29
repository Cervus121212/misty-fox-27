import { BLOCK, BLOCK_COLOR, BLOCK_NAME } from './config.js';

export function isSolid(type) {
  return type !== 0;
}

export function blockColor(type) {
  return BLOCK_COLOR[type] ?? 0xffffff;
}

export function blockName(type) {
  return BLOCK_NAME[type] ?? 'air';
}

export function canBreak(type) {
  return type !== 0 && type !== 9; // heartstone unbreakable
}

export function breakYield(type) {
  // returns {seeds, spores, sunspore}
  if (type === BLOCK.LOAM) return { seeds: 1, spores: 0, sunspore: 0 };
  if (type === BLOCK.BLOOMSTONE) return { seeds: 0, spores: 1, sunspore: 0 };
  if (type === BLOCK.GLOWCAP) return { seeds: 0, spores: 0, sunspore: 1 };
  if (type === BLOCK.MOSSROCK) return { seeds: 0, spores: 0, sunspore: 0 };
  return { seeds: 0, spores: 0, sunspore: 0 };
}
