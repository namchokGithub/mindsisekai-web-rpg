import { parseSaveEnvelope } from '../core/migration';
import type { SaveEnvelope } from '../core/types';

export type LoadResult =
  | { status: 'empty' }
  | {
      status: 'ok';
      envelope: SaveEnvelope;
      recoveredFromBackup: boolean;
      migratedFrom: 1 | 2 | 3 | 4 | 5 | null;
    }
  | { status: 'corrupted'; reason: string };

export interface StorageAdapter {
  load(): Promise<LoadResult>;
  commit(envelope: SaveEnvelope, expectedRevision: number | null): Promise<void>;
  clear(): Promise<void>;
}

const STORE_NAME = 'saves';
const CURRENT_KEY = 'current';
const BACKUP_KEY = 'backup';

function isValidCurrentEnvelope(value: unknown): value is SaveEnvelope {
  const parsed = parseSaveEnvelope(value);
  return parsed !== null && parsed.migratedFrom === null;
}

function getCasAnchor(value: unknown): { saveId: string; revision: number } | null {
  const parsed = parseSaveEnvelope(value);
  if (!parsed) return null;
  return { saveId: parsed.envelope.saveId, revision: parsed.envelope.revision };
}

export class IndexedDbStorageAdapter implements StorageAdapter {
  private readonly dbName: string;

  constructor(dbName = 'mindsisekai-p0-db') {
    this.dbName = dbName;
  }

  private openDb(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(this.dbName, 1);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      request.onerror = () => reject(request.error ?? new Error('Failed to open IndexedDB'));
      request.onsuccess = () => resolve(request.result);
    });
  }

  async load(): Promise<LoadResult> {
    const db = await this.openDb();
    try {
      const { current, backup } = await new Promise<{ current: unknown; backup: unknown }>(
        (resolve, reject) => {
          const tx = db.transaction(STORE_NAME, 'readonly');
          const store = tx.objectStore(STORE_NAME);
          const curReq = store.get(CURRENT_KEY);
          const bakReq = store.get(BACKUP_KEY);

          let currentVal: unknown = undefined;
          let backupVal: unknown = undefined;

          curReq.onsuccess = () => {
            currentVal = curReq.result;
          };
          bakReq.onsuccess = () => {
            backupVal = bakReq.result;
          };
          tx.oncomplete = () => resolve({ current: currentVal, backup: backupVal });
          tx.onerror = () => reject(tx.error ?? new Error('IndexedDB read transaction failed'));
        }
      );

      if (current === undefined && backup === undefined) {
        return { status: 'empty' };
      }

      const parsedCurrent = parseSaveEnvelope(current);
      if (parsedCurrent) {
        return {
          status: 'ok',
          envelope: parsedCurrent.envelope,
          recoveredFromBackup: false,
          migratedFrom: parsedCurrent.migratedFrom,
        };
      }

      const parsedBackup = parseSaveEnvelope(backup);
      if (parsedBackup) {
        return {
          status: 'ok',
          envelope: parsedBackup.envelope,
          recoveredFromBackup: true,
          migratedFrom: parsedBackup.migratedFrom,
        };
      }

      return {
        status: 'corrupted',
        reason: 'Both primary and backup save snapshots failed validation',
      };
    } finally {
      db.close();
    }
  }

  async commit(envelope: SaveEnvelope, expectedRevision: number | null): Promise<void> {
    if (!isValidCurrentEnvelope(envelope)) {
      throw new Error('Invalid SaveEnvelope cannot be committed');
    }

    const db = await this.openDb();
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        const existingReq = store.get(CURRENT_KEY);
        const backupReq = store.get(BACKUP_KEY);

        let currentLoaded = false;
        let backupLoaded = false;
        let existing: unknown = undefined;
        let existingBackup: unknown = undefined;

        const tryCommit = () => {
          if (!currentLoaded || !backupLoaded) return;

          const currentAnchor = getCasAnchor(existing);
          const backupAnchor = getCasAnchor(existingBackup);
          const casAnchor = currentAnchor ?? backupAnchor;

          if (expectedRevision !== null) {
            if (!casAnchor) {
              tx.abort();
              reject(new Error('CAS mismatch: no valid existing snapshot for expectedRevision'));
              return;
            }
            if (casAnchor.saveId !== envelope.saveId) {
              tx.abort();
              reject(
                new Error(
                  `CAS saveId mismatch: expected "${casAnchor.saveId}", got "${envelope.saveId}"`
                )
              );
              return;
            }
            if (casAnchor.revision !== expectedRevision) {
              tx.abort();
              reject(
                new Error(
                  `CAS revision mismatch: expected ${expectedRevision}, stored ${casAnchor.revision}`
                )
              );
              return;
            }
          }

          if (currentAnchor !== null) {
            store.put(structuredClone(existing), BACKUP_KEY);
          }
          store.put(structuredClone(envelope), CURRENT_KEY);
        };

        existingReq.onerror = () => {
          reject(existingReq.error ?? new Error('Failed to read existing snapshot for CAS'));
        };
        backupReq.onerror = () => {
          reject(backupReq.error ?? new Error('Failed to read backup snapshot for CAS'));
        };

        existingReq.onsuccess = () => {
          existing = existingReq.result;
          currentLoaded = true;
          tryCommit();
        };
        backupReq.onsuccess = () => {
          existingBackup = backupReq.result;
          backupLoaded = true;
          tryCommit();
        };

        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error('IndexedDB write transaction failed'));
        tx.onabort = () => reject(tx.error ?? new Error('IndexedDB write transaction aborted'));
      });
    } finally {
      db.close();
    }
  }

  async clear(): Promise<void> {
    const db = await this.openDb();
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).clear();
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error('IndexedDB clear failed'));
      });
    } finally {
      db.close();
    }
  }
}

