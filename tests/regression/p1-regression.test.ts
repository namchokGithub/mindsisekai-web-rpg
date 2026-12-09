import { describe, expect, it } from 'vitest';
import { ManualClockAdapter } from '../../src/adapters/clock';
import { ManualLifecycleAdapter } from '../../src/adapters/lifecycle';
import { InMemoryStorageAdapter } from '../../src/adapters/storage';
import { MemoryWriterLockAdapter } from '../../src/adapters/writer-lock';
import { GameCoordinator } from '../../src/app/coordinator';
import { currentStats } from '../../src/core/equipment';
import { applyExpGain, CHARACTER_THRESHOLDS } from '../../src/core/progression';

function createP1Coordinator(
  storage = new InMemoryStorageAdapter(),
  writerLock = new MemoryWriterLockAdapter(),
  clock = new ManualClockAdapter(1000),
  lifecycle = new ManualLifecycleAdapter(),
  rngSeed = 1337
) {
  return new GameCoordinator({
    clock,
    storage,
    writerLock,
    lifecycle,
    autoTickIntervalMs: 0,
    rngSeedSource: () => rngSeed,
  });
}

async function gatherMaterials(
  coord: GameCoordinator,
  nodeId: 'starter_ore_vein' | 'starter_oak_tree',
  count: number,
  prefix: string
) {
  for (let i = 1; i <= count; i += 1) {
    if (coord.getSnapshot().state!.nodes[nodeId].charges === 0) {
      await coord.tick(10000);
    }
    expect(
      await coord.dispatch({ type: 'START_GATHERING', nodeId, actionId: `${prefix}-${i}` })
    ).toBe(true);
    const dur = coord.getSnapshot().state!.activity.durationMs;
    await coord.tick(dur);
  }
}

