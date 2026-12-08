import { describe, expect, it } from 'vitest';
import { ManualClockAdapter } from '../../src/adapters/clock';
import { ManualLifecycleAdapter } from '../../src/adapters/lifecycle';
import { InMemoryStorageAdapter } from '../../src/adapters/storage';
import { MemoryWriterLockAdapter } from '../../src/adapters/writer-lock';
import { GameCoordinator } from '../../src/app/coordinator';
import { P0_DEFINITIONS } from '../../src/core/definitions';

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
    expect(state?.inventory.slots[0]).toEqual({ itemId: P0_DEFINITIONS.oreItemId, quantity: 1 });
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
    expect(state?.inventory.slots[0]).toEqual({ itemId: P0_DEFINITIONS.oreItemId, quantity: 1 });
    expect(state?.character.exp).toBe(10);
    expect(state?.skills.mining.exp).toBe(5);
    expect(state?.miningNode.charges).toBe(1);

    // Replaying same actionId is rejected
    const replayOk = await h2.coordinator.dispatch({ type: 'START_MINING', actionId: 'a-done' });
    expect(replayOk).toBe(false);
    expect(h2.coordinator.getSnapshot().state?.inventory.slots[0]?.quantity).toBe(1);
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
});
