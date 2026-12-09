import { describe, expect, it } from 'vitest';
import { computeDamage } from '../../src/core/combat-math';
import { CONTENT, RULES } from '../../src/core/content';
import { dispatchGameCommand } from '../../src/core/dispatch';
import { currentStats } from '../../src/core/equipment';
import { createInitialGameState } from '../../src/core/initial-state';
import { parseSaveEnvelope } from '../../src/core/migration';
import type { GameState, SaveEnvelopeV4 } from '../../src/core/types';

function makeState(overrides?: Partial<GameState>): GameState {
  const base = createInitialGameState({
    characterName: 'Aria',
    saveId: 'p3b-test',
    nowMs: 1000,
    rngSeed: 42,
    originId: 'human',
  });
  return { ...base, ...overrides };
}

function mustDispatch(state: GameState, cmd: Parameters<typeof dispatchGameCommand>[1], nowMs: number) {
  const res = dispatchGameCommand(state, cmd, nowMs);
  if (!res.ok) {
    throw new Error(`Expected command ${cmd.type} to succeed, got: ${res.reason}`);
  }
  return res;
}

describe('P3b World, Economy & Records Regression Suite (D10–D16)', () => {
  it('D10: Area selection enforces level gates, discovers areas, and blocks travel while busy', () => {
    let state = makeState();
    expect(state.world.currentAreaId).toBe('starting_home');

    // Travel to Lv1 area succeeds
    const r1 = mustDispatch(state, { type: 'SELECT_AREA', areaId: 'whispering_forest' }, 2000);
    state = r1.nextState;
    expect(state.world.currentAreaId).toBe('whispering_forest');
    expect(r1.events.some((e) => e.type === 'AREA_SELECTED' && e.areaId === 'whispering_forest')).toBe(true);

    // Travel to Lv2 area rejected while Lv1
    const rLocked = dispatchGameCommand(state, { type: 'SELECT_AREA', areaId: 'iron_cavern' }, 2100);
    expect(rLocked.ok).toBe(false);
    if (!rLocked.ok) expect(rLocked.reason).toContain('requirement_not_met');

    // Raise level to 2 -> travel to iron_cavern succeeds and adds to discoveredAreaIds
    state = { ...state, character: { ...state.character, level: 2 } };
    const r2 = mustDispatch(state, { type: 'SELECT_AREA', areaId: 'iron_cavern' }, 2200);
    state = r2.nextState;
    expect(state.world.currentAreaId).toBe('iron_cavern');
    expect(state.world.discoveredAreaIds).toContain('iron_cavern');

    // Start gathering -> travel is blocked as busy
    const rGather = mustDispatch(
      state,
      { type: 'START_GATHERING', nodeId: 'starter_ore_vein', actionId: 'g-1' },
      2300
    );
    const rBusy = dispatchGameCommand(
      rGather.nextState,
      { type: 'SELECT_AREA', areaId: 'starting_home' },
      2400
    );
    expect(rBusy.ok).toBe(false);
    if (!rBusy.ok) expect(rBusy.reason).toContain('busy');
  });

  it('D11: Merchant Buy/Sell is atomic with Gold, records Collection on buy, and only sells from bag', () => {
    let state = makeState();
    expect(state.wallet.gold).toBe(20);

    // Buy 2 wheat_seed (5g each = 10g)
    const rBuy = mustDispatch(state, { type: 'BUY_ITEM', itemId: 'wheat_seed', quantity: 2 }, 2000);
    state = rBuy.nextState;
    expect(state.wallet.gold).toBe(10);
    expect(state.inventory.slots[0]).toEqual({ kind: 'stack', itemId: 'wheat_seed', quantity: 2 });
    expect(state.records.collection).toContain('wheat_seed');

    // Insufficient gold rejected atomically
    const rPoor = dispatchGameCommand(state, { type: 'BUY_ITEM', itemId: 'herb', quantity: 2 }, 2100);
    expect(rPoor.ok).toBe(false);
    if (!rPoor.ok) expect(rPoor.reason).toContain('requirement_not_met');

    // Sell 1 wheat_seed from bag slot 0 (+2g)
    const rSell = mustDispatch(state, { type: 'SELL_ITEM', slotIndex: 0, quantity: 1 }, 2200);
    state = rSell.nextState;
    expect(state.wallet.gold).toBe(12);
    expect(state.inventory.slots[0]).toEqual({ kind: 'stack', itemId: 'wheat_seed', quantity: 1 });

    // Empty bag slot cannot be sold (even if item exists in Home storage or equipped)
    const rEmpty = dispatchGameCommand(state, { type: 'SELL_ITEM', slotIndex: 1, quantity: 1 }, 2300);
    expect(rEmpty.ok).toBe(false);
    if (!rEmpty.ok) expect(rEmpty.reason).toContain('invalid_slot');
  });

  it('D12 & D13: Dungeon 2-stage flow, Pending Loot blocks CONTINUE_DUNGEON, and Boss Phase 2 quake_slam telegraph mitigated by Guard', () => {
    let state = makeState();
    // Level 5 + strong weapon + Ancient Ruins
    state.character.level = 5;
    state.character.currentHp = 90;
    state.equipment.weapon = {
      kind: 'equipment',
      itemId: 'iron_sword',
      instanceId: 'eq-sword-1',
      rarity: 'uncommon',
      affixId: 'sharp',
      enhancementLevel: 3,
    };
    state = mustDispatch(state, { type: 'SELECT_AREA', areaId: 'ancient_ruins' }, 2000).nextState;

    // Fill all 8 bag slots with full stacks (20) so Stage 0 victory creates pendingLoot
    state.inventory.slots = [
      { kind: 'stack', itemId: 'oak_wood', quantity: 20 },
      { kind: 'stack', itemId: 'oak_wood', quantity: 20 },
      { kind: 'stack', itemId: 'oak_wood', quantity: 20 },
      { kind: 'stack', itemId: 'oak_wood', quantity: 20 },
      { kind: 'stack', itemId: 'oak_wood', quantity: 20 },
      { kind: 'stack', itemId: 'oak_wood', quantity: 20 },
      { kind: 'stack', itemId: 'oak_wood', quantity: 20 },
      { kind: 'stack', itemId: 'oak_wood', quantity: 20 },
    ];

    // Enter Ruins Sanctum -> Stage 0: cave_beetle
    const rStart = mustDispatch(
      state,
      { type: 'START_DUNGEON', dungeonId: 'ruins_dungeon', runId: 'run-1' },
      2100
    );
    state = rStart.nextState;
    expect(state.dungeon).toEqual({
      dungeonId: 'ruins_dungeon',
      runId: 'run-1',
      stageIndex: 0,
      awaitingContinue: false,
    });
    expect(state.encounter?.enemyId).toBe('cave_beetle');
    expect(state.records.bestiary.cave_beetle?.discovered).toBe(true);
    expect(state.records.bestiary.cave_beetle?.defeated).toBe(0);

    // Defeat Stage 0 cave_beetle
    let t = 2100;
    while (state.encounter !== null) {
      if (state.encounter.playerAction === null && state.cooldowns.basic_attack === 0) {
        state = mustDispatch(state, { type: 'USE_COMBAT_SKILL', skillId: 'basic_attack' }, t).nextState;
      }
      t += 500;
      state = mustDispatch(state, { type: 'TICK', deltaMs: 500 }, t).nextState;
    }

    expect(state.dungeon?.awaitingContinue).toBe(true);
    expect(state.pendingLoot).not.toBeNull();
    expect(state.records.bestiary.cave_beetle?.defeated).toBe(1);
    // D15: Pending loot items are NOT in collection yet
    expect(state.records.collection).not.toContain('iron_ore');

    // D12: CONTINUE_DUNGEON blocked while pendingLoot exists
    const rBlocked = dispatchGameCommand(state, { type: 'CONTINUE_DUNGEON' }, t + 100);
    expect(rBlocked.ok).toBe(false);
    if (!rBlocked.ok) expect(rBlocked.reason).toContain('pending_loot_unclaimed');

    // Free two bag slots and claim pending loot -> collection updates
    state = mustDispatch(state, { type: 'DISCARD_ITEM', slotIndex: 6, quantity: 20 }, t + 200).nextState;
    state = mustDispatch(state, { type: 'DISCARD_ITEM', slotIndex: 7, quantity: 20 }, t + 250).nextState;
    state = mustDispatch(state, { type: 'CLAIM_PENDING_LOOT' }, t + 300).nextState;
    expect(state.pendingLoot).toBeNull();
    expect(state.records.collection).toContain('iron_ore');

    // Advance to Stage 1: Ancient Guardian (Boss)
    const rCont = mustDispatch(state, { type: 'CONTINUE_DUNGEON' }, t + 400);
    state = rCont.nextState;
    expect(state.dungeon?.stageIndex).toBe(1);
    expect(state.encounter?.enemyId).toBe('ancient_guardian');
    expect(state.encounter?.bossPhase).toBe(1);
    expect(state.encounter?.telegraphing).toBe(false);

    // Damage boss until Phase 2 telegraph triggers
    let sawTelegraph = false;
    let guardedQuakeDamage: number | null = null;
    while (state.encounter !== null && !sawTelegraph) {
      if (state.encounter.playerAction === null && state.cooldowns.basic_attack === 0) {
        state = mustDispatch(state, { type: 'USE_COMBAT_SKILL', skillId: 'basic_attack' }, t).nextState;
      }
      t += 500;
      const tickRes = mustDispatch(state, { type: 'TICK', deltaMs: 500 }, t);
      state = tickRes.nextState;
      if (tickRes.events.some((e) => e.type === 'BOSS_TELEGRAPH')) {
        sawTelegraph = true;
      }
    }

    expect(sawTelegraph).toBe(true);
    expect(state.encounter?.bossPhase).toBe(2);
    expect(state.encounter?.telegraphing).toBe(true);
    expect(state.encounter?.enemyAction.skillId).toBe('quake_slam');

    // Use Guard during telegraph and observe reduced quake_slam damage
    if (state.encounter?.playerAction === null && state.cooldowns.guard === 0) {
      state = mustDispatch(state, { type: 'USE_COMBAT_SKILL', skillId: 'guard' }, t).nextState;
    }
    while (state.encounter !== null && guardedQuakeDamage === null) {
      t += 500;
      const tickRes = mustDispatch(state, { type: 'TICK', deltaMs: 500 }, t);
      state = tickRes.nextState;
      const quakeEv = tickRes.events.find(
        (e) => e.type === 'COMBAT_ACTION_RESOLVED' && e.actor === 'enemy' && e.skillId === 'quake_slam'
      );
      if (quakeEv && quakeEv.type === 'COMBAT_ACTION_RESOLVED') {
        guardedQuakeDamage = quakeEv.damage;
      }
    }
    const playerArmor = currentStats(state).armor;
    const unmitigated = computeDamage({
      attack: CONTENT.enemies.ancient_guardian.attack,
      coefficient: CONTENT.enemies.ancient_guardian.boss!.coefficient,
      targetArmor: playerArmor,
      incomingMultiplier: 1.0,
    });
    const expectedGuarded = computeDamage({
      attack: CONTENT.enemies.ancient_guardian.attack,
      coefficient: CONTENT.enemies.ancient_guardian.boss!.coefficient,
      targetArmor: playerArmor,
      incomingMultiplier: RULES.guardedIncomingMultiplier,
    });
    expect(guardedQuakeDamage).toBe(expectedGuarded);
    expect(guardedQuakeDamage!).toBeLessThan(unmitigated);

    // Finish the boss -> DUNGEON_COMPLETED + first_boss_clear achievement
    let sawDungeonCompleted = false;
    while (state.encounter !== null) {
      if (state.encounter.playerAction === null && state.cooldowns.basic_attack === 0) {
        state = mustDispatch(state, { type: 'USE_COMBAT_SKILL', skillId: 'basic_attack' }, t).nextState;
      }
      t += 500;
      const tickRes = mustDispatch(state, { type: 'TICK', deltaMs: 500 }, t);
      state = tickRes.nextState;
      if (tickRes.events.some((e) => e.type === 'DUNGEON_COMPLETED')) {
        sawDungeonCompleted = true;
      }
    }

    expect(sawDungeonCompleted).toBe(true);
    expect(state.dungeon).toBeNull();
    expect(state.records.bestiary.ancient_guardian?.defeated).toBe(1);
    expect(state.records.achievements).toContain('first_boss_clear');
  });

  it('D14 & Review Focus #4: q_first_harvest requires Wheat in bag (never Home storage) and claims atomically', () => {
    let state = makeState();
    // Put 2 wheat in Home storage, 0 in bag
    state.home.storage.slots[0] = { kind: 'stack', itemId: 'wheat', quantity: 2 };

    // Attempt claim -> MUST fail (bag-only rule!)
    const rStorageFail = dispatchGameCommand(
      state,
      { type: 'CLAIM_QUEST', questId: 'q_first_harvest' },
      2000
    );
    expect(rStorageFail.ok).toBe(false);
    if (!rStorageFail.ok) expect(rStorageFail.reason).toContain('missing_inputs');

    // Withdraw 2 wheat from Home storage to bag -> quest becomes ready
    const rWithdraw = mustDispatch(
      state,
      { type: 'WITHDRAW_FROM_STORAGE', storageSlotIndex: 0, quantity: 2 },
      2100
    );
    state = rWithdraw.nextState;
    expect(state.quests.q_first_harvest.status).toBe('ready');

    // Claim quest -> atomically removes 2 wheat, adds 2 wheat_seed, +25g, +20 Char EXP
    const rClaim = mustDispatch(state, { type: 'CLAIM_QUEST', questId: 'q_first_harvest' }, 2200);
    state = rClaim.nextState;
    expect(state.quests.q_first_harvest.status).toBe('claimed');
    expect(state.wallet.gold).toBe(45);
    expect(state.character.exp).toBe(20);
    expect(state.inventory.slots[0]).toEqual({ kind: 'stack', itemId: 'wheat_seed', quantity: 2 });

    // Double claim rejected
    const rDup = dispatchGameCommand(state, { type: 'CLAIM_QUEST', questId: 'q_first_harvest' }, 2300);
    expect(rDup.ok).toBe(false);
    if (!rDup.ok) expect(rDup.reason).toContain('duplicate_action');
  });

  it('D15: Quest triggers & Achievements unlock once (deduped) on gather, craft, and victory', () => {
    let state = makeState();
    // Gather 1 ore -> first_gather unlocked
    state = mustDispatch(
      state,
      { type: 'START_GATHERING', nodeId: 'starter_ore_vein', actionId: 'g-1' },
      2000
    ).nextState;
    const rGatherDone = mustDispatch(state, { type: 'TICK', deltaMs: 5000 }, 7000);
    state = rGatherDone.nextState;
    expect(state.records.achievements).toContain('first_gather');
    expect(state.records.collection).toContain('iron_ore');

    // Second gather does NOT duplicate first_gather
    state = mustDispatch(
      state,
      { type: 'START_GATHERING', nodeId: 'starter_ore_vein', actionId: 'g-2' },
      7100
    ).nextState;
    state = mustDispatch(state, { type: 'TICK', deltaMs: 5000 }, 12100).nextState;
    expect(state.records.achievements.filter((a) => a === 'first_gather')).toHaveLength(1);

    // Craft iron_pickaxe -> first_craft unlocked + q_first_tools ready
    state.inventory.slots[1] = { kind: 'stack', itemId: 'iron_ingot', quantity: 2 };
    state.inventory.slots[2] = { kind: 'stack', itemId: 'oak_wood', quantity: 1 };
    state = mustDispatch(
      state,
      { type: 'START_CRAFT', recipeId: 'craft_iron_pickaxe', actionId: 'c-1' },
      12200
    ).nextState;
    state = mustDispatch(state, { type: 'TICK', deltaMs: 5000 }, 17200).nextState;
    expect(state.records.achievements).toContain('first_craft');
    expect(state.quests.q_first_tools.status).toBe('ready');

    // Defeat green_slime -> first_victory unlocked + q_first_victory ready
    state = mustDispatch(
      state,
      { type: 'START_ENCOUNTER', enemyId: 'green_slime', encounterId: 'e-1' },
      17300
    ).nextState;
    let t = 17300;
    while (state.encounter !== null) {
      if (state.encounter.playerAction === null && state.cooldowns.basic_attack === 0) {
        state = mustDispatch(state, { type: 'USE_COMBAT_SKILL', skillId: 'basic_attack' }, t).nextState;
      }
      t += 500;
      state = mustDispatch(state, { type: 'TICK', deltaMs: 500 }, t).nextState;
    }
    expect(state.records.achievements).toContain('first_victory');
    expect(state.quests.q_first_victory.status).toBe('ready');
    expect(state.records.bestiary.green_slime).toEqual({ discovered: true, defeated: 1 });
  });

  it('D16: v4 -> v5 migration preserves P3a state, initializes P3b defaults, and rejects v6', () => {
    const v5 = makeState();
    const {
      wallet: _w,
      world: _wo,
      dungeon: _d,
      quests: _q,
      records: _r,
      rebirth: _rb,
      recentActionIds: _ra,
      nextEventSeq: _ne,
      ...rest
    } = v5;
    const v4Env: SaveEnvelopeV4 = {
      schemaVersion: 4,
      saveId: v5.saveId,
      revision: 3,
      savedAtMs: 5000,
      state: {
        ...rest,
        schemaVersion: 4,
        revision: 3,
        character: { ...rest.character, originId: 'dwarf', classId: 'warrior', currentHp: 50 },
        home: { ...rest.home, forgeLevel: 2 },
        completedActionIds: [],
      },
    };

    const parsed = parseSaveEnvelope(v4Env);
    expect(parsed).not.toBeNull();
    expect(parsed?.migratedFrom).toBe(4);
    expect(parsed?.envelope.schemaVersion).toBe(7);
    expect(parsed?.envelope.state.character.originId).toBe('dwarf');
    expect(parsed?.envelope.state.character.classId).toBe('warrior');
    expect(parsed?.envelope.state.home.forgeLevel).toBe(2);
    expect(parsed?.envelope.state.wallet.gold).toBe(20);
    expect(parsed?.envelope.state.world.currentAreaId).toBe('starting_home');
    expect(parsed?.envelope.state.dungeon).toBeNull();
    expect(parsed?.envelope.state.quests.q_first_harvest.status).toBe('active');
    expect(parsed?.envelope.state.records.bestiary.ancient_guardian).toEqual({
      discovered: false,
      defeated: 0,
    });

    // Reject unknown future v7
    expect(parseSaveEnvelope({ ...parsed?.envelope, schemaVersion: 8 })).toBeNull();
  });
});
