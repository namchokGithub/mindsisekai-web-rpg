import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { ManualClockAdapter } from '../../src/adapters/clock';
import { ManualLifecycleAdapter } from '../../src/adapters/lifecycle';
import { IndexedDbStorageAdapter, InMemoryStorageAdapter } from '../../src/adapters/storage';
import { MemoryWriterLockAdapter } from '../../src/adapters/writer-lock';
import { GameCoordinator } from '../../src/app/coordinator';
import { P0_DEFINITIONS } from '../../src/core/definitions';
import { createInitialGameState } from '../../src/core/initial-state';
import { dispatchGameCommand } from '../../src/core/mining';

function createCoordinator(
  storage = new IndexedDbStorageAdapter(`p0-reg-${Math.random().toString(36).slice(2)}`),
  writerLock = new MemoryWriterLockAdapter(),
  clock = new ManualClockAdapter(1000),
  lifecycle = new ManualLifecycleAdapter()
) {
  return new GameCoordinator({
    clock,
    storage,
    writerLock,
    lifecycle,
    autoTickIntervalMs: 0,
  });
}

describe('P0-06 Regression Suite (T01–T16)', () => {
  it('T01: New Game creates valid canonical state with fixed Origin and empty 2-slot inventory', async () => {
    const coord = createCoordinator();
    await coord.init();
    expect(await coord.newGame('Kael')).toBe(true);
    const state = coord.getSnapshot().state!;
    expect(state.character.name).toBe('Kael');
    expect(state.character.originId).toBe(P0_DEFINITIONS.originId);
    expect(state.inventory.slots).toEqual([null, null]);
    expect(state.miningNode.charges).toBe(2);
    await coord.dispose();
  });

  it('T02: Mining completes accurately at 5,000 ms boundary (+1 Ore, +10 Char EXP, +5 Mining EXP, -1 Charge)', async () => {
    const coord = createCoordinator();
    await coord.init();
    await coord.newGame('Kael');
    await coord.dispatch({ type: 'START_MINING', actionId: 't02' });
    await coord.tick(5000);
    const state = coord.getSnapshot().state!;
    expect(state.inventory.slots[0]).toEqual({ itemId: P0_DEFINITIONS.oreItemId, quantity: 1 });
    expect(state.character.exp).toBe(10);
    expect(state.skills.mining.exp).toBe(5);
    expect(state.miningNode.charges).toBe(1);
    expect(state.activity.status).toBe('idle');
    await coord.dispose();
  });

  it('T03: Mining does NOT complete at 4,999 ms', async () => {
    const coord = createCoordinator();
    await coord.init();
    await coord.newGame('Kael');
    await coord.dispatch({ type: 'START_MINING', actionId: 't03' });
    await coord.tick(4999);
    const state = coord.getSnapshot().state!;
    expect(state.activity.status).toBe('running');
    expect(state.activity.elapsedMs).toBe(4999);
    expect(state.inventory.slots[0]).toBeNull();
    expect(state.miningNode.charges).toBe(2);
    await coord.dispose();
  });

  it('T04: Oversized single tick (15,000 ms) completes Once only (no auto-repeat)', async () => {
    const coord = createCoordinator();
    await coord.init();
    await coord.newGame('Kael');
    await coord.dispatch({ type: 'START_MINING', actionId: 't04' });
    await coord.tick(15000);
    const state = coord.getSnapshot().state!;
    expect(state.inventory.slots[0]).toEqual({ itemId: P0_DEFINITIONS.oreItemId, quantity: 1 });
    expect(state.character.exp).toBe(10);
    expect(state.skills.mining.exp).toBe(5);
    expect(state.miningNode.charges).toBe(1);
    expect(state.activity.status).toBe('idle');
    await coord.dispose();
  });

  it('T05: Pause freezes mining progress and Resume continues from exact elapsedMs', async () => {
    const coord = createCoordinator();
    await coord.init();
    await coord.newGame('Kael');
    await coord.dispatch({ type: 'START_MINING', actionId: 't05' });
    await coord.tick(2000);
    await coord.dispatch({ type: 'PAUSE_MINING', reason: 'user' });
    await coord.tick(5000);
    expect(coord.getSnapshot().state?.activity.elapsedMs).toBe(2000);
    await coord.dispatch({ type: 'RESUME_MINING' });
    await coord.tick(3000);
    expect(coord.getSnapshot().state?.inventory.slots[0]?.quantity).toBe(1);
    await coord.dispose();
  });

  it('T06: Stop cancels active mining with user_stopped and zero charge/EXP loss', async () => {
    const coord = createCoordinator();
    await coord.init();
    await coord.newGame('Kael');
    await coord.dispatch({ type: 'START_MINING', actionId: 't06' });
    await coord.tick(3000);
    await coord.dispatch({ type: 'STOP_MINING' });
    const state = coord.getSnapshot().state!;
    expect(state.activity.status).toBe('idle');
    expect(state.activity.lastStopReason).toBe('user_stopped');
    expect(state.miningNode.charges).toBe(2);
    expect(state.character.exp).toBe(0);
    await coord.dispose();
  });

  it('T07: Node depletes at 0 charges and blocks START_MINING with node_depleted', async () => {
    const coord = createCoordinator();
    await coord.init();
    await coord.newGame('Kael');
    await coord.dispatch({ type: 'START_MINING', actionId: 't07-1' });
    await coord.tick(5000);
    await coord.dispatch({ type: 'START_MINING', actionId: 't07-2' });
    await coord.tick(5000);
    expect(coord.getSnapshot().state?.miningNode.charges).toBe(0);
    expect(await coord.dispatch({ type: 'START_MINING', actionId: 't07-3' })).toBe(false);
    expect(coord.getSnapshot().errorMessage).toContain('node_depleted');
    await coord.dispose();
  });

  it('T08: Node respawns to 2 charges after 10,000 ms without granting rewards', async () => {
    const coord = createCoordinator();
    await coord.init();
    await coord.newGame('Kael');
    await coord.dispatch({ type: 'START_MINING', actionId: 't08-1' });
    await coord.tick(5000);
    await coord.dispatch({ type: 'START_MINING', actionId: 't08-2' });
    await coord.tick(5000);
    await coord.tick(10000);
    const state = coord.getSnapshot().state!;
    expect(state.miningNode.charges).toBe(2);
    expect(state.miningNode.respawnRemainingMs).toBe(0);
    expect(state.inventory.slots[0]?.quantity).toBe(2);
    expect(state.character.exp).toBe(20);
    await coord.dispose();
  });

  it('T09: Inventory stacks up to 10 per slot across 2 slots (20 Ore max)', async () => {
    const coord = createCoordinator();
    await coord.init();
    await coord.newGame('Kael');
    for (let i = 1; i <= 20; i += 1) {
      if (coord.getSnapshot().state!.miningNode.charges === 0) {
        await coord.tick(10000);
      }
      expect(await coord.dispatch({ type: 'START_MINING', actionId: `t09-${i}` })).toBe(true);
      await coord.tick(5000);
    }
    const state = coord.getSnapshot().state!;
    expect(state.inventory.slots).toEqual([
      { itemId: P0_DEFINITIONS.oreItemId, quantity: 10 },
      { itemId: P0_DEFINITIONS.oreItemId, quantity: 10 },
    ]);
    await coord.dispose();
  });

  it('T10: Full inventory (20 Ore) blocks mining completion without losing charge or awarding EXP', () => {
    let state = createInitialGameState({ characterName: 'Kael', saveId: 't10', nowMs: 0 });
    const started = dispatchGameCommand(state, { type: 'START_MINING', actionId: 't10-a' }, 0);
    if (!started.ok) throw new Error(started.reason);
    state = started.nextState;
    state.inventory.slots = [
      { itemId: P0_DEFINITIONS.oreItemId, quantity: 10 },
      { itemId: P0_DEFINITIONS.oreItemId, quantity: 10 },
    ];
    const completed = dispatchGameCommand(state, { type: 'TICK', deltaMs: 5000 }, 5000);
    if (!completed.ok) throw new Error(completed.reason);
    expect(completed.nextState.activity.lastStopReason).toBe('inventory_full');
    expect(completed.nextState.miningNode.charges).toBe(2);
    expect(completed.nextState.character.exp).toBe(0);
    expect(completed.nextState.skills.mining.exp).toBe(0);
  });

  it('T11: Reload mid-progress restores exact progress as paused with zero offline advancement', async () => {
    const storage = new IndexedDbStorageAdapter(`p0-t11-${Math.random().toString(36).slice(2)}`);
    const lock = new MemoryWriterLockAdapter();
    const clock = new ManualClockAdapter(1000);

    const c1 = createCoordinator(storage, lock, clock);
    await c1.init();
    await c1.newGame('Kael');
    await c1.dispatch({ type: 'START_MINING', actionId: 't11' });
    await c1.tick(3200);
    await c1.dispose();

    clock.advance(120000);
    const c2 = createCoordinator(storage, lock, clock);
    await c2.init();
    await c2.continueGame();
    const state = c2.getSnapshot().state!;
    expect(state.activity.status).toBe('paused');
    expect(state.activity.elapsedMs).toBe(3200);
    expect(state.inventory.slots[0]).toBeNull();
    await c2.dispose();
  });

  it('T12: Reload after completion produces zero duplicate rewards or duplicate charge deduction', async () => {
    const storage = new IndexedDbStorageAdapter(`p0-t12-${Math.random().toString(36).slice(2)}`);
    const lock = new MemoryWriterLockAdapter();

    const c1 = createCoordinator(storage, lock);
    await c1.init();
    await c1.newGame('Kael');
    await c1.dispatch({ type: 'START_MINING', actionId: 't12' });
    await c1.tick(5000);
    await c1.dispose();

    const c2 = createCoordinator(storage, lock);
    await c2.init();
    await c2.continueGame();
    const state = c2.getSnapshot().state!;
    expect(state.inventory.slots[0]?.quantity).toBe(1);
    expect(state.character.exp).toBe(10);
    expect(state.skills.mining.exp).toBe(5);
    expect(state.miningNode.charges).toBe(1);
    await c2.dispose();
  });

  it('T13: Duplicate actionId replay is rejected idempotently', async () => {
    const coord = createCoordinator();
    await coord.init();
    await coord.newGame('Kael');
    await coord.dispatch({ type: 'START_MINING', actionId: 't13-same' });
    await coord.tick(5000);
    expect(await coord.dispatch({ type: 'START_MINING', actionId: 't13-same' })).toBe(false);
    expect(coord.getSnapshot().state?.inventory.slots[0]?.quantity).toBe(1);
    await coord.dispose();
  });

  it('T14: Primary IndexedDB snapshot corruption recovers from previous valid backup', async () => {
    const dbName = `p0-t14-${Math.random().toString(36).slice(2)}`;
    const storage = new IndexedDbStorageAdapter(dbName);
    const lock = new MemoryWriterLockAdapter();

    const c1 = createCoordinator(storage, lock);
    await c1.init();
    await c1.newGame('Kael');
    await c1.dispatch({ type: 'START_MINING', actionId: 't14' });
    await c1.tick(5000);
    await c1.dispose();

    await new Promise<void>((resolve, reject) => {
      const req = indexedDB.open(dbName, 1);
      req.onerror = () => reject(req.error);
      req.onsuccess = () => {
        const db = req.result;
        const tx = db.transaction('saves', 'readwrite');
        tx.objectStore('saves').put({ corrupted: 'yes' }, 'current');
        tx.oncomplete = () => {
          db.close();
          resolve();
        };
        tx.onerror = () => {
          db.close();
          reject(tx.error);
        };
      };
    });

    const c2 = createCoordinator(storage, lock);
    await c2.init();
    expect(c2.getSnapshot().recoveredFromBackup).toBe(true);
    expect(await c2.continueGame()).toBe(true);
    expect(c2.getSnapshot().status).toBe('ready');
    expect(c2.getSnapshot().state?.character.name).toBe('Kael');

    // Subsequent commits after recovery must repair primary snapshot and persist cleanly
    expect(await c2.dispatch({ type: 'RESUME_MINING' })).toBe(true);
    expect(await c2.tick(5000)).toBe(true);
    expect(c2.getSnapshot().state?.inventory.slots[0]?.quantity).toBe(1);
    await c2.dispose();

    const c3 = createCoordinator(storage, lock);
    await c3.init();
    expect(c3.getSnapshot().recoveredFromBackup).toBe(false);
    expect(await c3.continueGame()).toBe(true);
    expect(c3.getSnapshot().state?.inventory.slots[0]?.quantity).toBe(1);
    await c3.dispose();
  });

  it('T15: Storage write failure halts mutations and preserves last committed state', async () => {
    const storage = new InMemoryStorageAdapter();
    const coord = new GameCoordinator({
      clock: new ManualClockAdapter(1000),
      storage,
      writerLock: new MemoryWriterLockAdapter(),
      lifecycle: new ManualLifecycleAdapter(),
      autoTickIntervalMs: 0,
    });
    await coord.init();
    await coord.newGame('Kael');
    await coord.dispatch({ type: 'START_MINING', actionId: 't15' });
    storage.failNextCommitMessage = 'Disk full';
    expect(await coord.tick(5000)).toBe(false);
    expect(coord.getSnapshot().status).toBe('storage_error');
    expect(coord.getSnapshot().state?.inventory.slots[0]).toBeNull();
    expect(await coord.dispatch({ type: 'STOP_MINING' })).toBe(false);
    await coord.dispose();
  });

  it('T16: Concurrent writer lock denial and stale revision CAS mismatch are rejected safely', async () => {
    const storage = new IndexedDbStorageAdapter(`p0-t16-${Math.random().toString(36).slice(2)}`);
    const lock = new MemoryWriterLockAdapter();

    const c1 = createCoordinator(storage, lock);
    await c1.init();
    await c1.newGame('Kael');

    const c2 = createCoordinator(storage, lock);
    await c2.init();
    expect(c2.getSnapshot().status).toBe('lock_denied');

    // Direct stale revision CAS attempt against IndexedDB
    const staleState = createInitialGameState({
      characterName: 'Kael',
      saveId: c1.getSnapshot().state!.saveId,
      nowMs: 2000,
    });
    staleState.revision = 99;
    await expect(
      storage.commit(
        {
          schemaVersion: 1,
          saveId: staleState.saveId,
          revision: staleState.revision,
          savedAtMs: 2000,
          state: staleState,
        },
        5
      )
    ).rejects.toThrow(/CAS/i);

    await c2.dispose();
    await c1.dispose();
  });
});
