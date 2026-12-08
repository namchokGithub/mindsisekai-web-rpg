import { describe, expect, it } from 'vitest';
import { ManualClockAdapter } from '../../src/adapters/clock';
import { ManualLifecycleAdapter } from '../../src/adapters/lifecycle';
import { InMemoryStorageAdapter } from '../../src/adapters/storage';
import { MemoryWriterLockAdapter } from '../../src/adapters/writer-lock';
import { GameCoordinator } from '../../src/app/coordinator';

function createHarness(
  storage = new InMemoryStorageAdapter(),
  writerLock = new MemoryWriterLockAdapter(),
  clock = new ManualClockAdapter(1000),
  lifecycle = new ManualLifecycleAdapter()
) {
  const coordinator = new GameCoordinator({
    clock,
    storage,
    writerLock,
    lifecycle,
    autoTickIntervalMs: 0,
  });
  return { coordinator, storage, writerLock, clock, lifecycle };
}

describe('P0-05 GameCoordinator', () => {
  it('serializes concurrent dispatches without race conditions', async () => {
    const { coordinator } = createHarness();
    await coordinator.init();
    await coordinator.newGame('Aria');

    const [r1, r2, r3] = await Promise.all([
      coordinator.dispatch({ type: 'START_MINING', actionId: 'a1' }),
      coordinator.dispatch({ type: 'TICK', deltaMs: 2500 }),
      coordinator.dispatch({ type: 'TICK', deltaMs: 2500 }),
    ]);

    expect([r1, r2, r3]).toEqual([true, true, true]);
    const state = coordinator.getSnapshot().state;
    expect(state?.inventory.slots[0]).toEqual({ kind: 'stack', itemId: 'iron_ore', quantity: 1 });
    expect(state?.character.exp).toBe(10);
    expect(state?.skills.mining.exp).toBe(5);
    await coordinator.dispose();
  });

  it('Review Focus #4: halts mutations and preserves last committed state on storage write failure', async () => {
    const storage = new InMemoryStorageAdapter();
    const { coordinator } = createHarness(storage);
    await coordinator.init();
    await coordinator.newGame('Aria');
    await coordinator.dispatch({ type: 'START_MINING', actionId: 'a1' });

    storage.failNextCommitMessage = 'QuotaExceededError';
    const ok = await coordinator.dispatch({ type: 'TICK', deltaMs: 5000 });
    expect(ok).toBe(false);

    const snap = coordinator.getSnapshot();
    expect(snap.status).toBe('storage_error');
    expect(snap.errorMessage).toContain('QuotaExceededError');
    // Last committed state is preserved (still running at 0ms, no phantom Ore/EXP)
    expect(snap.state?.activity.status).toBe('running');
    expect(snap.state?.inventory.slots[0]).toBeNull();
    expect(snap.state?.character.exp).toBe(0);

    // Further mutations are halted
    const afterHalt = await coordinator.dispatch({ type: 'STOP_MINING' });
    expect(afterHalt).toBe(false);
    await coordinator.dispose();
  });

  it('Review Focus #3: reload mid-progress restores exact progress as paused with zero offline rewards', async () => {
    const storage = new InMemoryStorageAdapter();
    const lock = new MemoryWriterLockAdapter();
    const clock = new ManualClockAdapter(1000);
    const h1 = createHarness(storage, lock, clock);
    await h1.coordinator.init();
    await h1.coordinator.newGame('Aria');
    await h1.coordinator.dispatch({ type: 'START_MINING', actionId: 'a-mid' });
    await h1.coordinator.dispatch({ type: 'TICK', deltaMs: 2500 });
    await h1.coordinator.dispose();

    // Advance wall clock by 60 seconds while "offline"
    clock.advance(60000);

    const h2 = createHarness(storage, lock, clock);
    await h2.coordinator.init();
    expect(h2.coordinator.getSnapshot().hasSavedGame).toBe(true);
    await h2.coordinator.continueGame();

    const state = h2.coordinator.getSnapshot().state;
    expect(state?.activity.status).toBe('paused');
    expect(state?.activity.elapsedMs).toBe(2500);
    expect(state?.inventory.slots[0]).toBeNull();
    expect(state?.character.exp).toBe(0);
    await h2.coordinator.dispose();
  });

  it('Review Focus #3: reload after completion never awards duplicate rewards', async () => {
    const storage = new InMemoryStorageAdapter();
    const lock = new MemoryWriterLockAdapter();
    const h1 = createHarness(storage, lock);
    await h1.coordinator.init();
    await h1.coordinator.newGame('Aria');
    await h1.coordinator.dispatch({ type: 'START_MINING', actionId: 'a-done' });
    await h1.coordinator.dispatch({ type: 'TICK', deltaMs: 5000 });
    await h1.coordinator.dispose();

    const h2 = createHarness(storage, lock);
    await h2.coordinator.init();
    await h2.coordinator.continueGame();

    const state = h2.coordinator.getSnapshot().state;
    expect(state?.inventory.slots[0]).toEqual({ kind: 'stack', itemId: 'iron_ore', quantity: 1 });
    expect(state?.character.exp).toBe(10);
    expect(state?.skills.mining.exp).toBe(5);
    expect(state?.nodes.starter_ore_vein.charges).toBe(1);

    // Replaying same actionId is rejected
    const replayOk = await h2.coordinator.dispatch({ type: 'START_MINING', actionId: 'a-done' });
    expect(replayOk).toBe(false);
    const slot0 = h2.coordinator.getSnapshot().state?.inventory.slots[0];
    expect(slot0?.kind === 'stack' ? slot0.quantity : 0).toBe(1);
    await h2.coordinator.dispose();
  });

  it('pauses active mining and persists checkpoint when lifecycle hidden fires', async () => {
    const lifecycle = new ManualLifecycleAdapter();
    const { coordinator } = createHarness(
      new InMemoryStorageAdapter(),
      new MemoryWriterLockAdapter(),
      new ManualClockAdapter(1000),
      lifecycle
    );
    await coordinator.init();
    await coordinator.newGame('Aria');
    await coordinator.dispatch({ type: 'START_MINING', actionId: 'a-hide' });
    await coordinator.dispatch({ type: 'TICK', deltaMs: 1200 });

    lifecycle.triggerHidden();
    // Wait for queued pause command to settle
    await coordinator.flush();

    expect(coordinator.getSnapshot().state?.activity.status).toBe('paused');
    expect(coordinator.getSnapshot().state?.activity.elapsedMs).toBe(1200);
    await coordinator.dispose();
  });

  it('Review Focus #5: blocks mutations when exclusive writer lock is denied', async () => {
    const storage = new InMemoryStorageAdapter();
    const lock = new MemoryWriterLockAdapter();
    const h1 = createHarness(storage, lock);
    await h1.coordinator.init();

    const h2 = createHarness(storage, lock);
    await h2.coordinator.init();
    expect(h2.coordinator.getSnapshot().status).toBe('lock_denied');

    const ok = await h2.coordinator.dispatch({ type: 'START_MINING', actionId: 'a1' });
    expect(ok).toBe(false);

    await h2.coordinator.dispose();
    await h1.coordinator.dispose();
  });

  it('guards lifecycle state: init() is idempotent and newGame() fails before init()', async () => {
    const { coordinator } = createHarness();
    expect(await coordinator.newGame('Early')).toBe(false);
    await coordinator.init();
    await coordinator.init();
    expect(coordinator.getSnapshot().status).toBe('menu');
    await coordinator.dispose();
  });

  it('does not surface an error when lifecycle pause races with an already-completed mining cycle', async () => {
    const lifecycle = new ManualLifecycleAdapter();
    const { coordinator } = createHarness(
      new InMemoryStorageAdapter(),
      new MemoryWriterLockAdapter(),
      new ManualClockAdapter(1000),
      lifecycle
    );
    await coordinator.init();
    await coordinator.newGame('Aria');
    await coordinator.dispatch({ type: 'START_MINING', actionId: 'a-race' });

    // Queue completion TICK, then trigger lifecycle hidden while committedState is still 'running'
    const tickPromise = coordinator.dispatch({ type: 'TICK', deltaMs: 5000 });
    lifecycle.triggerHidden();
    await tickPromise;
    await coordinator.flush();

    expect(coordinator.getSnapshot().state?.activity.status).toBe('idle');
    expect(coordinator.getSnapshot().errorMessage).toBeNull();
    await coordinator.dispose();
  });

  it('resets autoTick baseline on START_MINING and clamps oversized frozen-tab interval jumps', async () => {
    const clock = new ManualClockAdapter(1000);
    const coordinator = new GameCoordinator({
      clock,
      storage: new InMemoryStorageAdapter(),
      writerLock: new MemoryWriterLockAdapter(),
      lifecycle: new ManualLifecycleAdapter(),
      autoTickIntervalMs: 50,
    });
    await coordinator.init();
    await coordinator.newGame('Aria');

    // Simulate 10s passing while idle before user clicks Start Mining
    clock.advance(10000);
    await coordinator.dispatch({ type: 'START_MINING', actionId: 'a-fresh' });

    // Advance only 100ms after start and wait for an interval tick
    clock.advance(100);
    await new Promise((resolve) => setTimeout(resolve, 120));
    await coordinator.flush();

    // Must not bleed the 10,000ms idle gap into the mining cycle
    expect(coordinator.getSnapshot().state?.activity.status).toBe('running');
    expect(coordinator.getSnapshot().state?.activity.elapsedMs).toBeLessThan(1000);
    await coordinator.dispose();
  });

  it('commits migrated v1 -> v2 save durably before publishing, and halts on migration commit failure', async () => {
    const storage = new InMemoryStorageAdapter();
    const lock = new MemoryWriterLockAdapter();
    // Seed raw v1 envelope in storage
    storage.seedRawCurrentForTest({
      schemaVersion: 1,
      saveId: 'v1-coord',
      revision: 2,
      savedAtMs: 5000,
      state: {
        schemaVersion: 1,
        saveId: 'v1-coord',
        revision: 2,
        createdAtMs: 1000,
        lastUpdatedAtMs: 5000,
        character: { name: 'MigratedHero', originId: 'wanderer', level: 1, exp: 10 },
        skills: { mining: { level: 1, exp: 5 } },
        inventory: { slots: [{ itemId: 'iron_ore', quantity: 1 }, null] },
        miningNode: { nodeId: 'starter_ore_vein', charges: 1, respawnRemainingMs: 0 },
        activity: { status: 'idle', actionId: null, elapsedMs: 0, lastStopReason: 'completed' },
        completedActionIds: ['m1'],
      },
    });

    const h1 = createHarness(storage, lock);
    await h1.coordinator.init();
    expect(await h1.coordinator.continueGame()).toBe(true);
    expect(h1.coordinator.getSnapshot().state?.schemaVersion).toBe(6);
    expect(h1.coordinator.getSnapshot().state?.revision).toBe(3);
    await h1.coordinator.dispose();

    // Second load sees v4 with migratedFrom === null
    const loaded = await storage.load();
    expect(loaded.status).toBe('ok');
    if (loaded.status === 'ok') {
      expect(loaded.migratedFrom).toBeNull();
      expect(loaded.envelope.schemaVersion).toBe(6);
      expect(loaded.envelope.revision).toBe(3);
    }
  });

  it('Task 11: pauses encounter on hide, restores paused encounter on reload, and uses rngSeedSource', async () => {
    const storage = new InMemoryStorageAdapter();
    const lock = new MemoryWriterLockAdapter();
    const clock = new ManualClockAdapter(1000);
    const lifecycle = new ManualLifecycleAdapter();

    const c1 = new GameCoordinator({
      clock,
      storage,
      writerLock: lock,
      lifecycle,
      autoTickIntervalMs: 0,
      rngSeedSource: () => 424242,
    });
    await c1.init();
    await c1.newGame('Aria');
    expect(c1.getSnapshot().state?.rng.state).toBe(424242);

    const encId = c1.nextActionId('enc');
    expect(encId.startsWith('enc-')).toBe(true);
    await c1.dispatch({ type: 'START_ENCOUNTER', enemyId: 'green_slime', encounterId: encId });
    await c1.dispatch({ type: 'USE_COMBAT_SKILL', skillId: 'basic_attack' });
    await c1.tick(700);

    lifecycle.triggerHidden();
    await c1.flush();
    expect(c1.getSnapshot().state?.encounter?.status).toBe('paused');
    expect(c1.getSnapshot().state?.encounter?.playerAction?.remainingMs).toBe(800);
    await c1.dispose();

    // Reload after 60s offline -> still paused with exact timers
    clock.advance(60000);
    const c2 = new GameCoordinator({
      clock,
      storage,
      writerLock: lock,
      lifecycle: new ManualLifecycleAdapter(),
      autoTickIntervalMs: 0,
    });
    await c2.init();
    await c2.continueGame();
    expect(c2.getSnapshot().state?.encounter?.status).toBe('paused');
    expect(c2.getSnapshot().state?.encounter?.playerAction?.remainingMs).toBe(800);
    await c2.dispose();
  });

  it('halts with storage_error when v1 -> v2 migration commit fails', async () => {
    const storage = new InMemoryStorageAdapter();
    storage.seedRawCurrentForTest({
      schemaVersion: 1,
      saveId: 'v1-fail',
      revision: 1,
      savedAtMs: 2000,
      state: {
        schemaVersion: 1,
        saveId: 'v1-fail',
        revision: 1,
        createdAtMs: 1000,
        lastUpdatedAtMs: 2000,
        character: { name: 'FailHero', originId: 'wanderer', level: 1, exp: 0 },
        skills: { mining: { level: 1, exp: 0 } },
        inventory: { slots: [null, null] },
        miningNode: { nodeId: 'starter_ore_vein', charges: 2, respawnRemainingMs: 0 },
        activity: { status: 'idle', actionId: null, elapsedMs: 0, lastStopReason: null },
        completedActionIds: [],
      },
    });
    const { coordinator } = createHarness(storage);
    await coordinator.init();
    storage.failNextCommitMessage = 'Migration write failed';
    expect(await coordinator.continueGame()).toBe(false);
    expect(coordinator.getSnapshot().status).toBe('storage_error');
    expect(coordinator.getSnapshot().state).toBeNull();
    await coordinator.dispose();
  });

  it('autoTick does not commit no-op ticks while encounter is paused with active cooldown', async () => {
    const clock = new ManualClockAdapter(1000);
    const coordinator = new GameCoordinator({
      clock,
      storage: new InMemoryStorageAdapter(),
      writerLock: new MemoryWriterLockAdapter(),
      lifecycle: new ManualLifecycleAdapter(),
      autoTickIntervalMs: 30,
    });
    await coordinator.init();
    await coordinator.newGame('Aria');
    await coordinator.dispatch({
      type: 'START_ENCOUNTER',
      enemyId: 'cave_beetle',
      encounterId: 'enc-pause-cd',
    });
    await coordinator.dispatch({ type: 'USE_COMBAT_SKILL', skillId: 'slash' });
    await coordinator.tick(1800);
    await coordinator.dispatch({ type: 'PAUSE_ENCOUNTER', reason: 'user' });

    const revBefore = coordinator.getSnapshot().state!.revision;
    clock.advance(200);
    await new Promise((resolve) => setTimeout(resolve, 100));
    await coordinator.flush();
    expect(coordinator.getSnapshot().state!.revision).toBe(revBefore);
    await coordinator.dispose();
  });

  it('Critical #2: idle activity queue auto-starts via autoTick without manual tick', async () => {
    const clock = new ManualClockAdapter(1000);
    const coordinator = new GameCoordinator({
      clock,
      storage: new InMemoryStorageAdapter(),
      writerLock: new MemoryWriterLockAdapter(),
      lifecycle: new ManualLifecycleAdapter(),
      autoTickIntervalMs: 30,
    });
    await coordinator.init();
    await coordinator.newGame('QueueAuto');
    await coordinator.dispatch({
      type: 'ENQUEUE_ACTIVITY',
      entryId: 'qa-1',
      kind: 'gather',
      targetId: 'starter_oak_tree',
      repeat: 'once',
    });

    clock.advance(50);
    await new Promise((resolve) => setTimeout(resolve, 100));
    await coordinator.flush();
    expect(coordinator.getSnapshot().state?.activity.status).toBe('running');
    expect(coordinator.getSnapshot().state?.activity.targetId).toBe('starter_oak_tree');
    await coordinator.dispose();
  });

  it('Important #2: v2 -> v3 migration pauses a running v2 activity on continueGame', async () => {
    const storage = new InMemoryStorageAdapter();
    storage.seedRawCurrentForTest({
      schemaVersion: 2,
      saveId: 'v2-run',
      revision: 3,
      savedAtMs: 5000,
      state: {
        schemaVersion: 2,
        saveId: 'v2-run',
        revision: 3,
        createdAtMs: 1000,
        lastUpdatedAtMs: 5000,
        character: { name: 'V2Hero', originId: 'wanderer', level: 1, exp: 0, currentHp: 50 },
        skills: {
          mining: { level: 1, exp: 0 },
          woodcutting: { level: 1, exp: 0 },
          smithing: { level: 1, exp: 0 },
          crafting: { level: 1, exp: 0 },
          combat: { level: 1, exp: 0 },
        },
        inventory: { slots: [null, null, null, null, null, null, null, null] },
        equipment: { weapon: null, pickaxe: null, axe: null },
        nodes: {
          starter_ore_vein: { charges: 2, respawnRemainingMs: 0 },
          starter_oak_tree: { charges: 3, respawnRemainingMs: 0 },
        },
        activity: {
          status: 'running',
          kind: 'gather',
          targetId: 'starter_ore_vein',
          actionId: 'v2-act',
          elapsedMs: 1500,
          durationMs: 5000,
          lastStopReason: null,
        },
        encounter: null,
        cooldowns: { basic_attack: 0, slash: 0, guard: 0 },
        pendingLoot: null,
        rng: { algorithm: 'mulberry32', version: 1, state: 123 },
        nextInstanceSeq: 1,
        completedActionIds: [],
      },
    });
    const { coordinator } = createHarness(storage);
    await coordinator.init();
    expect(await coordinator.continueGame()).toBe(true);
    expect(coordinator.getSnapshot().state?.schemaVersion).toBe(6);
    expect(coordinator.getSnapshot().state?.activity.status).toBe('paused');
    expect(coordinator.getSnapshot().state?.activity.elapsedMs).toBe(1500);
    await coordinator.dispose();
  });
});
