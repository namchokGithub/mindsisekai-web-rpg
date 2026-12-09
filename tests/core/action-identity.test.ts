import { describe, expect, it } from 'vitest';
import { registerSessionId } from '../../src/core/action-identity';
import { RULES } from '../../src/core/content';
import { dispatchGameCommand } from '../../src/core/dispatch';
import { createInitialGameState } from '../../src/core/initial-state';
import { applyItemDelta } from '../../src/core/inventory';
import { parseSaveEnvelope } from '../../src/core/migration';
import type { GameState } from '../../src/core/types';
import v6Fixture from '../migration/fixtures/v6.json';

function fresh(): GameState {
  return createInitialGameState({ characterName: 'Id', saveId: 'id-1', nowMs: 0, rngSeed: 3 });
}

function mustDispatch(state: GameState, cmd: Parameters<typeof dispatchGameCommand>[1], nowMs: number) {
  const res = dispatchGameCommand(state, cmd, nowMs);
  if (!res.ok) throw new Error(res.reason);
  return res;
}

describe('Hardening Task 2: Bounded Action Identity', () => {
  it('registerSessionId rejects a duplicate and leaves the ring unchanged', () => {
    const state = fresh();
    expect(registerSessionId(state, '  a-1 ')).toBe('a-1');
    expect(() => registerSessionId(state, 'a-1')).toThrow(/^duplicate_action:/);
    expect(state.recentActionIds).toEqual(['a-1']);
  });

  it('registerSessionId rejects an empty id with requirement_not_met', () => {
    expect(() => registerSessionId(fresh(), '   ')).toThrow(/^requirement_not_met:/);
  });

  it('ring drops the oldest id at 257 entries', () => {
    const state = fresh();
    for (let i = 0; i < RULES.recentActionIdLimit + 1; i += 1) {
      registerSessionId(state, `s${i}`);
    }
    expect(state.recentActionIds).toHaveLength(RULES.recentActionIdLimit);
    expect(state.recentActionIds[0]).toBe('s1');
    expect(state.recentActionIds.at(-1)).toBe(`s${RULES.recentActionIdLimit}`);
  });

  it('START_GATHERING replayed while running is rejected duplicate_action', () => {
    const started = mustDispatch(
      fresh(),
      { type: 'START_GATHERING', nodeId: 'starter_ore_vein', actionId: 'dup-1' },
      0
    ).nextState;
    const replay = dispatchGameCommand(
      started,
      { type: 'START_GATHERING', nodeId: 'starter_ore_vein', actionId: 'dup-1' },
      10
    );
    expect(replay.ok).toBe(false);
    if (!replay.ok) expect(replay.reason).toMatch(/^duplicate_action:/);
  });

  it('START_GATHERING replayed after completion is rejected duplicate_action', () => {
    let state = mustDispatch(
      fresh(),
      { type: 'START_GATHERING', nodeId: 'starter_ore_vein', actionId: 'dup-2' },
      0
    ).nextState;
    state = mustDispatch(state, { type: 'TICK', deltaMs: 5000 }, 5000).nextState;
    expect(state.activity.status).toBe('idle');
    const replay = dispatchGameCommand(
      state,
      { type: 'START_GATHERING', nodeId: 'starter_ore_vein', actionId: 'dup-2' },
      5001
    );
    expect(replay.ok).toBe(false);
    if (!replay.ok) expect(replay.reason).toMatch(/^duplicate_action:/);
  });

  it('START_ENCOUNTER replayed after victory is rejected duplicate_action', () => {
    let state = mustDispatch(
      fresh(),
      { type: 'START_ENCOUNTER', enemyId: 'green_slime', encounterId: 'enc-dup' },
      0
    ).nextState;
    let now = 0;
    for (let i = 0; i < 5; i += 1) {
      state = mustDispatch(state, { type: 'USE_COMBAT_SKILL', skillId: 'basic_attack' }, now).nextState;
      now += 1500;
      state = mustDispatch(state, { type: 'TICK', deltaMs: 1500 }, now).nextState;
    }
    expect(state.encounter).toBeNull();
    if (state.pendingLoot) state = mustDispatch(state, { type: 'CLAIM_PENDING_LOOT' }, now).nextState;
    const replay = dispatchGameCommand(
      state,
      { type: 'START_ENCOUNTER', enemyId: 'green_slime', encounterId: 'enc-dup' },
      now + 1
    );
    expect(replay.ok).toBe(false);
    if (!replay.ok) expect(replay.reason).toMatch(/^duplicate_action:/);
  });

  it('START_CRAFT replayed after completion is rejected duplicate_action', () => {
    let state = fresh();
    applyItemDelta(state.inventory, [], [{ itemId: 'iron_ore', quantity: 4 }]);
    state = mustDispatch(state, { type: 'START_CRAFT', recipeId: 'smelt_iron_ingot', actionId: 'c-dup' }, 0).nextState;
    state = mustDispatch(state, { type: 'TICK', deltaMs: 3000 }, 3000).nextState;
    const replay = dispatchGameCommand(
      state,
      { type: 'START_CRAFT', recipeId: 'smelt_iron_ingot', actionId: 'c-dup' },
      3001
    );
    expect(replay.ok).toBe(false);
  });

  it('migrated mid-repeat v6 save completes cycle 2 once; a second TICK does not complete it again', () => {
    const parsed = parseSaveEnvelope(structuredClone(v6Fixture))!;
    let state = parsed.envelope.state;
    expect(state.activity.cycleIndex).toBe(2);
    expect(state.activity.elapsedMs).toBe(1000);
    const now = parsed.envelope.savedAtMs;
    if (state.activity.status === 'paused') {
      state = mustDispatch(state, { type: 'RESUME_ACTIVITY' }, now).nextState;
    }
    const first = mustDispatch(state, { type: 'TICK', deltaMs: 3000 }, now + 3000);
    const completions = first.events.filter((e) => e.type === 'ACTIVITY_COMPLETED');
    expect(completions.map((e) => (e as { actionId: string }).actionId)).toEqual(['fx-oak:2']);
    const second = mustDispatch(first.nextState, { type: 'TICK', deltaMs: 0 }, now + 3000);
    expect(second.events.filter((e) => e.type === 'ACTIVITY_COMPLETED')).toHaveLength(0);
    expect(second.nextState.recentActionIds.filter((id) => id.startsWith('fx-oak'))).toEqual(['fx-oak']);
  });

  it('50 repeat cycles keep recentActionIds length 1', () => {
    let state = fresh();
    applyItemDelta(state.inventory, [], [{ itemId: 'iron_ore', quantity: 100 }]);
    state = mustDispatch(
      state,
      { type: 'START_CRAFT', recipeId: 'smelt_iron_ingot', actionId: 'long', repeat: 'repeat_until_stop' },
      0
    ).nextState;
    let now = 0;
    for (let i = 0; i < 50; i += 1) {
      now += 3000;
      state = mustDispatch(state, { type: 'TICK', deltaMs: 3000 }, now).nextState;
    }
    expect(state.recentActionIds).toEqual(['long']);
  });
});