describe('P1 Vertical Slice Regression Suite (V01–V20)', () => {
  it('V01: New game v2 state (8 slots, HP 50, all tracks L1, RNG persisted)', async () => {
    const coord = createP1Coordinator();
    await coord.init();
    expect(await coord.newGame('Kael')).toBe(true);
    const s = coord.getSnapshot().state!;
    expect(s.schemaVersion).toBe(7);
    expect(s.inventory.slots).toHaveLength(8);
    expect(s.character.currentHp).toBe(50);
    expect(s.character.level).toBe(1);
    expect(Object.values(s.skills).every((t) => t.level === 1 && t.exp === 0)).toBe(true);
    expect(s.rng).toEqual({ algorithm: 'mulberry32', version: 1, state: 1337 });
    await coord.dispose();
  });

  it('V02: Woodcutting 4,000 ms, 3 charges, respawn 10,000 ms', async () => {
    const coord = createP1Coordinator();
    await coord.init();
    await coord.newGame('Kael');
    for (let i = 1; i <= 3; i += 1) {
      expect(
        await coord.dispatch({
          type: 'START_GATHERING',
          nodeId: 'starter_oak_tree',
          actionId: `v02-${i}`,
        })
      ).toBe(true);
      expect(coord.getSnapshot().state!.activity.durationMs).toBe(4000);
      await coord.tick(4000);
    }
    expect(coord.getSnapshot().state!.nodes.starter_oak_tree.charges).toBe(0);
    expect(coord.getSnapshot().state!.nodes.starter_oak_tree.respawnRemainingMs).toBe(10000);
    await coord.tick(10000);
    expect(coord.getSnapshot().state!.nodes.starter_oak_tree.charges).toBe(3);
    expect(coord.getSnapshot().state!.inventory.slots[0]).toEqual({
      kind: 'stack',
      itemId: 'oak_wood',
      quantity: 3,
    });
    await coord.dispose();
  });

  it('V03: Smelt consumes inputs on completion only', async () => {
    const coord = createP1Coordinator();
    await coord.init();
    await coord.newGame('Kael');
    await gatherMaterials(coord, 'starter_ore_vein', 2, 'v03-ore');
    expect(
      await coord.dispatch({
        type: 'START_CRAFT',
        recipeId: 'smelt_iron_ingot',
        actionId: 'v03-smelt',
      })
    ).toBe(true);
    await coord.tick(2999);
    expect(coord.getSnapshot().state!.inventory.slots[0]).toEqual({
      kind: 'stack',
      itemId: 'iron_ore',
      quantity: 2,
    });
    await coord.tick(1);
    expect(coord.getSnapshot().state!.inventory.slots[0]).toEqual({
      kind: 'stack',
      itemId: 'iron_ingot',
      quantity: 1,
    });
    await coord.dispose();
  });

  it('V04: Craft pickaxe -> equip -> mining 4,000 ms', async () => {
    const coord = createP1Coordinator();
    await coord.init();
    await coord.newGame('Kael');
    await gatherMaterials(coord, 'starter_ore_vein', 4, 'v04-ore');
    await gatherMaterials(coord, 'starter_oak_tree', 1, 'v04-wood');
    for (let i = 1; i <= 2; i += 1) {
      await coord.dispatch({ type: 'START_CRAFT', recipeId: 'smelt_iron_ingot', actionId: `v04-s${i}` });
      await coord.tick(3000);
    }
    await coord.dispatch({ type: 'START_CRAFT', recipeId: 'craft_iron_pickaxe', actionId: 'v04-p' });
    await coord.tick(4000);
    const pickIdx = coord.getSnapshot().state!.inventory.slots.findIndex(
      (s) => s?.kind === 'equipment' && s.itemId === 'iron_pickaxe'
    );
    expect(pickIdx).toBeGreaterThanOrEqual(0);
    expect(await coord.dispatch({ type: 'EQUIP_ITEM', slotIndex: pickIdx })).toBe(true);
    if (coord.getSnapshot().state!.nodes.starter_ore_vein.charges === 0) {
      await coord.tick(10000);
    }
    expect(
      await coord.dispatch({
        type: 'START_GATHERING',
        nodeId: 'starter_ore_vein',
        actionId: 'v04-fast',
      })
    ).toBe(true);
    expect(coord.getSnapshot().state!.activity.durationMs).toBe(4000);
    await coord.dispose();
  });

  it('V05: Craft axe -> equip -> woodcutting 3,200 ms', async () => {
    const coord = createP1Coordinator();
    await coord.init();
    await coord.newGame('Kael');
    await gatherMaterials(coord, 'starter_ore_vein', 4, 'v05-ore');
    await gatherMaterials(coord, 'starter_oak_tree', 1, 'v05-wood');
    for (let i = 1; i <= 2; i += 1) {
      await coord.dispatch({ type: 'START_CRAFT', recipeId: 'smelt_iron_ingot', actionId: `v05-s${i}` });
      await coord.tick(3000);
    }
    await coord.dispatch({ type: 'START_CRAFT', recipeId: 'craft_iron_axe', actionId: 'v05-a' });
    await coord.tick(4000);
    const axeIdx = coord.getSnapshot().state!.inventory.slots.findIndex(
      (s) => s?.kind === 'equipment' && s.itemId === 'iron_axe'
    );
    expect(await coord.dispatch({ type: 'EQUIP_ITEM', slotIndex: axeIdx })).toBe(true);
    expect(
      await coord.dispatch({
        type: 'START_GATHERING',
        nodeId: 'starter_oak_tree',
        actionId: 'v05-fast',
      })
    ).toBe(true);
    expect(coord.getSnapshot().state!.activity.durationMs).toBe(3200);
    await coord.dispose();
  });

  it('V06: Craft sword -> ATK >= 14 -> slime dies in 3 basic attacks', async () => {
    const coord = createP1Coordinator();
    await coord.init();
    await coord.newGame('Kael');
    await gatherMaterials(coord, 'starter_ore_vein', 4, 'v06-ore');
    await gatherMaterials(coord, 'starter_oak_tree', 1, 'v06-wood');
    for (let i = 1; i <= 2; i += 1) {
      await coord.dispatch({ type: 'START_CRAFT', recipeId: 'smelt_iron_ingot', actionId: `v06-s${i}` });
      await coord.tick(3000);
    }
    await coord.dispatch({ type: 'START_CRAFT', recipeId: 'craft_iron_sword', actionId: 'v06-sw' });
    await coord.tick(4000);
    const swIdx = coord.getSnapshot().state!.inventory.slots.findIndex(
      (s) => s?.kind === 'equipment' && s.itemId === 'iron_sword'
    );
    expect(await coord.dispatch({ type: 'EQUIP_ITEM', slotIndex: swIdx })).toBe(true);
    expect(currentStats(coord.getSnapshot().state!).attack).toBeGreaterThanOrEqual(14);

    await coord.dispatch({ type: 'START_ENCOUNTER', enemyId: 'green_slime', encounterId: 'v06-e1' });
    for (let i = 0; i < 3; i += 1) {
      await coord.dispatch({ type: 'USE_COMBAT_SKILL', skillId: 'basic_attack' });
      await coord.tick(1500);
    }
    expect(coord.getSnapshot().state!.encounter).toBeNull();
    await coord.dispose();
  });

  it('V07: Recipe output full -> inventory_full, inputs kept', async () => {
    const coord = createP1Coordinator();
    await coord.init();
    await coord.newGame('Kael');
    // 6 iron_ore -> smelt 3 iron_ingot (slot 0: 3 ingots)
    await gatherMaterials(coord, 'starter_ore_vein', 6, 'v07-ore');
    for (let i = 1; i <= 3; i += 1) {
      await coord.dispatch({ type: 'START_CRAFT', recipeId: 'smelt_iron_ingot', actionId: `v07-s${i}` });
      await coord.tick(3000);
    }
    // Fill remaining 7 slots with oak_wood (140 oak_wood = 7 full stacks of 20)
    await gatherMaterials(coord, 'starter_oak_tree', 140, 'v07-wood');

    // Crafting pickaxe needs 2 iron_ingot + 1 oak_wood -> 1 ingot remains in slot 0 and 19 wood in slot 7 -> 0 free slots for pickaxe!
    expect(
      await coord.dispatch({
        type: 'START_CRAFT',
        recipeId: 'craft_iron_pickaxe',
        actionId: 'v07-pick',
      })
    ).toBe(false);
    expect(coord.getSnapshot().errorMessage).toContain('inventory_full');
    expect(
      coord
        .getSnapshot()
        .state!.inventory.slots.some(
          (s) => s?.kind === 'stack' && s.itemId === 'iron_ingot' && s.quantity === 3
        )
    ).toBe(true);
    await coord.dispose();
  });

  it('V08: Equip blocked while activity paused or encounter exists', async () => {
    const coord = createP1Coordinator();
    await coord.init();
    await coord.newGame('Kael');
    await gatherMaterials(coord, 'starter_ore_vein', 4, 'v08-ore');
    await gatherMaterials(coord, 'starter_oak_tree', 1, 'v08-wood');
    for (let i = 1; i <= 2; i += 1) {
      await coord.dispatch({ type: 'START_CRAFT', recipeId: 'smelt_iron_ingot', actionId: `v08-s${i}` });
      await coord.tick(3000);
    }
    await coord.dispatch({ type: 'START_CRAFT', recipeId: 'craft_iron_sword', actionId: 'v08-sw' });
    await coord.tick(4000);
    const swIdx = coord.getSnapshot().state!.inventory.slots.findIndex(
      (s) => s?.kind === 'equipment' && s.itemId === 'iron_sword'
    );

    await coord.dispatch({ type: 'START_GATHERING', nodeId: 'starter_oak_tree', actionId: 'v08-g' });
    await coord.dispatch({ type: 'PAUSE_ACTIVITY' });
    expect(await coord.dispatch({ type: 'EQUIP_ITEM', slotIndex: swIdx })).toBe(false);
    expect(coord.getSnapshot().errorMessage).toContain('busy');

    await coord.dispatch({ type: 'STOP_ACTIVITY' });
    await coord.dispatch({ type: 'START_ENCOUNTER', enemyId: 'green_slime', encounterId: 'v08-e' });
    expect(await coord.dispatch({ type: 'EQUIP_ITEM', slotIndex: swIdx })).toBe(false);
    expect(coord.getSnapshot().errorMessage).toContain('busy');
    await coord.dispose();
  });

  it('V09: Slime victory commits EXP, loot, and advances RNG once', async () => {
    const coord = createP1Coordinator();
    await coord.init();
    await coord.newGame('Kael');
    const initialRng = coord.getSnapshot().state!.rng.state;
    await coord.dispatch({ type: 'START_ENCOUNTER', enemyId: 'green_slime', encounterId: 'v09-e' });
    for (let i = 0; i < 5; i += 1) {
      await coord.dispatch({ type: 'USE_COMBAT_SKILL', skillId: 'basic_attack' });
      await coord.tick(1500);
    }
    const s = coord.getSnapshot().state!;
    expect(s.encounter).toBeNull();
    expect(s.character.exp).toBe(20);
    expect(s.skills.combat.exp).toBe(10);
    expect(s.rng.state).not.toBe(initialRng);
    expect(s.inventory.slots.some((sl) => sl?.itemId === 'slime_gel')).toBe(true);
    await coord.dispose();
  });

  it('V10: Beetle opens with shell_bash 14 damage and 6,000 ms cooldown', async () => {
    const coord = createP1Coordinator();
    await coord.init();
    await coord.newGame('Kael');
    await coord.dispatch({ type: 'START_ENCOUNTER', enemyId: 'cave_beetle', encounterId: 'v10-e' });
    await coord.tick(2000);
    const s = coord.getSnapshot().state!;
    expect(s.character.currentHp).toBe(36);
    expect(s.encounter!.enemyCooldownMs).toBe(6000);
    await coord.dispose();
  });

  it('V11: Player-first tie-break prevents simultaneous enemy hit on killing blow', async () => {
    const coord = createP1Coordinator();
    await coord.init();
    await coord.newGame('Kael');
    // Equip iron sword (ATK 14 -> basic attack deals 12, slash deals 20 -> 12 + 20 = 32 >= 30 HP!)
    await gatherMaterials(coord, 'starter_ore_vein', 4, 'v11-ore');
    await gatherMaterials(coord, 'starter_oak_tree', 1, 'v11-wood');
    for (let i = 1; i <= 2; i += 1) {
      await coord.dispatch({ type: 'START_CRAFT', recipeId: 'smelt_iron_ingot', actionId: `v11-s${i}` });
      await coord.tick(3000);
    }
    await coord.dispatch({ type: 'START_CRAFT', recipeId: 'craft_iron_sword', actionId: 'v11-sw' });
    await coord.tick(4000);
    const swIdx = coord.getSnapshot().state!.inventory.slots.findIndex(
      (s) => s?.kind === 'equipment' && s.itemId === 'iron_sword'
    );
    await coord.dispatch({ type: 'EQUIP_ITEM', slotIndex: swIdx });

    const hpBefore = coord.getSnapshot().state!.character.currentHp;
    await coord.dispatch({ type: 'START_ENCOUNTER', enemyId: 'green_slime', encounterId: 'v11-e' });
    // t=0..1500: basic_attack (slime takes 12 -> 18 HP; slime attack at t=2200 -> 700ms left)
    await coord.dispatch({ type: 'USE_COMBAT_SKILL', skillId: 'basic_attack' });
    await coord.tick(1500);
    // t=1500..2200: slime hits once (-5 HP), next slime attack at t=4400
    await coord.tick(1100); // t=2600 -> slime has 1800ms left
    const hpAfterFirstHit = coord.getSnapshot().state!.character.currentHp;
    expect(hpAfterFirstHit).toBeLessThan(hpBefore);

    // Issue slash (1800ms) at t=2600 -> exact tie with slime's second attack at t=4400!
    await coord.dispatch({ type: 'USE_COMBAT_SKILL', skillId: 'slash' });
    await coord.tick(1800);
    expect(coord.getSnapshot().state!.encounter).toBeNull();
    // Player-first tie-break: slime died before dealing its second hit
    expect(coord.getSnapshot().state!.character.currentHp).toBe(hpAfterFirstHit);
    await coord.dispose();
  });

  it('V12: Guard reduces damage by 40% and refreshes without stacking', async () => {
    const coord = createP1Coordinator();
    await coord.init();
    await coord.newGame('Kael');
    await coord.dispatch({ type: 'START_ENCOUNTER', enemyId: 'green_slime', encounterId: 'v12-e' });
    await coord.dispatch({ type: 'USE_COMBAT_SKILL', skillId: 'guard' });
    await coord.tick(800);
    expect(coord.getSnapshot().state!.encounter!.guardedRemainingMs).toBe(4000);
    await coord.tick(1400); // Slime hits at 2200 -> 3 dmg
    expect(coord.getSnapshot().state!.character.currentHp).toBe(47);
    await coord.dispose();
  });

  it('V13: Defeat recovers HP to 50% of max and grants no rewards', async () => {
    const coord = createP1Coordinator();
    await coord.init();
    await coord.newGame('Kael');
    await coord.dispatch({ type: 'START_ENCOUNTER', enemyId: 'green_slime', encounterId: 'v13-e' });
    await coord.tick(60000);
    const s = coord.getSnapshot().state!;
    expect(s.encounter).toBeNull();
    expect(s.character.currentHp).toBe(25);
    expect(s.character.exp).toBe(0);
    expect(s.inventory.slots.every((sl) => sl === null)).toBe(true);
    await coord.dispose();
  });

  it('V14: Retreat keeps HP and cooldowns and clears guarded', async () => {
    const coord = createP1Coordinator();
    await coord.init();
    await coord.newGame('Kael');
    await coord.dispatch({ type: 'START_ENCOUNTER', enemyId: 'cave_beetle', encounterId: 'v14-e1' });
    await coord.dispatch({ type: 'USE_COMBAT_SKILL', skillId: 'slash' });
    await coord.tick(1800);
    await coord.tick(200); // Beetle hits at 2000 for 14 dmg -> HP 36, slash CD 4800
    await coord.dispatch({ type: 'RETREAT' });
    const s = coord.getSnapshot().state!;
    expect(s.encounter).toBeNull();
    expect(s.character.currentHp).toBe(36);
    expect(s.cooldowns.slash).toBe(4800);
    await coord.dispose();
  });

  it('V15 & V16 & V17: Full bag victory creates bounded pending loot, blocks new activity, persists across reload, and supports Claim/Discard', async () => {
    const storage = new InMemoryStorageAdapter();
    const lock = new MemoryWriterLockAdapter();
    const coord = createP1Coordinator(storage, lock);
    await coord.init();
    await coord.newGame('Kael');

    // Fill all 8 slots with 8x20 oak_wood (160)
    await gatherMaterials(coord, 'starter_oak_tree', 160, 'v15-fill');
    await coord.dispatch({ type: 'START_ENCOUNTER', enemyId: 'green_slime', encounterId: 'v15-e' });
    for (let i = 0; i < 5; i += 1) {
      if (!coord.getSnapshot().state!.encounter) break;
      await coord.dispatch({ type: 'USE_COMBAT_SKILL', skillId: 'basic_attack' });
      await coord.tick(1500);
    }

    const bundleBefore = coord.getSnapshot().state!.pendingLoot!;
    expect(bundleBefore).not.toBeNull();
    expect(bundleBefore.entries.length).toBeLessThanOrEqual(4);
    expect(
      await coord.dispatch({
        type: 'START_GATHERING',
        nodeId: 'starter_ore_vein',
        actionId: 'v15-blocked',
      })
    ).toBe(false);
    expect(coord.getSnapshot().errorMessage).toContain('pending_loot_unclaimed');
    await coord.dispose();

    // V17: Reload restores identical pending loot IDs without reroll
    const coord2 = createP1Coordinator(storage, lock);
    await coord2.init();
    await coord2.continueGame();
    expect(coord2.getSnapshot().state!.pendingLoot).toEqual(bundleBefore);

    // V16: Discard 1 bag slot -> Claim Item -> Discard remaining (if any)
    await coord2.dispatch({ type: 'DISCARD_ITEM', slotIndex: 0, quantity: 20 });
    expect(
      await coord2.dispatch({
        type: 'CLAIM_PENDING_LOOT',
        entryId: bundleBefore.entries[0]!.entryId,
      })
    ).toBe(true);
    if (coord2.getSnapshot().state!.pendingLoot !== null) {
      expect(await coord2.dispatch({ type: 'DISCARD_PENDING_LOOT' })).toBe(true);
    }
    expect(coord2.getSnapshot().state!.pendingLoot).toBeNull();
    await coord2.dispose();
  });

  it('V18: Reload mid-encounter restores paused encounter with exact timers', async () => {
    const storage = new InMemoryStorageAdapter();
    const lock = new MemoryWriterLockAdapter();
    const clock = new ManualClockAdapter(1000);
    const c1 = createP1Coordinator(storage, lock, clock);
    await c1.init();
    await c1.newGame('Kael');
    await c1.dispatch({ type: 'START_ENCOUNTER', enemyId: 'green_slime', encounterId: 'v18-e' });
    await c1.dispatch({ type: 'USE_COMBAT_SKILL', skillId: 'basic_attack' });
    await c1.tick(600);
    await c1.dispose();

    clock.advance(30000);
    const c2 = createP1Coordinator(storage, lock, clock);
    await c2.init();
    await c2.continueGame();
    expect(c2.getSnapshot().state!.encounter?.status).toBe('paused');
    expect(c2.getSnapshot().state!.encounter?.playerAction?.remainingMs).toBe(900);
    expect(c2.getSnapshot().state!.encounter?.enemyAction.remainingMs).toBe(1600);
    await c2.dispose();
  });

  it('V19: v1 save migrates to durable v2 with no reward change', async () => {
    const storage = new InMemoryStorageAdapter();
    const lock = new MemoryWriterLockAdapter();
    storage.seedRawCurrentForTest({
      schemaVersion: 1,
      saveId: 'v19-save',
      revision: 4,
      savedAtMs: 8000,
      state: {
        schemaVersion: 1,
        saveId: 'v19-save',
        revision: 4,
        createdAtMs: 1000,
        lastUpdatedAtMs: 8000,
        character: { name: 'OldHero', originId: 'wanderer', level: 2, exp: 10 },
        skills: { mining: { level: 2, exp: 0 } },
        inventory: { slots: [{ itemId: 'iron_ore', quantity: 5 }, null] },
        miningNode: { nodeId: 'starter_ore_vein', charges: 1, respawnRemainingMs: 0 },
        activity: { status: 'idle', actionId: null, elapsedMs: 0, lastStopReason: 'completed' },
        completedActionIds: ['a1', 'a2', 'a3', 'a4', 'a5'],
      },
    });

    const coord = createP1Coordinator(storage, lock);
    await coord.init();
    expect(await coord.continueGame()).toBe(true);
    const s = coord.getSnapshot().state!;
    expect(s.schemaVersion).toBe(7);
    expect(s.character.level).toBe(2);
    expect(s.character.exp).toBe(10);
    expect(s.inventory.slots[0]).toEqual({ kind: 'stack', itemId: 'iron_ore', quantity: 5 });
    await coord.dispose();
  });

  it('V20: Level curve reaches L3 at 50+75 EXP with 260 next and caps at L10 with exp 0', () => {
    const track = { level: 1, exp: 0 };
    applyExpGain(track, 50 + 75, CHARACTER_THRESHOLDS);
    expect(track).toEqual({ level: 3, exp: 0 });
    expect(CHARACTER_THRESHOLDS[2]).toBe(260);

    applyExpGain(track, 100000, CHARACTER_THRESHOLDS);
    expect(track).toEqual({ level: 10, exp: 0 });
  });
});
