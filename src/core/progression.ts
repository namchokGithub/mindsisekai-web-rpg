export interface ExpTrack {
  level: number;
  exp: number;
}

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
