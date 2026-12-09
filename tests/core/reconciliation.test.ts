import { describe, expect, it } from 'vitest';
import { dispatchGameCommand } from '../../src/core/dispatch';
import { createInitialGameState } from '../../src/core/initial-state';
import { reconcileOffline } from '../../src/core/reconciliation';

describe('P2 Task 5: Cursor & Offline Reconciliation', () => {
  it('Review Focus #2: negative clock gap yields 0 reward, clockAnomaly=true, and never rewinds cursor', () => {
    const state = createInitialGameState({ characterName: 'Aria', saveId: 'off1', nowMs: 10000, rngSeed: 1 });
    state.offlineConsent = true;
    const started = dispatchGameCommand(
      state,
      {
        type: 'START_GATHERING',
        nodeId: 'starter_oak_tree',
        actionId: 'off-oak',
        repeat: 'repeat_until_stop',
      },
      10000
    );
    if (!started.ok) throw new Error(started.reason);

    const res = reconcileOffline(started.nextState, 5000);
    expect(res.summary.clockAnomaly).toBe(true);
    expect(res.summary.eligibleMs).toBe(0);
    expect(res.summary.completedActions).toBe(0);
    expect(res.nextState.simulationCursor.wallMs).toBe(10000);
    expect(res.nextState.inventory.slots[0]).toBeNull();
  });

  it('Review Focus #3: gap larger than 8h cap simulates only cap and advances cursor to wallNow', () => {
    const state = createInitialGameState({ characterName: 'Aria', saveId: 'off2', nowMs: 1000, rngSeed: 1 });
    state.offlineConsent = true;
    const started = dispatchGameCommand(
      state,
      {
        type: 'START_GATHERING',
        nodeId: 'starter_oak_tree',
        actionId: 'off-cap',
        repeat: 'repeat_until_stop',
      },
      1000
    );
    if (!started.ok) throw new Error(started.reason);

    const tenHoursMs = 10 * 60 * 60 * 1000;
    const wallNow = 1000 + tenHoursMs;
    const res = reconcileOffline(started.nextState, wallNow);

    expect(res.summary.clockAnomaly).toBe(false);
    expect(res.summary.eligibleMs).toBe(8 * 60 * 60 * 1000);
    expect(res.summary.excludedMs).toBe(2 * 60 * 60 * 1000);
    expect(res.nextState.simulationCursor.wallMs).toBe(wallNow);
    // Repeat waits through respawns (D6 amended), so the 8h cap now ends on a full bag
    expect(res.summary.stopReason).toBe('inventory_full');
    expect(res.summary.completedActions).toBe(
      res.summary.itemsGained.reduce((sum, item) => sum + item.quantity, 0)
    );
    expect(res.summary.completedActions).toBeGreaterThan(3);

    // Re-running reconciliation at the same wallNow claims zero additional rewards
    const second = reconcileOffline(res.nextState, wallNow);
    expect(second.summary.completedActions).toBe(0);
    expect(second.summary.eligibleMs).toBe(0);
  });

  it('offline repeat gathering continues after the node respawns', () => {
    const state = createInitialGameState({ characterName: 'Aria', saveId: 'off-wait', nowMs: 0, rngSeed: 1 });
    state.offlineConsent = true;
    const started = dispatchGameCommand(
      state,
      { type: 'START_GATHERING', nodeId: 'starter_oak_tree', actionId: 'off-wait', repeat: 'repeat_until_stop' },
      0
    );
    if (!started.ok) throw new Error(started.reason);

    // 3 cycles (12s) + 10s respawn wait + 3 cycles (12s) = 34s; at 40s the tree is depleted again
    const res = reconcileOffline(started.nextState, 40000);
    expect(res.summary.completedActions).toBe(6);
    expect(res.nextState.inventory.slots[0]).toEqual({ kind: 'stack', itemId: 'oak_wood', quantity: 6 });
    expect(res.nextState.activity.status).toBe('running');
    expect(res.summary.stopReason).toBeNull();
  });

  it('combat never progresses offline and freezes as paused', () => {
    const state = createInitialGameState({ characterName: 'Aria', saveId: 'off3', nowMs: 1000, rngSeed: 1 });
    state.offlineConsent = true;
    const started = dispatchGameCommand(
      state,
      { type: 'START_ENCOUNTER', enemyId: 'green_slime', encounterId: 'off-enc' },
      1000
    );
    if (!started.ok) throw new Error(started.reason);

    const res = reconcileOffline(started.nextState, 1000 + 60000);
    expect(res.nextState.encounter?.status).toBe('paused');
    expect(res.nextState.character.currentHp).toBe(50);
    expect(res.summary.completedActions).toBe(0);
  });

  it('Review Focus #4: queue head blocked offline stops with reason and does not skip to next entry', () => {
    const state = createInitialGameState({ characterName: 'Aria', saveId: 'off4', nowMs: 1000, rngSeed: 1 });
    state.offlineConsent = true;
    state.queue = {
      offlineAllowed: true,
      blockedReason: null,
      entries: [
        {
          entryId: 'q-blocked',
          kind: 'craft',
          targetId: 'smelt_iron_ingot',
          repeat: 'once',
          offlineAllowed: true,
        },
        {
          entryId: 'q-ok',
          kind: 'gather',
          targetId: 'starter_oak_tree',
          repeat: 'once',
          offlineAllowed: true,
        },
      ],
    };

    const res = reconcileOffline(state, 1000 + 30000);
    expect(res.nextState.queue.blockedReason).toBe('missing_inputs');
    expect(res.nextState.queue.entries).toHaveLength(2);
    expect(res.nextState.inventory.slots[0]).toBeNull();
  });

  it('Critical #1: multi-boundary offline reconciliation respawns depleted node and chains queued entries identically to online', () => {
    const base = createInitialGameState({ characterName: 'Multi', saveId: 'mb1', nowMs: 1000, rngSeed: 1 });
    base.offlineConsent = true;
    base.queue = {
      offlineAllowed: true,
      blockedReason: null,
      entries: [
        {
          entryId: 'mb-oak',
          kind: 'gather',
          targetId: 'starter_oak_tree',
          repeat: 'once',
          offlineAllowed: true,
        },
        {
          entryId: 'mb-smelt',
          kind: 'craft',
          targetId: 'smelt_iron_ingot',
          repeat: 'once',
          offlineAllowed: true,
        },
      ],
    };
    // Mine the last ore charge once (5,000ms -> depletes -> 10,000ms respawn) + oak (4,000ms) + smelt (3,000ms).
    // (Repeat would now wait on the depleted vein and hold the queue; see the D6 wait test below.)
    base.nodes.starter_ore_vein.charges = 1;
    base.inventory.slots[0] = { kind: 'stack', itemId: 'iron_ore', quantity: 1 }; // + mined ore = 2 for the smelt
    const started = dispatchGameCommand(
      base,
      {
        type: 'START_GATHERING',
        nodeId: 'starter_ore_vein',
        actionId: 'mb-mine',
        repeat: 'once',
      },
      1000
    );
    if (!started.ok) throw new Error(started.reason);

    // Online incremental 1,000ms ticks over 25,000ms
    let onlineState = started.nextState;
    for (let t = 1; t <= 25; t += 1) {
      const r = dispatchGameCommand(onlineState, { type: 'TICK', deltaMs: 1000 }, 1000 + t * 1000);
      if (!r.ok) throw new Error(r.reason);
      onlineState = r.nextState;
    }

    // Single offline reconciliation over 25,000ms
    const offlineRes = reconcileOffline(started.nextState, 1000 + 25000);

    expect(offlineRes.nextState.inventory).toEqual(onlineState.inventory);
    expect(offlineRes.nextState.nodes).toEqual(onlineState.nodes);
    expect(offlineRes.nextState.nodes.starter_ore_vein.charges).toBe(3); // respawned to max!
    expect(offlineRes.nextState.queue.entries).toHaveLength(0); // both queued entries ran!
    expect(offlineRes.nextState.skills).toEqual(onlineState.skills);
  });

  it('D6 wait: repeat gather waiting through a respawn matches online ticks exactly', () => {
    const base = createInitialGameState({ characterName: 'Wait', saveId: 'mb2', nowMs: 1000, rngSeed: 1 });
    base.offlineConsent = true;
    const started = dispatchGameCommand(
      base,
      { type: 'START_GATHERING', nodeId: 'starter_oak_tree', actionId: 'mb-wait', repeat: 'repeat_until_stop' },
      1000
    );
    if (!started.ok) throw new Error(started.reason);

    let onlineState = started.nextState;
    for (let t = 1; t <= 37; t += 1) {
      const r = dispatchGameCommand(onlineState, { type: 'TICK', deltaMs: 1000 }, 1000 + t * 1000);
      if (!r.ok) throw new Error(r.reason);
      onlineState = r.nextState;
    }
    const offlineRes = reconcileOffline(started.nextState, 1000 + 37000);

    expect(offlineRes.nextState.inventory).toEqual(onlineState.inventory);
    expect(offlineRes.nextState.nodes).toEqual(onlineState.nodes);
    expect(offlineRes.nextState.activity).toEqual(onlineState.activity);
    expect(offlineRes.nextState.skills).toEqual(onlineState.skills);
  });

  it('Important #1: negative clock jump still freezes running combat encounter as paused (D10)', () => {
    const base = createInitialGameState({ characterName: 'ClockFight', saveId: 'cf1', nowMs: 10000, rngSeed: 1 });
    base.offlineConsent = true;
    const started = dispatchGameCommand(
      base,
      { type: 'START_ENCOUNTER', enemyId: 'green_slime', encounterId: 'cf-enc' },
      10000
    );
    if (!started.ok) throw new Error(started.reason);

    const res = reconcileOffline(started.nextState, 5000);
    expect(res.summary.clockAnomaly).toBe(true);
    expect(res.nextState.encounter?.status).toBe('paused');
    expect(res.nextState.simulationCursor.wallMs).toBe(10000);
  });
});
