import { describe, expect, it } from 'vitest';
import { dispatchGameCommand } from '../../src/core/dispatch';
import { previewEnhancement } from '../../src/core/enhancement';
import { currentStats } from '../../src/core/equipment';
import { getDayPhase } from '../../src/core/farming';
import { createInitialGameState } from '../../src/core/initial-state';
import { applyItemDelta } from '../../src/core/inventory';
import { previewRespecSkillTree } from '../../src/core/skill-tree';
import type { GameState } from '../../src/core/types';

function mustDispatch(
  state: GameState,
  cmd: Parameters<typeof dispatchGameCommand>[1],
  nowMs: number
) {
  const res = dispatchGameCommand(state, cmd, nowMs);
  expect(res.ok, res.ok ? '' : res.reason).toBe(true);
  if (!res.ok) throw new Error(res.reason);
  return res;
}

describe('P3a Character & Life Regression Suite', () => {
  it('Origin + Class + Mastery + Skill Tree apply cleanly without old-class stacking and support Respec preview', () => {
    let state = createInitialGameState({
      characterName: 'Aria',
      saveId: 'p3a-1',
      nowMs: 0,
      rngSeed: 1,
      originId: 'human', // +10 HP, +1 ATK
    });
    expect(currentStats(state).maxHp).toBe(60);
    expect(currentStats(state).attack).toBe(9);

    // Class requires Char Lv 2
    expect(dispatchGameCommand(state, { type: 'SELECT_CLASS', classId: 'warrior' }, 100).ok).toBe(
      false
    );

    // Level up to Lv 3 (2 skill points)
    state.character.level = 3;
    state = mustDispatch(state, { type: 'SELECT_CLASS', classId: 'warrior' }, 200).nextState;
    expect(currentStats(state).attack).toBe(8 + 4 + 1 + 4); // base(12) + human(1) + warrior(4) = 17

    // Switching class replaces old class without stacking
    state = mustDispatch(state, { type: 'SELECT_CLASS', classId: 'artisan' }, 300).nextState;
    expect(currentStats(state).attack).toBe(13); // warrior +4 removed!
    expect(currentStats(state).productionSpeed).toBeCloseTo(1.2);

    // Skill tree: cannot skip parent
    expect(
      dispatchGameCommand(state, { type: 'ALLOCATE_SKILL_NODE', nodeId: 'combat_arm' }, 400).ok
    ).toBe(false);

    state = mustDispatch(state, { type: 'ALLOCATE_SKILL_NODE', nodeId: 'combat_atk' }, 400).nextState;
    expect(currentStats(state).attack).toBe(16);

    const preview = previewRespecSkillTree(state);
    expect(preview.eligible).toBe(true);
    expect(preview.refundedPoints).toBe(1);
    expect(preview.statsAfter.attack).toBe(13);

    state = mustDispatch(state, { type: 'RESPEC_SKILL_TREE' }, 500).nextState;
    expect(state.skillTree.allocatedNodeIds).toEqual(['root']);
    expect(currentStats(state).attack).toBe(13);

    // Mastery Lv 2 combat bonus (+2 ATK)
    state.skills.combat.level = 2;
    expect(currentStats(state).attack).toBe(15);
  });

  it('Fishing uses shared Gathering Engine with weighted catch and Cooking/Alchemy heal out-of-combat', () => {
    let state = createInitialGameState({
      characterName: 'Angler',
      saveId: 'p3a-2',
      nowMs: 0,
      rngSeed: 42,
      originId: 'beastkin', // +15% fishing speed
    });
    state = mustDispatch(
      state,
      { type: 'START_GATHERING', nodeId: 'starter_pond', actionId: 'fish-1' },
      0
    ).nextState;
    expect(state.activity.durationMs).toBe(Math.round(4500 / 1.15));
    state = mustDispatch(state, { type: 'TICK', deltaMs: 4000 }, 4000).nextState;
    expect(state.skills.fishing.exp).toBe(5);
    const caught = state.inventory.slots[0];
    expect(caught?.kind === 'stack' && (caught.itemId === 'raw_fish' || caught.itemId === 'herb')).toBe(
      true
    );

    // Cook Grilled Fish and heal out-of-combat (clamped to maxHp)
    applyItemDelta(state.inventory, [], [{ itemId: 'raw_fish', quantity: 1 }]);
    state = mustDispatch(
      state,
      { type: 'START_CRAFT', recipeId: 'cook_grilled_fish', actionId: 'cook-1' },
      4000
    ).nextState;
    state = mustDispatch(state, { type: 'TICK', deltaMs: 3000 }, 7000).nextState;
    const foodIdx = state.inventory.slots.findIndex((s) => s?.itemId === 'grilled_fish');
    expect(foodIdx).toBeGreaterThanOrEqual(0);

    state.character.currentHp = 40;
    state = mustDispatch(state, { type: 'USE_ITEM', slotIndex: foodIdx }, 7500).nextState;
    expect(state.character.currentHp).toBe(50); // clamped to maxHp 50 (not 60)
  });

  it('Farming grows via autonomous World Time, bag-full keeps plot ready, and harvest yields wheat once', () => {
    let state = createInitialGameState({ characterName: 'Farmer', saveId: 'p3a-3', nowMs: 0, rngSeed: 1 });
    applyItemDelta(state.inventory, [], [{ itemId: 'wheat_seed', quantity: 1 }]);

    state = mustDispatch(state, { type: 'PLANT_SEED', plotId: 0 }, 0).nextState;
    expect(state.home.plots[0]!.status).toBe('growing');
    expect(state.inventory.slots[0]).toBeNull();

    state = mustDispatch(state, { type: 'TICK', deltaMs: 15000 }, 15000).nextState;
    expect(state.home.plots[0]!.status).toBe('ready');
    expect(getDayPhase(state.worldTime.elapsedMs)).toBe('Dawn');

    // Fill bag -> harvest rejected with inventory_full and plot stays ready!
    state.inventory.slots = Array.from({ length: 8 }, () => ({
      kind: 'stack' as const,
      itemId: 'oak_wood' as const,
      quantity: 20,
    }));
    const fullHarvest = dispatchGameCommand(
      state,
      { type: 'START_HARVEST', plotId: 0, actionId: 'harv-fail' },
      15000
    );
    expect(fullHarvest.ok).toBe(false);
    expect(state.home.plots[0]!.status).toBe('ready');

    // Free slot -> harvest succeeds once
    state = mustDispatch(state, { type: 'DISCARD_ITEM', slotIndex: 0, quantity: 20 }, 15000).nextState;
    state = mustDispatch(
      state,
      { type: 'START_HARVEST', plotId: 0, actionId: 'harv-ok' },
      15000
    ).nextState;
    state = mustDispatch(state, { type: 'TICK', deltaMs: 1500 }, 16500).nextState;
    expect(state.home.plots[0]!.status).toBe('empty');
    expect(state.inventory.slots[0]).toEqual({ kind: 'stack', itemId: 'wheat', quantity: 2 });
    expect(state.skills.farming.exp).toBe(8);
  });

  it('Home storage enforces single-owner transfer, never auto-feeds recipes, and Forge Lv2 speeds crafting', () => {
    let state = createInitialGameState({ characterName: 'Smith', saveId: 'p3a-4', nowMs: 0, rngSeed: 1 });
    applyItemDelta(state.inventory, [], [{ itemId: 'iron_ore', quantity: 2 }]);
    state = mustDispatch(state, { type: 'DEPOSIT_TO_STORAGE', bagSlotIndex: 0 }, 100).nextState;
    expect(state.inventory.slots[0]).toBeNull();
    expect(state.home.storage.slots[0]).toEqual({ kind: 'stack', itemId: 'iron_ore', quantity: 2 });

    // Stored ore does NOT auto-feed smelt recipe
    const blocked = dispatchGameCommand(
      state,
      { type: 'START_CRAFT', recipeId: 'smelt_iron_ingot', actionId: 'no-auto' },
      100
    );
    expect(blocked.ok).toBe(false);
    if (!blocked.ok) expect(blocked.reason).toContain('missing_inputs');

    // Upgrade Forge Lv 1 -> 2 (+15% productionSpeed)
    applyItemDelta(state.inventory, [], [{ itemId: 'iron_ingot', quantity: 2 }]);
    state = mustDispatch(state, { type: 'UPGRADE_FORGE' }, 200).nextState;
    expect(state.home.forgeLevel).toBe(2);
    expect(currentStats(state).productionSpeed).toBeCloseTo(1.15);

    // Home Storage is unlimited: expands beyond 8 slots and trims trailing empty slots on withdraw
    state.home.storage.slots = Array.from({ length: 8 }, () => ({
      kind: 'stack' as const,
      itemId: 'oak_wood' as const,
      quantity: 20,
    }));
    state.inventory.slots[0] = { kind: 'stack', itemId: 'iron_ore', quantity: 5 };
    state = mustDispatch(state, { type: 'DEPOSIT_TO_STORAGE', bagSlotIndex: 0 }, 300).nextState;
    expect(state.home.storage.slots).toHaveLength(9);
    expect(state.home.storage.slots[8]).toEqual({ kind: 'stack', itemId: 'iron_ore', quantity: 5 });

    state = mustDispatch(state, { type: 'WITHDRAW_FROM_STORAGE', storageSlotIndex: 8 }, 400).nextState;
    expect(state.home.storage.slots).toHaveLength(8);
    expect(state.inventory.slots[0]).toEqual({ kind: 'stack', itemId: 'iron_ore', quantity: 5 });
  });

  it('Equipment rolls rarity/affix once on craft, persists across equip/unequip, and supports guaranteed Enhancement +1..+3', () => {
    let state = createInitialGameState({ characterName: 'Forger', saveId: 'p3a-5', nowMs: 0, rngSeed: 1 });
    applyItemDelta(state.inventory, [], [
      { itemId: 'iron_ingot', quantity: 5 },
      { itemId: 'oak_wood', quantity: 1 },
    ]);
    state = mustDispatch(
      state,
      { type: 'START_CRAFT', recipeId: 'craft_iron_sword', actionId: 'sw-affix' },
      0
    ).nextState;
    state = mustDispatch(state, { type: 'TICK', deltaMs: 4000 }, 4000).nextState;

    const swIdx = state.inventory.slots.findIndex(
      (s) => s?.kind === 'equipment' && s.itemId === 'iron_sword'
    );
    const crafted = state.inventory.slots[swIdx]!;
    expect(crafted.kind).toBe('equipment');
    const savedRarity = crafted.kind === 'equipment' ? crafted.rarity : undefined;
    const savedAffix = crafted.kind === 'equipment' ? crafted.affixId : undefined;

    // Equip & unequip preserves exact rarity & affix without rerolling
    state = mustDispatch(state, { type: 'EQUIP_ITEM', slotIndex: swIdx }, 4100).nextState;
    expect(state.equipment.weapon?.rarity).toBe(savedRarity);
    expect(state.equipment.weapon?.affixId).toBe(savedAffix);

    const atkBefore = currentStats(state).attack;
    const preview = previewEnhancement(state, { location: 'equipped', equipSlot: 'weapon' });
    expect(preview.eligible).toBe(true);
    expect(preview.nextLevel).toBe(1);
    expect(preview.successChance).toBe(1);

    state = mustDispatch(
      state,
      { type: 'ENHANCE_ITEM', target: { location: 'equipped', equipSlot: 'weapon' } },
      4200
    ).nextState;
    expect(state.equipment.weapon?.enhancementLevel).toBe(1);
    expect(currentStats(state).attack).toBe(atkBefore + 2);
  });
});
