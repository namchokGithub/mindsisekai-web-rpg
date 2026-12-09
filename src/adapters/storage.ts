import { parseSaveEnvelope, type ParsedSaveEnvelope } from '../core/migration';
import { RULES } from '../core/content';
import type { CommittedEvent } from '../core/events';
import type { SaveEnvelope } from '../core/types';

export type LoadResult =
  | { status: 'empty' }
  | {
      status: 'ok';
      envelope: SaveEnvelope;
      recoveredFromBackup: boolean;
      migratedFrom: ParsedSaveEnvelope['migratedFrom'];
      contentMigratedFrom?: number | null;
    }
  | { status: 'corrupted'; reason: string };

export interface StorageAdapter {
  load(): Promise<LoadResult>;
  /** Commits the snapshot and its committed events atomically (both or neither). */
  commit(
    envelope: SaveEnvelope,
    expectedRevision: number | null,
    events?: readonly CommittedEvent[]
  ): Promise<void>;
  /** Committed events of one save, ascending by `seq` (bounded to the last eventLogLimit). */
  readEventLog(saveId: string): Promise<CommittedEvent[]>;
  clear(): Promise<void>;
}

export interface StorageAdapterOptions {
  eventLogLimit?: number;
}

const DB_VERSION = 2;
const STORE_NAME = 'saves';
const EVENTS_STORE = 'events';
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
  private readonly eventLogLimit: number;

  constructor(dbName = 'mindsisekai-p0-db', options?: StorageAdapterOptions) {
    this.dbName = dbName;
    this.eventLogLimit = options?.eventLogLimit ?? RULES.eventLogLimit;
  }

  private openDb(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(this.dbName, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
        // v2: committed event log keyed by [saveId, seq]
        if (!db.objectStoreNames.contains(EVENTS_STORE)) {
          db.createObjectStore(EVENTS_STORE);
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
          contentMigratedFrom: parsedCurrent.contentMigratedFrom,
        };
      }

      const parsedBackup = parseSaveEnvelope(backup);
      if (parsedBackup) {
        return {
          status: 'ok',
          envelope: parsedBackup.envelope,
          recoveredFromBackup: true,
          migratedFrom: parsedBackup.migratedFrom,
          contentMigratedFrom: parsedBackup.contentMigratedFrom,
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

  async commit(
    envelope: SaveEnvelope,
    expectedRevision: number | null,
    events: readonly CommittedEvent[] = []
  ): Promise<void> {
    if (!isValidCurrentEnvelope(envelope)) {
      throw new Error('Invalid SaveEnvelope cannot be committed');
    }

    const db = await this.openDb();
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction([STORE_NAME, EVENTS_STORE], 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        const eventStore = tx.objectStore(EVENTS_STORE);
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

          // A rewound nextEventSeq (import of an older export, backup recovery) abandons the
          // events above it: drop that stale future so seq stays a unique event identity.
          eventStore.delete(
            IDBKeyRange.bound(
              [envelope.saveId, envelope.state.nextEventSeq],
              [envelope.saveId, Number.MAX_SAFE_INTEGER]
            )
          );
          for (const event of events) {
            eventStore.put(structuredClone(event), [envelope.saveId, event.seq]);
          }
          const lastSeq = events.at(-1)?.seq;
          if (lastSeq !== undefined && lastSeq - this.eventLogLimit >= 1) {
            eventStore.delete(
              IDBKeyRange.bound([envelope.saveId, 0], [envelope.saveId, lastSeq - this.eventLogLimit])
            );
          }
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

  async readEventLog(saveId: string): Promise<CommittedEvent[]> {
    const db = await this.openDb();
    try {
      return await new Promise<CommittedEvent[]>((resolve, reject) => {
        const tx = db.transaction(EVENTS_STORE, 'readonly');
        const req = tx
          .objectStore(EVENTS_STORE)
          .getAll(IDBKeyRange.bound([saveId, 0], [saveId, Number.MAX_SAFE_INTEGER]));
        req.onsuccess = () => resolve(req.result as CommittedEvent[]);
        req.onerror = () => reject(req.error ?? new Error('Failed to read event log'));
      });
    } finally {
      db.close();
    }
  }

  async clear(): Promise<void> {
    const db = await this.openDb();
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction([STORE_NAME, EVENTS_STORE], 'readwrite');
        tx.objectStore(STORE_NAME).clear();
        tx.objectStore(EVENTS_STORE).clear();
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
  private events = new Map<string, CommittedEvent[]>();
  private readonly eventLogLimit: number;
  public failNextCommitMessage: string | null = null;

  constructor(options?: StorageAdapterOptions) {
    this.eventLogLimit = options?.eventLogLimit ?? RULES.eventLogLimit;
  }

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
        contentMigratedFrom: parsedCurrent.contentMigratedFrom,
      };
    }
    const parsedBackup = parseSaveEnvelope(this.backup);
    if (parsedBackup) {
      return {
        status: 'ok',
        envelope: parsedBackup.envelope,
        recoveredFromBackup: true,
        migratedFrom: parsedBackup.migratedFrom,
        contentMigratedFrom: parsedBackup.contentMigratedFrom,
      };
    }
    return { status: 'corrupted', reason: 'Both primary and backup snapshots are invalid' };
  }

  async commit(
    envelope: SaveEnvelope,
    expectedRevision: number | null,
    events: readonly CommittedEvent[] = []
  ): Promise<void> {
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
    // Same rules as IndexedDB: drop the stale future (seq >= nextEventSeq), key by seq, keep the last limit.
    const bySeq = new Map<number, CommittedEvent>();
    for (const event of this.events.get(envelope.saveId) ?? []) {
      if (event.seq < envelope.state.nextEventSeq) bySeq.set(event.seq, event);
    }
    for (const event of events) bySeq.set(event.seq, structuredClone(event));
    const log = [...bySeq.values()].sort((a, b) => a.seq - b.seq);
    this.events.set(envelope.saveId, log.slice(-this.eventLogLimit));
  }

  async readEventLog(saveId: string): Promise<CommittedEvent[]> {
    return structuredClone(this.events.get(saveId) ?? []);
  }

  async clear(): Promise<void> {
    this.current = undefined;
    this.backup = undefined;
    this.events.clear();
  }
}
