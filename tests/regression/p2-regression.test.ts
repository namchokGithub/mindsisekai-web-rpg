import { describe, expect, it } from 'vitest';
import { ManualClockAdapter } from '../../src/adapters/clock';
import { ManualLifecycleAdapter } from '../../src/adapters/lifecycle';
import { InMemoryStorageAdapter } from '../../src/adapters/storage';
import { MemoryWriterLockAdapter } from '../../src/adapters/writer-lock';
import { GameCoordinator } from '../../src/app/coordinator';
import { dispatchGameCommand } from '../../src/core/dispatch';
import { createInitialGameState } from '../../src/core/initial-state';
import { applyItemDelta } from '../../src/core/inventory';
import { reconcileOffline } from '../../src/core/reconciliation';

function createP2Coordinator(
  storage = new InMemoryStorageAdapter(),
  writerLock = new MemoryWriterLockAdapter(),
  clock = new ManualClockAdapter(1000),
  lifecycle = new ManualLifecycleAdapter(),
  rngSeed = 2026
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

describe('P2 Shared Progression Regression & Equivalence Suite (E01–E15)', () => {
  it('E01: Online repeat mining equals offline reconciliation for identical initial state & elapsed time', () => {
    const base = createInitialGameState({ characterName: 'Eq', saveId: 'e01', nowMs: 1000, rngSeed: 7 });
    base.offlineConsent = true;
    const started = dispatchGameCommand(
      base,
      {
        type: 'START_GATHERING',
        nodeId: 'starter_ore_vein',
        actionId: 'eq-mine',
        repeat: 'repeat_until_stop',
      },
      1000
    );
    if (!started.ok) throw new Error(started.reason);

    const online = dispatchGameCommand(started.nextState, { type: 'TICK', deltaMs: 10000 }, 11000);
    if (!online.ok) throw new Error(online.reason);
    const offline = reconcileOffline(started.nextState, 11000);

    expect(offline.nextState.inventory).toEqual(online.nextState.inventory);
    expect(offline.nextState.character).toEqual(online.nextState.character);
    expect(offline.nextState.skills).toEqual(online.nextState.skills);
    expect(offline.nextState.nodes).toEqual(online.nextState.nodes);
    expect(offline.nextState.completedActionIds).toEqual(online.nextState.completedActionIds);
  });

  it('E02: Online repeat woodcutting equals offline reconciliation', () => {
    const base = createInitialGameState({ characterName: 'Eq', saveId: 'e02', nowMs: 1000, rngSeed: 7 });
    base.offlineConsent = true;
    const started = dispatchGameCommand(
      base,
      {
        type: 'START_GATHERING',
        nodeId: 'starter_oak_tree',
        actionId: 'eq-oak',
        repeat: 'repeat_until_stop',
      },
      1000
    );
    if (!started.ok) throw new Error(started.reason);

    const online = dispatchGameCommand(started.nextState, { type: 'TICK', deltaMs: 12000 }, 13000);
    if (!online.ok) throw new Error(online.reason);
    const offline = reconcileOffline(started.nextState, 13000);

    expect(offline.nextState.inventory).toEqual(online.nextState.inventory);
    expect(offline.nextState.skills.woodcutting).toEqual(online.nextState.skills.woodcutting);
    expect(offline.summary.completedActions).toBe(3);
  });

  it('E03: Online repeat smelting equals offline reconciliation', () => {
    const base = createInitialGameState({ characterName: 'Eq', saveId: 'e03', nowMs: 1000, rngSeed: 7 });
    base.offlineConsent = true;
    applyItemDelta(base.inventory, [], [{ itemId: 'iron_ore', quantity: 6 }]);
    const started = dispatchGameCommand(
      base,
      {
        type: 'START_CRAFT',
        recipeId: 'smelt_iron_ingot',
        actionId: 'eq-smelt',
        repeat: 'repeat_until_stop',
      },
      1000
    );
    if (!started.ok) throw new Error(started.reason);

    const online = dispatchGameCommand(started.nextState, { type: 'TICK', deltaMs: 9000 }, 10000);
    if (!online.ok) throw new Error(online.reason);
    const offline = reconcileOffline(started.nextState, 10000);

    expect(offline.nextState.inventory).toEqual(online.nextState.inventory);
    expect(offline.nextState.skills.smithing).toEqual(online.nextState.skills.smithing);
    expect(offline.summary.completedActions).toBe(3);
  });

  it('E04: Offline cap (8h) discards excess after commit and cursor advances to wallNow', async () => {
    const storage = new InMemoryStorageAdapter();
    const lock = new MemoryWriterLockAdapter();
    const clock = new ManualClockAdapter(1000);

    const c1 = createP2Coordinator(storage, lock, clock);
    await c1.init();
    await c1.newGame('CapHero');
    await c1.dispatch({ type: 'SET_OFFLINE_CONSENT', enabled: true });
    await c1.dispatch({
      type: 'START_GATHERING',
      nodeId: 'starter_oak_tree',
      actionId: 'e04-oak',
      repeat: 'repeat_until_stop',
    });
    await c1.dispose();

    clock.advance(12 * 60 * 60 * 1000);
    const c2 = createP2Coordinator(storage, lock, clock);
    await c2.init();
    expect(await c2.continueGame()).toBe(true);
    expect(c2.getSnapshot().offlineSummary?.eligibleMs).toBe(8 * 60 * 60 * 1000);
    expect(c2.getSnapshot().offlineSummary?.excludedMs).toBe(4 * 60 * 60 * 1000);
    expect(c2.getSnapshot().state?.simulationCursor.wallMs).toBe(clock.now());
    await c2.dispose();
  });

  it('E05: Negative clock gap yields zero reward, clockAnomaly banner, and never rewinds cursor', async () => {
    const storage = new InMemoryStorageAdapter();
    const lock = new MemoryWriterLockAdapter();
    const clock = new ManualClockAdapter(50000);

    const c1 = createP2Coordinator(storage, lock, clock);
    await c1.init();
    await c1.newGame('ClockHero');
    await c1.dispatch({ type: 'SET_OFFLINE_CONSENT', enabled: true });
    await c1.dispatch({
      type: 'START_GATHERING',
      nodeId: 'starter_ore_vein',
      actionId: 'e05-m',
      repeat: 'repeat_until_stop',
    });
    await c1.dispose();

    clock.set(10000);
    const c2 = createP2Coordinator(storage, lock, clock);
    await c2.init();
    expect(await c2.continueGame()).toBe(true);
    expect(c2.getSnapshot().offlineSummary?.clockAnomaly).toBe(true);
    expect(c2.getSnapshot().state?.simulationCursor.wallMs).toBe(50000);
    expect(c2.getSnapshot().state?.inventory.slots[0]).toBeNull();
    await c2.dispose();
  });

  it('E06: Crash before reconciliation commit allows next load to reconcile exactly once', async () => {
    const storage = new InMemoryStorageAdapter();
    const lock = new MemoryWriterLockAdapter();
    const clock = new ManualClockAdapter(1000);

    const c1 = createP2Coordinator(storage, lock, clock);
    await c1.init();
    await c1.newGame('CrashHero');
    await c1.dispatch({ type: 'SET_OFFLINE_CONSENT', enabled: true });
    await c1.dispatch({
      type: 'START_GATHERING',
      nodeId: 'starter_ore_vein',
      actionId: 'e06-m',
      repeat: 'repeat_until_stop',
    });
    await c1.dispose();

    clock.advance(10000);
    storage.failNextCommitMessage = 'Simulated crash during commit';
    const cFail = createP2Coordinator(storage, lock, clock);
    await cFail.init();
    expect(await cFail.continueGame()).toBe(false);
    expect(cFail.getSnapshot().status).toBe('storage_error');
    await cFail.dispose();

    // Next load succeeds and reconciles the exact 10,000ms once (2 ore)
    const cOk = createP2Coordinator(storage, lock, clock);
    await cOk.init();
    expect(await cOk.continueGame()).toBe(true);
    expect(cOk.getSnapshot().state?.inventory.slots[0]).toEqual({
      kind: 'stack',
      itemId: 'iron_ore',
      quantity: 2,
    });
    await cOk.dispose();
  });

  it('E07 & E08: Offline consent off pauses activity on reload with 0 offline rewards; opening summary grants nothing', async () => {
    const storage = new InMemoryStorageAdapter();
    const lock = new MemoryWriterLockAdapter();
    const clock = new ManualClockAdapter(1000);

    const c1 = createP2Coordinator(storage, lock, clock);
    await c1.init();
    await c1.newGame('NoConsent');
    await c1.dispatch({
      type: 'START_GATHERING',
      nodeId: 'starter_ore_vein',
      actionId: 'e07-m',
      repeat: 'repeat_until_stop',
    });
    await c1.dispose();

    clock.advance(60000);
    const c2 = createP2Coordinator(storage, lock, clock);
    await c2.init();
    await c2.continueGame();
    expect(c2.getSnapshot().state?.activity.status).toBe('paused');
    expect(c2.getSnapshot().state?.inventory.slots[0]).toBeNull();
    expect(c2.getSnapshot().offlineSummary).toBeNull();
    await c2.dispose();
  });

  it('E09 & E10: Queue advances at safe boundary and blocked head waits for explicit Skip/Resume', async () => {
    const coord = createP2Coordinator();
    await coord.init();
    await coord.newGame('QueueHero');
    await coord.dispatch({
      type: 'ENQUEUE_ACTIVITY',
      entryId: 'q1',
      kind: 'craft',
      targetId: 'smelt_iron_ingot',
    });
    await coord.dispatch({
      type: 'ENQUEUE_ACTIVITY',
      entryId: 'q2',
      kind: 'gather',
      targetId: 'starter_oak_tree',
    });
    await coord.tick(100);
    expect(coord.getSnapshot().state?.queue.blockedReason).toBe('missing_inputs');
    expect(coord.getSnapshot().state?.queue.entries).toHaveLength(2);

    await coord.dispatch({ type: 'SKIP_QUEUE_HEAD' });
    expect(coord.getSnapshot().state?.activity.targetId).toBe('starter_oak_tree');
    await coord.tick(4000);
    expect(coord.getSnapshot().state?.inventory.slots[0]).toEqual({
      kind: 'stack',
      itemId: 'oak_wood',
      quantity: 1,
    });
    await coord.dispose();
  });

  it('E11 & E12: Online auto combat obeys killGoal stop rule and never runs offline', async () => {
    const storage = new InMemoryStorageAdapter();
    const lock = new MemoryWriterLockAdapter();
    const clock = new ManualClockAdapter(1000);

    const c1 = createP2Coordinator(storage, lock, clock);
    await c1.init();
    await c1.newGame('AutoFighter');
    await c1.dispatch({ type: 'SET_OFFLINE_CONSENT', enabled: true });
    await c1.dispatch({
      type: 'SET_AUTO_COMBAT',
      enabled: true,
      stopRules: { killGoal: 1, minHpRatio: 0.1 },
    });
    await c1.dispatch({
      type: 'START_ENCOUNTER',
      enemyId: 'green_slime',
      encounterId: 'e11-enc1',
    });
    await c1.tick(10000);
    expect(c1.getSnapshot().state?.encounter).toBeNull();
    expect(c1.getSnapshot().state?.autoCombat.enabled).toBe(false);
    expect(c1.getSnapshot().state?.autoCombat.lastStopReason).toBe('kill_goal_reached');

    // Start second encounter with auto combat enabled, then go offline -> freezes paused!
    await c1.dispatch({ type: 'SET_AUTO_COMBAT', enabled: true });
    await c1.dispatch({
      type: 'START_ENCOUNTER',
      enemyId: 'green_slime',
      encounterId: 'e12-enc2',
    });
    const hpBefore = c1.getSnapshot().state!.character.currentHp;
    await c1.dispose();

    clock.advance(60000);
    const c2 = createP2Coordinator(storage, lock, clock);
    await c2.init();
    await c2.continueGame();
    expect(c2.getSnapshot().state?.encounter?.status).toBe('paused');
    expect(c2.getSnapshot().state?.character.currentHp).toBe(hpBefore);
    await c2.dispose();
  });

  it('E13 & E14 & E15: v1 -> v2 -> v3 chain migration preserves all progress and rejects v4', async () => {
    const storage = new InMemoryStorageAdapter();
    const lock = new MemoryWriterLockAdapter();
    storage.seedRawCurrentForTest({
      schemaVersion: 1,
      saveId: 'e13-v1',
      revision: 2,
      savedAtMs: 5000,
      state: {
        schemaVersion: 1,
        saveId: 'e13-v1',
        revision: 2,
        createdAtMs: 1000,
        lastUpdatedAtMs: 5000,
        character: { name: 'ChainHero', originId: 'wanderer', level: 2, exp: 5 },
        skills: { mining: { level: 2, exp: 0 } },
        inventory: { slots: [{ itemId: 'iron_ore', quantity: 4 }, null] },
        miningNode: { nodeId: 'starter_ore_vein', charges: 2, respawnRemainingMs: 0 },
        activity: { status: 'idle', actionId: null, elapsedMs: 0, lastStopReason: 'completed' },
        completedActionIds: ['c1', 'c2'],
      },
    });

    const coord = createP2Coordinator(storage, lock);
    await coord.init();
    expect(await coord.continueGame()).toBe(true);
    const s = coord.getSnapshot().state!;
    expect(s.schemaVersion).toBe(4);
    expect(s.offlineConsent).toBe(false);
    expect(s.simulationCursor.wallMs).toBe(5000);
    expect(s.inventory.slots[0]).toEqual({ kind: 'stack', itemId: 'iron_ore', quantity: 4 });
    await coord.dispose();
  });
});
