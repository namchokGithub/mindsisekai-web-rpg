import { describe, expect, it } from 'vitest';
import { CONTENT, validateContent } from '../../src/core/content';
import { CHARACTER_THRESHOLDS, PROFICIENCY_THRESHOLDS } from '../../src/core/progression';

describe('P1 Task 1: Content Registry, Validator & Progression Curves', () => {
  it('builds P1 EXP curves with P0 prefix preserved and Lv 10 cap', () => {
    expect(CHARACTER_THRESHOLDS).toEqual([50, 75, 260, 400, 559, 735, 926, 1131, 1350]);
    expect(PROFICIENCY_THRESHOLDS).toEqual([25, 71, 130, 200, 280, 367, 463, 566, 675]);
  });
  it('validateContent accepts CONTENT and reports broken references, bad quantities, bad chances', () => {
    expect(validateContent(CONTENT)).toEqual([]);
    const broken = structuredClone(CONTENT) as unknown as {
      recipes: { smelt_iron_ingot: { inputs: Array<{ itemId: string; quantity: number }> } };
      enemies: { green_slime: { rewards: { independent: Array<{ chance: number }> } } };
      nodes: { starter_ore_vein: { output: { quantity: number } } };
    };
    broken.recipes.smelt_iron_ingot.inputs[0]!.itemId = 'missing_item';
    broken.enemies.green_slime.rewards.independent[0]!.chance = 1.5;
    broken.nodes.starter_ore_vein.output.quantity = 0;
    expect(validateContent(broken as unknown as typeof CONTENT)).toHaveLength(3);
  });
});
