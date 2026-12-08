import { describe, expect, it } from 'vitest';
import { CONTENT } from '../../src/core/content';
import { dispatchGameCommand } from '../../src/core/dispatch';
import { createInitialGameState } from '../../src/core/initial-state';
import { countItem } from '../../src/core/inventory';
import { reconcileOffline } from '../../src/core/reconciliation';
import type { GameState } from '../../src/core/types';

function runOnlineRepeatMining(rebirthCount: number, durationMs: number): {
  oreGained: number;
  charExp: number;
  miningExp: number;
  goldValue: number;
  slotsUsed: number;
} {
  let state: GameState = createInitialGameState({
    characterName: 'BalanceHero',
    saveId: `bal-${rebirthCount}`,
    nowMs: 1000,
    rngSeed: 12345,
    originId: 'wanderer',
  });
  state.rebirth.count = rebirthCount;

  const start = dispatchGameCommand(
    state,
    {
      type: 'START_GATHERING',
      nodeId: 'starter_ore_vein',
      actionId: 'bal-mine',
      repeat: 'repeat_until_stop',
    },
    1000
  );
  if (!start.ok) throw new Error(start.reason);
  state = start.nextState;

  let t = 1000;
  const step = 1000;
  for (let elapsed = 0; elapsed < durationMs; elapsed += step) {
    t += step;
    const tick = dispatchGameCommand(state, { type: 'TICK', deltaMs: step }, t);
    if (!tick.ok) throw new Error(tick.reason);
    state = tick.nextState;
  }

  const oreGained = countItem(state.inventory, 'iron_ore');
  const slotsUsed = state.inventory.slots.filter((s) => s !== null).length;
  return {
    oreGained,
    charExp: state.character.exp + (state.character.level - 1) * 50,
    miningExp: state.skills.mining.exp + (state.skills.mining.level - 1) * 20,
    goldValue: oreGained * CONTENT.merchantSellPrices.iron_ore,
    slotsUsed,
  };
}

describe('P4 Task 6: Headless V1 Balance Harness (D5)', () => {
  it('Life-only repeat mining: Legacy R=0 vs R=1 vs R=4 stays bounded and monotonic', () => {
    const windowMs = 10 * 60 * 1000; // 10 minutes
    const r0 = runOnlineRepeatMining(0, windowMs);
    const r1 = runOnlineRepeatMining(1, windowMs);
    const r4 = runOnlineRepeatMining(4, windowMs);

    expect(r0.oreGained).toBeGreaterThan(0);
    expect(r1.oreGained).toBeGreaterThanOrEqual(r0.oreGained);
    expect(r4.oreGained).toBeGreaterThanOrEqual(r1.oreGained);
    // Bounded: even at R=4 (+25% speed), output cannot exceed 1.5x of R=0
    expect(r4.oreGained).toBeLessThanOrEqual(Math.ceil(r0.oreGained * 1.5));
    // Inventory pressure stays within 8 slots for 10m window
    expect(r4.slotsUsed).toBeLessThanOrEqual(8);
  });

  it('Online repeat vs Offline reconciliation parity with identical RNG seed (10m window)', () => {
    const windowMs = 10 * 60 * 1000;
    const online = runOnlineRepeatMining(0, windowMs);

    let state = createInitialGameState({
      characterName: 'BalanceHero',
      saveId: 'bal-offline',
      nowMs: 1000,
      rngSeed: 12345,
      originId: 'wanderer',
    });
    state.offlineConsent = true;
    const start = dispatchGameCommand(
      state,
      {
        type: 'START_GATHERING',
        nodeId: 'starter_ore_vein',
        actionId: 'bal-mine',
        repeat: 'repeat_until_stop',
      },
      1000
    );
    if (!start.ok) throw new Error(start.reason);

    const rec = reconcileOffline(start.nextState, 1000 + windowMs);
    const offlineOre = countItem(rec.nextState.inventory, 'iron_ore');
    expect(offlineOre).toBe(online.oreGained);
  });

  it('Combat vs Life-only baseline: Green Slime victory yields positive EXP and survives Lv1 starter', () => {
    let state = createInitialGameState({
      characterName: 'Fighter',
      saveId: 'bal-combat',
      nowMs: 1000,
      rngSeed: 12345,
      originId: 'wanderer',
    });
    const start = dispatchGameCommand(
      state,
      { type: 'START_ENCOUNTER', enemyId: 'green_slime', encounterId: 'bal-enc-1' },
      1000
    );
    if (!start.ok) throw new Error(start.reason);
    state = start.nextState;

    let t = 1000;
    while (state.encounter !== null && t < 60_000) {
      if (state.encounter.playerAction === null && state.cooldowns.basic_attack === 0) {
        const atk = dispatchGameCommand(state, { type: 'USE_COMBAT_SKILL', skillId: 'basic_attack' }, t);
        if (atk.ok) state = atk.nextState;
      }
      t += 500;
      const tick = dispatchGameCommand(state, { type: 'TICK', deltaMs: 500 }, t);
      if (tick.ok) state = tick.nextState;
    }

    expect(state.encounter).toBeNull();
    expect(state.records.bestiary.green_slime?.defeated).toBe(1);
    expect(state.character.exp).toBeGreaterThan(0);
    expect(state.skills.combat.exp).toBeGreaterThan(0);
  });
});
