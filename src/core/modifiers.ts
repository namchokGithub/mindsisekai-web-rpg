import { CONTENT, RULES, type ItemId, type ModifierStat } from './content';

export interface CharacterStats {
  maxHp: number;
  attack: number;
  armor: number;
  miningSpeed: number;
  woodcuttingSpeed: number;
}

export function computeCharacterStats(
  level: number,
  equippedItemIds: readonly ItemId[]
): CharacterStats {
  const safeLevel = Math.max(1, Math.floor(level));
  const base: Record<ModifierStat, number> = {
    maxHp: 50 + (safeLevel - 1) * 10,
    attack: 8 + (safeLevel - 1) * 2,
    armor: 2 + (safeLevel - 1) * 1,
    miningSpeed: 1,
    woodcuttingSpeed: 1,
  };

  const sumFlat: Record<ModifierStat, number> = {
    maxHp: 0,
    attack: 0,
    armor: 0,
    miningSpeed: 0,
    woodcuttingSpeed: 0,
  };

  const sumAdditiveRate: Record<ModifierStat, number> = {
    maxHp: 0,
    attack: 0,
    armor: 0,
    miningSpeed: 0,
    woodcuttingSpeed: 0,
  };

  for (const itemId of equippedItemIds) {
    const def = CONTENT.items[itemId];
    if (!def?.modifiers) continue;
    for (const mod of def.modifiers) {
      if (mod.kind === 'flat') {
        sumFlat[mod.stat] += mod.value;
      } else if (mod.kind === 'additiveRate') {
        sumAdditiveRate[mod.stat] += mod.value;
      }
    }
  }

  const calc = (stat: ModifierStat, min: number): number =>
    Math.max(min, (base[stat] + sumFlat[stat]) * (1 + sumAdditiveRate[stat]));

  return {
    maxHp: Math.round(calc('maxHp', 1)),
    attack: Math.round(calc('attack', 1)),
    armor: Math.round(calc('armor', 0)),
    miningSpeed: calc('miningSpeed', 0.1),
    woodcuttingSpeed: calc('woodcuttingSpeed', 0.1),
  };
}

export function computeActionDurationMs(baseDurationMs: number, effectiveSpeed: number): number {
  if (!Number.isFinite(effectiveSpeed) || effectiveSpeed <= 0) {
    throw new Error(`effectiveSpeed must be positive, got ${effectiveSpeed}`);
  }
  return Math.max(RULES.minActionDurationMs, Math.round(baseDurationMs / effectiveSpeed));
}
