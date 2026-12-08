import { describe, expect, it } from 'vitest';
import { dispatchGameCommand } from '../../src/core/dispatch';
import { createInitialGameState } from '../../src/core/initial-state';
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

describe('P1 Tasks 9 & 10: Timed Combat, Defeat Recovery, Retreat & Pause', () => {
  it('L1 no gear vs slime: five basic attacks win at 7,500 ms with player HP 35', () => {
    let state = createInitialGameState({ characterName: 'Aria', saveId: 'c1', nowMs: 0, rngSeed: 1 });
    state = mustDispatch(
      state,
      { type: 'START_ENCOUNTER', enemyId: 'green_slime', encounterId: 'enc-1' },
      0
    ).nextState;

    let now = 0;
    for (let i = 0; i < 5; i += 1) {
      state = mustDispatch(state, { type: 'USE_COMBAT_SKILL', skillId: 'basic_attack' }, now).nextState;
      now += 1500;
      state = mustDispatch(state, { type: 'TICK', deltaMs: 1500 }, now).nextState;
    }

    expect(now).toBe(7500);
    expect(state.encounter).toBeNull();
    expect(state.character.currentHp).toBe(35); // 3 slime hits of 5 dmg at 2200, 4400, 6600
    expect(state.character.exp).toBe(20);
    expect(state.skills.combat.exp).toBe(10);
    expect(state.completedActionIds).toContain('enc-1');
  });

  it('tie at 2,200 ms: player slash that kills resolves first and player takes no damage', () => {
    let state = createInitialGameState({ characterName: 'Aria', saveId: 'c2', nowMs: 0, rngSeed: 1 });
    state = mustDispatch(
      state,
      { type: 'START_ENCOUNTER', enemyId: 'green_slime', encounterId: 'enc-tie' },
      0
    ).nextState;
    state.encounter!.enemyHp = 11;

    state = mustDispatch(state, { type: 'TICK', deltaMs: 400 }, 400).nextState;
    state = mustDispatch(state, { type: 'USE_COMBAT_SKILL', skillId: 'slash' }, 400).nextState;
    // Both slash (1800ms) and slime (1800ms left) resolve at t=2200
    state = mustDispatch(state, { type: 'TICK', deltaMs: 1800 }, 2200).nextState;

    expect(state.encounter).toBeNull();
    expect(state.character.currentHp).toBe(50);
  });

  it('guard reduces slime hit to 3, refreshes duration without stacking, and exact expiry does not reduce hit (A4)', () => {
    let state = createInitialGameState({ characterName: 'Aria', saveId: 'c3', nowMs: 0, rngSeed: 1 });
    state = mustDispatch(
      state,
      { type: 'START_ENCOUNTER', enemyId: 'green_slime', encounterId: 'enc-guard' },
      0
    ).nextState;

    state = mustDispatch(state, { type: 'USE_COMBAT_SKILL', skillId: 'guard' }, 0).nextState;
    state = mustDispatch(state, { type: 'TICK', deltaMs: 800 }, 800).nextState;
    expect(state.encounter!.guardedRemainingMs).toBe(4000);

    // Slime hits at t=2200 (1400ms later) while guarded -> 3 dmg (50 -> 47)
    state = mustDispatch(state, { type: 'TICK', deltaMs: 1400 }, 2200).nextState;
    expect(state.character.currentHp).toBe(47);
    expect(state.encounter!.guardedRemainingMs).toBe(2600);

    // Exact expiry at t=4800 when enemy hits at t=4800: set enemy remainingMs to 2600
    state.encounter!.enemyAction.remainingMs = 2600;
    state = mustDispatch(state, { type: 'TICK', deltaMs: 2600 }, 4800).nextState;
    // Status expires BEFORE enemy action at same timestamp -> full 5 dmg (47 -> 42)
    expect(state.encounter!.guardedRemainingMs).toBe(0);
    expect(state.character.currentHp).toBe(42);
  });

  it('beetle opens with shell_bash for 14 damage then basic attack for 10 until CD 6,000 ms ends', () => {
    let state = createInitialGameState({ characterName: 'Aria', saveId: 'c4', nowMs: 0, rngSeed: 1 });
    state = mustDispatch(
      state,
      { type: 'START_ENCOUNTER', enemyId: 'cave_beetle', encounterId: 'enc-beetle' },
      0
    ).nextState;
    expect(state.encounter!.enemyAction.skillId).toBe('shell_bash');

    state = mustDispatch(state, { type: 'TICK', deltaMs: 2000 }, 2000).nextState;
    expect(state.character.currentHp).toBe(36); // 50 - 14
    expect(state.encounter!.enemyCooldownMs).toBe(6000);
    expect(state.encounter!.enemyAction.skillId).toBe('enemy_attack');

    state = mustDispatch(state, { type: 'TICK', deltaMs: 2000 }, 4000).nextState;
    expect(state.character.currentHp).toBe(26); // 36 - 10
  });

  it('slash rejected during 5,000 ms cooldown after completion and available again after 5,000 ms', () => {
    let state = createInitialGameState({ characterName: 'Aria', saveId: 'c5', nowMs: 0, rngSeed: 1 });
    state = mustDispatch(
      state,
      { type: 'START_ENCOUNTER', enemyId: 'cave_beetle', encounterId: 'enc-cd' },
      0
    ).nextState;

    state = mustDispatch(state, { type: 'USE_COMBAT_SKILL', skillId: 'slash' }, 0).nextState;
    state = mustDispatch(state, { type: 'TICK', deltaMs: 1800 }, 1800).nextState;
    expect(state.cooldowns.slash).toBe(5000);

    const onCd = dispatchGameCommand(state, { type: 'USE_COMBAT_SKILL', skillId: 'slash' }, 1800);
    expect(onCd.ok).toBe(false);

    state = mustDispatch(state, { type: 'TICK', deltaMs: 5000 }, 6800).nextState;
    expect(state.cooldowns.slash).toBe(0);
    expect(
      dispatchGameCommand(state, { type: 'USE_COMBAT_SKILL', skillId: 'slash' }, 6800).ok
    ).toBe(true);
  });

  it('Review Focus #3: huge TICK 60,000 ms with idle player ends in exactly one defeat and recovers HP to 50%', () => {
    let state = createInitialGameState({ characterName: 'Aria', saveId: 'c6', nowMs: 0, rngSeed: 1 });
    state = mustDispatch(
      state,
      { type: 'START_ENCOUNTER', enemyId: 'green_slime', encounterId: 'enc-defeat' },
      0
    ).nextState;

    const res = mustDispatch(state, { type: 'TICK', deltaMs: 60000 }, 60000);
    state = res.nextState;
    expect(state.encounter).toBeNull();
    expect(state.character.currentHp).toBe(25); // floor(50 * 0.5)
    expect(state.character.exp).toBe(0);
    expect(state.skills.combat.exp).toBe(0);
    expect(state.inventory.slots.every((s) => s === null)).toBe(true);
    expect(res.events.filter((e) => e.type === 'ENCOUNTER_ENDED')).toHaveLength(1);
    expect(res.events.some((e) => e.type === 'ENCOUNTER_ENDED' && e.outcome === 'defeat')).toBe(true);
  });

  it('Review Focus #4: retreat keeps HP and cooldowns, clears guarded, cancels pending action without cooldown', () => {
    let state = createInitialGameState({ characterName: 'Aria', saveId: 'c7', nowMs: 0, rngSeed: 1 });
    state = mustDispatch(
      state,
      { type: 'START_ENCOUNTER', enemyId: 'cave_beetle', encounterId: 'enc-r1' },
      0
    ).nextState;

    // Complete slash (CD 5000), then start guard and retreat before guard finishes
    state = mustDispatch(state, { type: 'USE_COMBAT_SKILL', skillId: 'slash' }, 0).nextState;
    state = mustDispatch(state, { type: 'TICK', deltaMs: 1800 }, 1800).nextState;
    expect(state.cooldowns.slash).toBe(5000);

    state = mustDispatch(state, { type: 'USE_COMBAT_SKILL', skillId: 'guard' }, 1800).nextState;
    state = mustDispatch(state, { type: 'TICK', deltaMs: 400 }, 2200).nextState;
    // Beetle hit at t=2000 for 14 dmg -> HP 36, slash CD 4600, guard still pending (400ms left)
    const retreated = mustDispatch(state, { type: 'RETREAT' }, 2200);
    state = retreated.nextState;
    expect(state.encounter).toBeNull();
    expect(state.character.currentHp).toBe(36);
    expect(state.cooldowns.slash).toBe(4600);
    expect(state.cooldowns.guard).toBe(0); // cancelled action starts no cooldown
    expect(state.character.exp).toBe(0);

    // Immediate re-entry preserves slash cooldown and has no guarded status
    state = mustDispatch(
      state,
      { type: 'START_ENCOUNTER', enemyId: 'green_slime', encounterId: 'enc-r2' },
      2200
    ).nextState;
    expect(state.cooldowns.slash).toBe(4600);
    expect(state.encounter!.guardedRemainingMs).toBe(0);
  });

  it('paused encounter freezes enemy hits and cooldowns; resume continues exact timers; retreat while paused allowed', () => {
    let state = createInitialGameState({ characterName: 'Aria', saveId: 'c8', nowMs: 0, rngSeed: 1 });
    state = mustDispatch(
      state,
      { type: 'START_ENCOUNTER', enemyId: 'green_slime', encounterId: 'enc-p' },
      0
    ).nextState;
    state = mustDispatch(state, { type: 'USE_COMBAT_SKILL', skillId: 'slash' }, 0).nextState;
    state = mustDispatch(state, { type: 'TICK', deltaMs: 1800 }, 1800).nextState;
    state = mustDispatch(state, { type: 'PAUSE_ENCOUNTER', reason: 'user' }, 1800).nextState;

    // Tick while paused does not advance enemy or cooldowns
    state = mustDispatch(state, { type: 'TICK', deltaMs: 5000 }, 6800).nextState;
    expect(state.encounter!.status).toBe('paused');
    expect(state.encounter!.enemyAction.remainingMs).toBe(400);
    expect(state.cooldowns.slash).toBe(5000);
    expect(state.character.currentHp).toBe(50);

    // Resume continues exact remainingMs
    state = mustDispatch(state, { type: 'RESUME_ENCOUNTER' }, 6800).nextState;
    state = mustDispatch(state, { type: 'TICK', deltaMs: 400 }, 7200).nextState;
    expect(state.character.currentHp).toBe(45);
    expect(state.cooldowns.slash).toBe(4600);

    // Retreat while paused allowed
    state = mustDispatch(state, { type: 'PAUSE_ENCOUNTER', reason: 'user' }, 7200).nextState;
    state = mustDispatch(state, { type: 'RETREAT' }, 7200).nextState;
    expect(state.encounter).toBeNull();
  });

  it('START_ENCOUNTER rejected busy while gathering and pending_loot_unclaimed with bundle', () => {
    let state = createInitialGameState({ characterName: 'Aria', saveId: 'c9', nowMs: 0, rngSeed: 1 });
    state = mustDispatch(
      state,
      { type: 'START_GATHERING', nodeId: 'starter_ore_vein', actionId: 'g1' },
      0
    ).nextState;
    const busy = dispatchGameCommand(
      state,
      { type: 'START_ENCOUNTER', enemyId: 'green_slime', encounterId: 'e1' },
      0
    );
    expect(busy.ok).toBe(false);
    if (!busy.ok) expect(busy.reason).toContain('busy');

    state = mustDispatch(state, { type: 'STOP_ACTIVITY' }, 0).nextState;
    state.pendingLoot = {
      bundleId: 'b1',
      sourceEncounterId: 'e0',
      entries: [{ entryId: 'e0:0', itemId: 'slime_gel', quantity: 1 }],
    };
    const pending = dispatchGameCommand(
      state,
      { type: 'START_ENCOUNTER', enemyId: 'green_slime', encounterId: 'e2' },
      0
    );
    expect(pending.ok).toBe(false);
    if (!pending.ok) expect(pending.reason).toContain('pending_loot_unclaimed');
  });
});
