import { describe, expect, it } from 'vitest';
import { dispatchGameCommand } from '../../src/core/dispatch';
import { createInitialGameState } from '../../src/core/initial-state';
import { applyItemDelta } from '../../src/core/inventory';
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

describe('P2 Task 2: Repeat (AFK) for Gathering & Production', () => {
  it('repeat woodcutting 3 cycles in one 12,000 ms tick yields 3 oak_wood then waits on the depleted node instead of stopping', () => {
    let state = createInitialGameState({ characterName: 'Aria', saveId: 'r1', nowMs: 0, rngSeed: 1 });
    state = mustDispatch(
      state,
      {
        type: 'START_GATHERING',
        nodeId: 'starter_oak_tree',
        actionId: 'sess-oak',
        repeat: 'repeat_until_stop',
      },
      0
    ).nextState;

    const res = mustDispatch(state, { type: 'TICK', deltaMs: 12000 }, 12000);
    state = res.nextState;
    expect(state.inventory.slots[0]).toEqual({ kind: 'stack', itemId: 'oak_wood', quantity: 3 });
    expect(state.nodes.starter_oak_tree.charges).toBe(0);
    // D6 (amended 2026-12-09): repeat gathering waits for the respawn instead of stopping
    expect(state.activity.status).toBe('running');
    expect(state.activity.lastStopReason).toBeNull();
    expect(state.activity.elapsedMs).toBe(0);
    expect(res.events.some((e) => e.type === 'ACTIVITY_STOPPED')).toBe(false);
    expect(state.recentActionIds).toEqual(['sess-oak']);
    const completedIds = res.events
      .filter((e) => e.type === 'ACTIVITY_COMPLETED')
      .map((e) => (e as { actionId: string }).actionId);
    expect(completedIds).toEqual(['sess-oak:0', 'sess-oak:1', 'sess-oak:2']);
  });

  it('carries leftover elapsed time into the next repeat cycle accurately', () => {
    let state = createInitialGameState({ characterName: 'Aria', saveId: 'r2', nowMs: 0, rngSeed: 1 });
    state = mustDispatch(
      state,
      {
        type: 'START_GATHERING',
        nodeId: 'starter_oak_tree',
        actionId: 'sess-carry',
        repeat: 'repeat_until_stop',
      },
      0
    ).nextState;

    state = mustDispatch(state, { type: 'TICK', deltaMs: 6500 }, 6500).nextState;
    expect(state.inventory.slots[0]).toEqual({ kind: 'stack', itemId: 'oak_wood', quantity: 1 });
    expect(state.activity.status).toBe('running');
    expect(state.activity.cycleIndex).toBe(1);
    expect(state.activity.elapsedMs).toBe(2500);
  });

  it('production repeat smelts until inputs run out then stops with missing_inputs', () => {
    let state = createInitialGameState({ characterName: 'Aria', saveId: 'r3', nowMs: 0, rngSeed: 1 });
    applyItemDelta(state.inventory, [], [{ itemId: 'iron_ore', quantity: 5 }]);

    state = mustDispatch(
      state,
      {
        type: 'START_CRAFT',
        recipeId: 'smelt_iron_ingot',
        actionId: 'sess-smelt',
        repeat: 'repeat_until_stop',
      },
      0
    ).nextState;

    const smeltRes = mustDispatch(state, { type: 'TICK', deltaMs: 10000 }, 10000);
    state = smeltRes.nextState;
    expect(state.inventory.slots[0]).toEqual({ kind: 'stack', itemId: 'iron_ore', quantity: 1 });
    expect(state.inventory.slots[1]).toEqual({ kind: 'stack', itemId: 'iron_ingot', quantity: 2 });
    expect(state.activity.status).toBe('idle');
    expect(state.activity.lastStopReason).toBe('missing_inputs');
    expect(state.recentActionIds).toEqual(['sess-smelt']);
    expect(
      smeltRes.events
        .filter((e) => e.type === 'ACTIVITY_COMPLETED')
        .map((e) => (e as { actionId: string }).actionId)
    ).toEqual(['sess-smelt:0', 'sess-smelt:1']);
  });

  it('switches Manual (once) -> Auto (repeat_until_stop) safely mid-session without overlapping actions', () => {
    let state = createInitialGameState({ characterName: 'Aria', saveId: 'r4', nowMs: 0, rngSeed: 1 });
    state = mustDispatch(
      state,
      { type: 'START_GATHERING', nodeId: 'starter_oak_tree', actionId: 'sess-tog' },
      0
    ).nextState;
    expect(state.activity.repeat).toBe('once');

    state = mustDispatch(state, { type: 'TICK', deltaMs: 2000 }, 2000).nextState;
    state = mustDispatch(
      state,
      { type: 'SET_ACTIVITY_REPEAT', repeat: 'repeat_until_stop' },
      2000
    ).nextState;
    expect(state.activity.repeat).toBe('repeat_until_stop');

    state = mustDispatch(state, { type: 'TICK', deltaMs: 6000 }, 8000).nextState;
    expect(state.inventory.slots[0]).toEqual({ kind: 'stack', itemId: 'oak_wood', quantity: 2 });
    expect(state.activity.status).toBe('running');
  });

  it('repeat gathering resumes after the node respawns and earns no progress while waiting', () => {
    let state = createInitialGameState({ characterName: 'Aria', saveId: 'r5', nowMs: 0, rngSeed: 1 });
    state = mustDispatch(
      state,
      { type: 'START_GATHERING', nodeId: 'starter_oak_tree', actionId: 'sess-wait', repeat: 'repeat_until_stop' },
      0
    ).nextState;

    // 3 cycles end at 12,000 ms; the oak tree respawns 10,000 ms later (22,000 ms)
    state = mustDispatch(state, { type: 'TICK', deltaMs: 12000 }, 12000).nextState;
    state = mustDispatch(state, { type: 'TICK', deltaMs: 9999 }, 21999).nextState;
    expect(state.activity.elapsedMs).toBe(0);
    expect(state.inventory.slots[0]).toEqual({ kind: 'stack', itemId: 'oak_wood', quantity: 3 });

    // Next cycle runs only from the respawn: 22,000 + 4,000 = 26,000 ms
    let res = mustDispatch(state, { type: 'TICK', deltaMs: 4000 }, 25999);
    expect(res.events.some((e) => e.type === 'ACTIVITY_COMPLETED')).toBe(false);
    res = mustDispatch(res.nextState, { type: 'TICK', deltaMs: 1 }, 26000);
    state = res.nextState;
    expect(state.inventory.slots[0]).toEqual({ kind: 'stack', itemId: 'oak_wood', quantity: 4 });
    expect(
      res.events
        .filter((e) => e.type === 'ACTIVITY_COMPLETED')
        .map((e) => (e as { actionId: string }).actionId)
    ).toEqual(['sess-wait:3']);
    expect(state.activity.status).toBe('running');
  });

  it('a repeat gather paused while waiting for a respawn can be resumed', () => {
    let state = createInitialGameState({ characterName: 'Aria', saveId: 'r6', nowMs: 0, rngSeed: 1 });
    state = mustDispatch(
      state,
      { type: 'START_GATHERING', nodeId: 'starter_oak_tree', actionId: 'sess-pw', repeat: 'repeat_until_stop' },
      0
    ).nextState;
    state = mustDispatch(state, { type: 'TICK', deltaMs: 12000 }, 12000).nextState;
    state = mustDispatch(state, { type: 'PAUSE_ACTIVITY', reason: 'user' }, 12000).nextState;
    state = mustDispatch(state, { type: 'RESUME_ACTIVITY' }, 12000).nextState;
    expect(state.activity.status).toBe('running');
    expect(state.nodes.starter_oak_tree.charges).toBe(0);
  });
});
