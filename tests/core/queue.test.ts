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

describe('P2 Task 4: Bounded FIFO Activity Queue', () => {
  it('enforces max 5 entries bound and starts head only after current activity completes', () => {
    let state = createInitialGameState({ characterName: 'Aria', saveId: 'q1', nowMs: 0, rngSeed: 1 });
    state = mustDispatch(
      state,
      { type: 'START_GATHERING', nodeId: 'starter_ore_vein', actionId: 'q-act-0' },
      0
    ).nextState;

    for (let i = 1; i <= 5; i += 1) {
      state = mustDispatch(
        state,
        {
          type: 'ENQUEUE_ACTIVITY',
          entryId: `qe-${i}`,
          kind: 'gather',
          targetId: 'starter_oak_tree',
          repeat: 'once',
        },
        0
      ).nextState;
    }
    expect(state.queue.entries).toHaveLength(5);

    // 6th entry rejected
    const overflow = dispatchGameCommand(
      state,
      {
        type: 'ENQUEUE_ACTIVITY',
        entryId: 'qe-6',
        kind: 'gather',
        targetId: 'starter_oak_tree',
      },
      0
    );
    expect(overflow.ok).toBe(false);

    // Complete current mining (5000ms) -> head qe-1 starts automatically at safe boundary
    state = mustDispatch(state, { type: 'TICK', deltaMs: 5000 }, 5000).nextState;
    expect(state.inventory.slots[0]).toEqual({ kind: 'stack', itemId: 'iron_ore', quantity: 1 });
    expect(state.activity.status).toBe('running');
    expect(state.activity.targetId).toBe('starter_oak_tree');
    expect(state.queue.entries).toHaveLength(4);
  });

  it('blocked head records blockedReason and does NOT auto-skip; supports SKIP_QUEUE_HEAD and RESUME_QUEUE', () => {
    let state = createInitialGameState({ characterName: 'Aria', saveId: 'q2', nowMs: 0, rngSeed: 1 });
    // Queue smelt_iron_ingot (blocked: missing_inputs) followed by woodcutting (eligible)
    state = mustDispatch(
      state,
      {
        type: 'ENQUEUE_ACTIVITY',
        entryId: 'qe-blocked',
        kind: 'craft',
        targetId: 'smelt_iron_ingot',
      },
      0
    ).nextState;
    state = mustDispatch(
      state,
      {
        type: 'ENQUEUE_ACTIVITY',
        entryId: 'qe-next',
        kind: 'gather',
        targetId: 'starter_oak_tree',
      },
      0
    ).nextState;

    // Tick while idle tries head -> blocked with missing_inputs, does NOT skip to qe-next!
    state = mustDispatch(state, { type: 'TICK', deltaMs: 100 }, 100).nextState;
    expect(state.activity.status).toBe('idle');
    expect(state.queue.blockedReason).toBe('missing_inputs');
    expect(state.queue.entries).toHaveLength(2);

    // Explicit SKIP_QUEUE_HEAD removes blocked head and starts qe-next
    state = mustDispatch(state, { type: 'SKIP_QUEUE_HEAD' }, 200).nextState;
    expect(state.queue.blockedReason).toBeNull();
    expect(state.activity.status).toBe('running');
    expect(state.activity.targetId).toBe('starter_oak_tree');
    expect(state.queue.entries).toHaveLength(0);
  });

  it('Important #4: rejects non-gather/craft queue kinds (e.g. combat) per D7', () => {
    const state = createInitialGameState({ characterName: 'Aria', saveId: 'q3', nowMs: 0, rngSeed: 1 });
    const bad = dispatchGameCommand(
      state,
      {
        type: 'ENQUEUE_ACTIVITY',
        entryId: 'qe-bad',
        kind: 'combat' as unknown as 'gather',
        targetId: 'starter_oak_tree',
      },
      0
    );
    expect(bad.ok).toBe(false);
  });

  it('auto-resumes a queue head blocked on node_depleted as soon as the node respawns', () => {
    let state = createInitialGameState({ characterName: 'Aria', saveId: 'q4', nowMs: 0, rngSeed: 1 });
    // Deplete starter_ore_vein (2 charges, 10000ms respawn)
    state.nodes.starter_ore_vein = { charges: 0, respawnRemainingMs: 10000 };

    state = mustDispatch(
      state,
      {
        type: 'ENQUEUE_ACTIVITY',
        entryId: 'qe-ore',
        kind: 'gather',
        targetId: 'starter_ore_vein',
        repeat: 'once',
      },
      0
    ).nextState;

    // First tick while depleted -> blocked with node_depleted ("Waiting for respawn")
    state = mustDispatch(state, { type: 'TICK', deltaMs: 1000 }, 1000).nextState;
    expect(state.activity.status).toBe('idle');
    expect(state.queue.blockedReason).toBe('node_depleted');
    expect(state.nodes.starter_ore_vein.respawnRemainingMs).toBe(9000);

    // Advance remaining 9000ms -> node respawns and queue head starts automatically!
    state = mustDispatch(state, { type: 'TICK', deltaMs: 9000 }, 10000).nextState;
    expect(state.queue.blockedReason).toBeNull();
    expect(state.queue.entries).toHaveLength(0);
    expect(state.activity.status).toBe('running');
    expect(state.activity.targetId).toBe('starter_ore_vein');
  });
});
