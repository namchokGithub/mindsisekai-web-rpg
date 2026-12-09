import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { dispatchGameCommand } from '../../src/core/dispatch';
import { createInitialGameState } from '../../src/core/initial-state';
import type { SaveEnvelope } from '../../src/core/types';
import { InMemoryStorageAdapter, IndexedDbStorageAdapter } from '../../src/adapters/storage';
import type { CommittedEvent } from '../../src/core/events';
import v6Fixture from '../migration/fixtures/v6.json';
import { MemoryWriterLockAdapter, WebLocksWriterAdapter } from '../../src/adapters/writer-lock';

function makeEnvelope(state: ReturnType<typeof createInitialGameState>, savedAtMs: number): SaveEnvelope {
  return {
    schemaVersion: 7,
    contentVersion: 1,
    saveId: state.saveId,
    revision: state.revision,
    savedAtMs,
    state,
  };
}

function uniqueDbName(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2)}`;
}

describe('P0-04 Browser Persistence & Writer Lock', () => {
  it('saves initial envelope and reloads identical state from IndexedDB', async () => {
    const storage = new IndexedDbStorageAdapter(uniqueDbName('idb-basic'));
    expect(await storage.load()).toEqual({ status: 'empty' });

    const initial = createInitialGameState({ characterName: 'Aria', saveId: 'save-1', nowMs: 100 });
    await storage.commit(makeEnvelope(initial, 100), null);

    const loaded = await storage.load();
    expect(loaded.status).toBe('ok');
    if (loaded.status === 'ok') {
      expect(loaded.recoveredFromBackup).toBe(false);
      expect(loaded.envelope.state).toEqual(initial);
    }
  });

  it('Review Focus #5: rejects stale revision and saveId mismatch via CAS without overwriting', async () => {
    const storage = new IndexedDbStorageAdapter(uniqueDbName('idb-cas'));
    const s0 = createInitialGameState({ characterName: 'Aria', saveId: 'save-1', nowMs: 100 });
    await storage.commit(makeEnvelope(s0, 100), null);

    const r1 = dispatchGameCommand(s0, { type: 'START_MINING', actionId: 'a1' }, 200);
    if (!r1.ok) throw new Error(r1.reason);
    await storage.commit(makeEnvelope(r1.nextState, 200), 0);

    // Stale expectedRevision (0 instead of 1)
    const r2 = dispatchGameCommand(r1.nextState, { type: 'TICK', deltaMs: 1000 }, 1200);
    if (!r2.ok) throw new Error(r2.reason);
    await expect(storage.commit(makeEnvelope(r2.nextState, 1200), 0)).rejects.toThrow(/revision|CAS/i);

    // Different saveId with non-null expectedRevision
    const otherSave = createInitialGameState({ characterName: 'Other', saveId: 'save-2', nowMs: 300 });
    otherSave.revision = 2;
    await expect(storage.commit(makeEnvelope(otherSave, 300), 1)).rejects.toThrow(/saveId|CAS/i);

    // Original revision 1 remains intact
    const loaded = await storage.load();
    expect(loaded.status).toBe('ok');
    if (loaded.status === 'ok') {
      expect(loaded.envelope.revision).toBe(1);
      expect(loaded.envelope.saveId).toBe('save-1');
    }
  });

  it('Review Focus #4: rotates backup on commit and recovers from backup when current snapshot is corrupted', async () => {
    const dbName = uniqueDbName('idb-recovery');
    const storage = new IndexedDbStorageAdapter(dbName);
    const s0 = createInitialGameState({ characterName: 'Aria', saveId: 'save-1', nowMs: 100 });
    await storage.commit(makeEnvelope(s0, 100), null);

    const r1 = dispatchGameCommand(s0, { type: 'START_MINING', actionId: 'a1' }, 200);
    if (!r1.ok) throw new Error(r1.reason);
    await storage.commit(makeEnvelope(r1.nextState, 200), 0);

    // Corrupt primary ('current') record directly in IndexedDB
    await new Promise<void>((resolve, reject) => {
      const req = indexedDB.open(dbName);
      req.onerror = () => reject(req.error);
      req.onsuccess = () => {
        const db = req.result;
        const tx = db.transaction('saves', 'readwrite');
        tx.objectStore('saves').put({ broken: true }, 'current');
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

    const loaded = await storage.load();
    expect(loaded.status).toBe('ok');
    if (loaded.status === 'ok') {
      expect(loaded.recoveredFromBackup).toBe(true);
      expect(loaded.envelope.revision).toBe(0);
      expect(loaded.envelope.state.character.name).toBe('Aria');
    }
  });

  it('enforces exclusive writer lock acquisition and release', async () => {
    const lock = new MemoryWriterLockAdapter();
    const h1 = await lock.acquire('mindsisekai-writer');
    expect(h1).not.toBeNull();

    const h2 = await lock.acquire('mindsisekai-writer');
    expect(h2).toBeNull();

    await h1?.release();
    const h3 = await lock.acquire('mindsisekai-writer');
    expect(h3).not.toBeNull();
    await h3?.release();
  });

  it('WebLocksWriterAdapter resolves null when navigator.locks.request rejects instead of hanging', async () => {
    const originalLocks = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: {
        locks: {
          request: () => Promise.reject(new DOMException('Opaque origin', 'SecurityError')),
        },
      },
    });
    try {
      const adapter = new WebLocksWriterAdapter();
      const handle = await adapter.acquire('mindsisekai-writer');
      expect(handle).toBeNull();
    } finally {
      if (originalLocks) {
        Object.defineProperty(globalThis, 'navigator', originalLocks);
      } else {
        delete (globalThis as { navigator?: unknown }).navigator;
      }
    }
  });

  it('Review Focus #5: rejects schemaVersion 3 without overwriting primary and recovers valid v1 backup', async () => {
    const dbName = uniqueDbName('idb-v1-mig');
    const storage = new IndexedDbStorageAdapter(dbName);

    const v1Envelope = {
      schemaVersion: 1,
      saveId: 'legacy-1',
      revision: 3,
      savedAtMs: 5000,
      state: {
        schemaVersion: 1,
        saveId: 'legacy-1',
        revision: 3,
        createdAtMs: 1000,
        lastUpdatedAtMs: 5000,
        character: { name: 'Legacy', originId: 'wanderer', level: 1, exp: 20 },
        skills: { mining: { level: 1, exp: 10 } },
        inventory: { slots: [{ itemId: 'iron_ore', quantity: 2 }, null] },
        miningNode: { nodeId: 'starter_ore_vein', charges: 2, respawnRemainingMs: 0 },
        activity: { status: 'idle', actionId: null, elapsedMs: 0, lastStopReason: 'completed' },
        completedActionIds: ['a1', 'a2'],
      },
    };

    // Write v3 to current and valid v1 to backup
    await new Promise<void>((resolve, reject) => {
      const req = indexedDB.open(dbName, 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains('saves')) {
          req.result.createObjectStore('saves');
        }
      };
      req.onerror = () => reject(req.error);
      req.onsuccess = () => {
        const db = req.result;
        const tx = db.transaction('saves', 'readwrite');
        tx.objectStore('saves').put({ schemaVersion: 8, saveId: 'future', revision: 1 }, 'current');
        tx.objectStore('saves').put(v1Envelope, 'backup');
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

    const loaded = await storage.load();
    expect(loaded.status).toBe('ok');
    if (loaded.status === 'ok') {
      expect(loaded.recoveredFromBackup).toBe(true);
      expect(loaded.migratedFrom).toBe(1);
      expect(loaded.envelope.schemaVersion).toBe(7);
      expect(loaded.envelope.state.character.name).toBe('Legacy');
    }

    // Also verify standalone schemaVersion 3 with no backup returns corrupted without overwriting
    const dbName2 = uniqueDbName('idb-v3-only');
    const storage2 = new IndexedDbStorageAdapter(dbName2);
    await new Promise<void>((resolve, reject) => {
      const req = indexedDB.open(dbName2, 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains('saves')) {
          req.result.createObjectStore('saves');
        }
      };
      req.onerror = () => reject(req.error);
      req.onsuccess = () => {
        const db = req.result;
        const tx = db.transaction('saves', 'readwrite');
        tx.objectStore('saves').put({ schemaVersion: 8, saveId: 'future', revision: 1 }, 'current');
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
    const resV3 = await storage2.load();
    expect(resV3.status).toBe('corrupted');
  });
});

describe('Hardening Task 5: persisted committed event log', () => {
  function startAndTick(): { state: ReturnType<typeof createInitialGameState>; events: CommittedEvent[] }[] {
    const s0 = createInitialGameState({ characterName: 'Log', saveId: 'log-1', nowMs: 0, rngSeed: 1 });
    const r1 = dispatchGameCommand(s0, { type: 'START_GATHERING', nodeId: 'starter_ore_vein', actionId: 'l1' }, 0);
    if (!r1.ok) throw new Error(r1.reason);
    const r2 = dispatchGameCommand(r1.nextState, { type: 'TICK', deltaMs: 5000 }, 5000);
    if (!r2.ok) throw new Error(r2.reason);
    return [
      { state: s0, events: [] },
      { state: r1.nextState, events: r1.events },
      { state: r2.nextState, events: r2.events },
    ];
  }

  it('events are readable after commit in seq order', async () => {
    const storage = new IndexedDbStorageAdapter(uniqueDbName('idb-events'));
    const [c0, c1, c2] = startAndTick();
    await storage.commit(makeEnvelope(c0!.state, 0), null, c0!.events);
    await storage.commit(makeEnvelope(c1!.state, 0), c0!.state.revision, c1!.events);
    await storage.commit(makeEnvelope(c2!.state, 5000), c1!.state.revision, c2!.events);
    const log = await storage.readEventLog('log-1');
    expect(log.map((e) => e.seq)).toEqual([...c1!.events, ...c2!.events].map((e) => e.seq));
    expect(log.map((e) => e.seq)).toEqual(log.map((_, i) => i + 1));
  });

  it('CAS conflict writes no events', async () => {
    const storage = new IndexedDbStorageAdapter(uniqueDbName('idb-events-cas'));
    const [c0, c1] = startAndTick();
    await storage.commit(makeEnvelope(c0!.state, 0), null, []);
    await expect(storage.commit(makeEnvelope(c1!.state, 0), 99, c1!.events)).rejects.toThrow(/CAS/);
    expect(await storage.readEventLog('log-1')).toEqual([]);
  });

  it('log keeps the last eventLogLimit entries', async () => {
    const storage = new IndexedDbStorageAdapter(uniqueDbName('idb-events-limit'), { eventLogLimit: 2 });
    const [c0, c1, c2] = startAndTick();
    await storage.commit(makeEnvelope(c0!.state, 0), null, []);
    await storage.commit(makeEnvelope(c1!.state, 0), c0!.state.revision, c1!.events);
    await storage.commit(makeEnvelope(c2!.state, 5000), c1!.state.revision, c2!.events);
    const all = [...c1!.events, ...c2!.events];
    expect((await storage.readEventLog('log-1')).map((e) => e.seq)).toEqual(all.slice(-2).map((e) => e.seq));
  });

  it('events of another save are not returned and not overwritten', async () => {
    const storage = new IndexedDbStorageAdapter(uniqueDbName('idb-events-saves'));
    const [c0, c1] = startAndTick();
    await storage.commit(makeEnvelope(c0!.state, 0), null, []);
    await storage.commit(makeEnvelope(c1!.state, 0), c0!.state.revision, c1!.events);
    const other = createInitialGameState({ characterName: 'Other', saveId: 'log-2', nowMs: 0, rngSeed: 2 });
    await storage.commit(makeEnvelope(other, 0), null, []);
    expect(await storage.readEventLog('log-2')).toEqual([]);
    expect((await storage.readEventLog('log-1')).length).toBe(c1!.events.length);
  });

  it('existing DB version 1 with a v6 save opens as version 2 and the save still loads', async () => {
    const name = uniqueDbName('idb-upgrade');
    await new Promise<void>((resolve, reject) => {
      const req = indexedDB.open(name, 1);
      req.onupgradeneeded = () => req.result.createObjectStore('saves');
      req.onsuccess = () => {
        const db = req.result;
        const tx = db.transaction('saves', 'readwrite');
        tx.objectStore('saves').put(structuredClone(v6Fixture), 'current');
        tx.oncomplete = () => {
          db.close();
          resolve();
        };
        tx.onerror = () => reject(tx.error);
      };
      req.onerror = () => reject(req.error);
    });
    const storage = new IndexedDbStorageAdapter(name);
    const loaded = await storage.load();
    expect(loaded.status).toBe('ok');
    if (loaded.status === 'ok') expect(loaded.migratedFrom).toBe(6);
    expect(await storage.readEventLog('fixture-v6')).toEqual([]);
  });
});

describe('Hardening Task 5: in-memory event log parity', () => {
  it('failed commit drops its events', async () => {
    const storage = new InMemoryStorageAdapter();
    const s0 = createInitialGameState({ characterName: 'Mem', saveId: 'mem-1', nowMs: 0, rngSeed: 1 });
    await storage.commit(makeEnvelope(s0, 0), null, []);
    const r1 = dispatchGameCommand(s0, { type: 'START_GATHERING', nodeId: 'starter_ore_vein', actionId: 'm1' }, 0);
    if (!r1.ok) throw new Error(r1.reason);
    storage.failNextCommitMessage = 'boom';
    await expect(storage.commit(makeEnvelope(r1.nextState, 0), s0.revision, r1.events)).rejects.toThrow('boom');
    expect(await storage.readEventLog('mem-1')).toEqual([]);
    await storage.commit(makeEnvelope(r1.nextState, 0), s0.revision, r1.events);
    expect((await storage.readEventLog('mem-1')).map((e) => e.seq)).toEqual([1]);
  });
});

describe('Final review fix: rewound nextEventSeq truncates the stale event future', () => {
  async function rewindScenario(storage: InMemoryStorageAdapter | IndexedDbStorageAdapter) {
    const s0 = createInitialGameState({ characterName: 'Rw', saveId: 'rw-1', nowMs: 0, rngSeed: 1 });
    const r1 = dispatchGameCommand(s0, { type: 'START_GATHERING', nodeId: 'starter_ore_vein', actionId: 'rw1' }, 0);
    if (!r1.ok) throw new Error(r1.reason);
    const r2 = dispatchGameCommand(r1.nextState, { type: 'TICK', deltaMs: 5000 }, 5000);
    if (!r2.ok) throw new Error(r2.reason);
    await storage.commit(makeEnvelope(s0, 0), null, []);
    await storage.commit(makeEnvelope(r1.nextState, 0), s0.revision, r1.events);
    await storage.commit(makeEnvelope(r2.nextState, 5000), r1.nextState.revision, r2.events);
    expect((await storage.readEventLog('rw-1')).length).toBeGreaterThan(1);
    // Import of an older export of the same save: nextEventSeq rewinds to 2.
    await storage.commit(makeEnvelope(r1.nextState, 6000), null, []);
    const log = await storage.readEventLog('rw-1');
    expect(log.map((e) => e.seq)).toEqual([1]);
    expect(log.every((e) => e.seq < r1.nextState.nextEventSeq)).toBe(true);
  }

  it('IndexedDB adapter', async () => {
    await rewindScenario(new IndexedDbStorageAdapter(uniqueDbName('idb-rewind')));
  });

  it('in-memory adapter', async () => {
    await rewindScenario(new InMemoryStorageAdapter());
  });
});
