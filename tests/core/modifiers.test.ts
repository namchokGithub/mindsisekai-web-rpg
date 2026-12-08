import { describe, expect, it } from 'vitest';
import { armorReduction, computeDamage } from '../../src/core/combat-math';
import { computeActionDurationMs, computeCharacterStats } from '../../src/core/modifiers';

describe('P1 Task 3: Modifier Engine, Stats, Duration & Damage Math', () => {
  it('computes character base stats and equipment modifiers', () => {
    expect(computeCharacterStats(1, [])).toEqual({
      maxHp: 50,
      attack: 8,
      armor: 2,
      miningSpeed: 1,
      woodcuttingSpeed: 1,
      fishingSpeed: 1,
      productionSpeed: 1,
    });
    expect(computeCharacterStats(3, ['iron_sword']).attack).toBe(18);
  });

  it('computes snapshotted action durations with 500ms floor', () => {
    expect(
      computeActionDurationMs(5000, computeCharacterStats(1, ['iron_pickaxe']).miningSpeed)
    ).toBe(4000);
    expect(computeActionDurationMs(4000, 1.25)).toBe(3200);
    expect(computeActionDurationMs(600, 2)).toBe(500);
    expect(() => computeActionDurationMs(5000, 0)).toThrow();
  });

  it('computes armor mitigation and damage with rule A1 rounding and 1 min damage', () => {
    expect(armorReduction(1000)).toBe(0.75);
    expect(computeDamage({ attack: 8, coefficient: 1, targetArmor: 2, incomingMultiplier: 1 })).toBe(7);
    expect(computeDamage({ attack: 14, coefficient: 1.6, targetArmor: 2, incomingMultiplier: 1 })).toBe(20);
    expect(computeDamage({ attack: 11, coefficient: 1.4, targetArmor: 2, incomingMultiplier: 1 })).toBe(14);
    expect(computeDamage({ attack: 6, coefficient: 1, targetArmor: 2, incomingMultiplier: 0.6 })).toBe(3);
    expect(computeDamage({ attack: 1, coefficient: 1, targetArmor: 1000, incomingMultiplier: 0.6 })).toBe(1);
  });
});
