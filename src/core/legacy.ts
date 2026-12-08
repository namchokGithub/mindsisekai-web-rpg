import { RULES, type ModifierDef } from './content';

/**
 * Bounded hyperbolic Legacy curve (D3):
 * B(R) = Bmax * R / (R + K), with Bmax = 0.50, K = 4.
 * Guaranteed in [0, Bmax).
 */
export function computeLegacyBonus(rebirthCount: number): number {
  if (!Number.isFinite(rebirthCount) || rebirthCount <= 0) {
    return 0;
  }
  const r = Math.floor(rebirthCount);
  const raw = (RULES.legacyBmax * r) / (r + RULES.legacyK);
  return Math.min(RULES.legacyBmax, Math.max(0, raw));
}

/**
 * Single modifier scope (D3): Gathering Speed (miningSpeed, woodcuttingSpeed, fishingSpeed).
 */
export function legacyModifiers(rebirthCount: number): readonly ModifierDef[] {
  const bonus = computeLegacyBonus(rebirthCount);
  if (bonus <= 0) {
    return [];
  }
  return [
    { stat: 'miningSpeed', kind: 'additiveRate', value: bonus },
    { stat: 'woodcuttingSpeed', kind: 'additiveRate', value: bonus },
    { stat: 'fishingSpeed', kind: 'additiveRate', value: bonus },
  ];
}
