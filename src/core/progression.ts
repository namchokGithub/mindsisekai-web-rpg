export interface ExpTrack {
  level: number;
  exp: number;
}

export function buildThresholds(
  base: number,
  overrides: readonly number[],
  cap: number
): readonly number[] {
  const result: number[] = [...overrides];
  for (let level = overrides.length + 1; level < cap; level += 1) {
    result.push(Math.max(1, Math.round(base * level ** 1.5)));
  }
  return Object.freeze(result);
}

export const CHARACTER_THRESHOLDS: readonly number[] = buildThresholds(50, [50, 75], 10);
export const PROFICIENCY_THRESHOLDS: readonly number[] = buildThresholds(25, [25], 10);

export function getMaxLevel(thresholds: readonly number[]): number {
  return thresholds.length + 1;
}

export function getLevelThreshold(level: number, thresholds: readonly number[]): number | null {
  if (level < 1 || level > thresholds.length) {
    return null;
  }
  return thresholds[level - 1] ?? null;
}

export function applyExpGain(
  track: ExpTrack,
  amount: number,
  thresholds: readonly number[]
): number[] {
  if (!Number.isInteger(amount) || amount <= 0) {
    return [];
  }

  const maxLevel = getMaxLevel(thresholds);
  if (track.level >= maxLevel) {
    track.exp = 0;
    return [];
  }

  track.exp += amount;
  const reachedLevels: number[] = [];

  while (track.level < maxLevel) {
    const needed = thresholds[track.level - 1];
    if (needed === undefined || track.exp < needed) {
      break;
    }
    track.exp -= needed;
    track.level += 1;
    reachedLevels.push(track.level);
  }

  if (track.level >= maxLevel) {
    track.exp = 0;
  }

  return reachedLevels;
}
