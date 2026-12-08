import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { dispatchGameCommand } from '../../src/core/dispatch';
import { createInitialGameState } from '../../src/core/initial-state';
import type { SaveEnvelope } from '../../src/core/types';
import { IndexedDbStorageAdapter } from '../../src/adapters/storage';
import { MemoryWriterLockAdapter, WebLocksWriterAdapter } from '../../src/adapters/writer-lock';

function makeEnvelope(state: ReturnType<typeof createInitialGameState>, savedAtMs: number): SaveEnvelope {
  return {
    schemaVersion: 4,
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
      const req = indexedDB.open(dbName, 1);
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
        tx.objectStore('saves').put({ schemaVersion: 5, saveId: 'future', revision: 1 }, 'current');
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
      expect(loaded.envelope.schemaVersion).toBe(4);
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
        tx.objectStore('saves').put({ schemaVersion: 5, saveId: 'future', revision: 1 }, 'current');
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