export class InMemoryStorageAdapter implements StorageAdapter {
  private current: unknown = undefined;
  private backup: unknown = undefined;
  public failNextCommitMessage: string | null = null;

  public seedRawCurrentForTest(raw: unknown): void {
    this.current = structuredClone(raw);
  }

  async load(): Promise<LoadResult> {
    if (this.current === undefined && this.backup === undefined) {
      return { status: 'empty' };
    }
    const parsedCurrent = parseSaveEnvelope(this.current);
    if (parsedCurrent) {
      return {
        status: 'ok',
        envelope: parsedCurrent.envelope,
        recoveredFromBackup: false,
        migratedFrom: parsedCurrent.migratedFrom,
      };
    }
    const parsedBackup = parseSaveEnvelope(this.backup);
    if (parsedBackup) {
      return {
        status: 'ok',
        envelope: parsedBackup.envelope,
        recoveredFromBackup: true,
        migratedFrom: parsedBackup.migratedFrom,
      };
    }
    return { status: 'corrupted', reason: 'Both primary and backup snapshots are invalid' };
  }

  async commit(envelope: SaveEnvelope, expectedRevision: number | null): Promise<void> {
    if (this.failNextCommitMessage !== null) {
      const msg = this.failNextCommitMessage;
      this.failNextCommitMessage = null;
      throw new Error(msg);
    }
    if (!isValidCurrentEnvelope(envelope)) {
      throw new Error('Invalid SaveEnvelope cannot be committed');
    }

    const currentAnchor = getCasAnchor(this.current);
    const backupAnchor = getCasAnchor(this.backup);
    const casAnchor = currentAnchor ?? backupAnchor;

    if (expectedRevision !== null) {
      if (!casAnchor) {
        throw new Error('CAS mismatch: no valid existing snapshot for expectedRevision');
      }
      if (casAnchor.saveId !== envelope.saveId) {
        throw new Error(`CAS saveId mismatch: expected "${casAnchor.saveId}", got "${envelope.saveId}"`);
      }
      if (casAnchor.revision !== expectedRevision) {
        throw new Error(
          `CAS revision mismatch: expected ${expectedRevision}, stored ${casAnchor.revision}`
        );
      }
    }

    if (currentAnchor !== null) {
      this.backup = structuredClone(this.current);
    }
    this.current = structuredClone(envelope);
  }

  async clear(): Promise<void> {
    this.current = undefined;
    this.backup = undefined;
  }
}
