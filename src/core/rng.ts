export interface RngState {
  algorithm: 'mulberry32';
  version: 1;
  state: number;
}

export function createRngState(seed: number): RngState {
  return {
    algorithm: 'mulberry32',
    version: 1,
    state: seed >>> 0,
  };
}

export function nextFloat(rng: RngState): number {
  const next = (rng.state + 0x6d2b79f5) >>> 0;
  rng.state = next;
  let t = next;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function seedFromString(text: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}
