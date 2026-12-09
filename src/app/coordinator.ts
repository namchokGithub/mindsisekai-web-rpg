import type { ClockAdapter } from '../adapters/clock';
import type { LifecycleAdapter } from '../adapters/lifecycle';
import type { StorageAdapter } from '../adapters/storage';
import type { WriterLockAdapter, WriterLockHandle } from '../adapters/writer-lock';
import { RULES, type OriginId } from '../core/content';
import type { ParsedSaveEnvelope } from '../core/migration';
import { dispatchGameCommand } from '../core/dispatch';
import { createInitialGameState } from '../core/initial-state';
import { previewRebirth } from '../core/rebirth';
import { reconcileOffline } from '../core/reconciliation';
import { exportSaveJson, parseImportedSaveJson } from '../core/save-io';
import type {
  DomainEvent,
  GameCommand,
  GameState,
  OfflineSummary,
  RebirthPreview,
  SaveEnvelope,
} from '../core/types';

export type CoordinatorStatus = 'loading' | 'menu' | 'ready' | 'lock_denied' | 'storage_error';

export interface CoordinatorSnapshot {
  status: CoordinatorStatus;
  state: GameState | null;
  hasSavedGame: boolean;
  events: DomainEvent[];
  recoveredFromBackup: boolean;
  offlineSummary: OfflineSummary | null;
  errorMessage: string | null;
}

export interface GameCoordinatorDeps {
  clock: ClockAdapter;
  storage: StorageAdapter;
  writerLock: WriterLockAdapter;
  lifecycle: LifecycleAdapter;
  lockName?: string;
  autoTickIntervalMs?: number;
  rngSeedSource?: () => number;
}

const MAX_EVENT_LOG = 50;

export class GameCoordinator {
  private readonly clock: ClockAdapter;
  private readonly storage: StorageAdapter;
  private readonly writerLock: WriterLockAdapter;
  private readonly lifecycle: LifecycleAdapter;
  private readonly lockName: string;
  private readonly autoTickIntervalMs: number;
  private readonly rngSeedSource: () => number;

  private lockHandle: WriterLockHandle | null = null;
  private unsubscribeLifecycle: (() => void) | null = null;
  private tickTimer: ReturnType<typeof setInterval> | null = null;
  private lastTickClockMs: number | null = null;

  private status: CoordinatorStatus = 'loading';
  private committedState: GameState | null = null;
  private pendingSavedEnvelope: SaveEnvelope | null = null;
  private pendingMigratedFrom: ParsedSaveEnvelope['migratedFrom'] = null;
  private pendingContentMigratedFrom: number | null = null;
  private events: DomainEvent[] = [];
  private recoveredFromBackup = false;
  private offlineSummary: OfflineSummary | null = null;
  private errorMessage: string | null = null;

  private snapshot: CoordinatorSnapshot;
  private readonly listeners = new Set<() => void>();
  private queue: Promise<unknown> = Promise.resolve();
  private actionCounter = 0;

  constructor(deps: GameCoordinatorDeps) {
    this.clock = deps.clock;
    this.storage = deps.storage;
    this.writerLock = deps.writerLock;
    this.lifecycle = deps.lifecycle;
    this.lockName = deps.lockName ?? 'mindsisekai-p0-writer';
    this.autoTickIntervalMs = deps.autoTickIntervalMs ?? RULES.checkpointCadenceMs;
    this.rngSeedSource =
      deps.rngSeedSource ??
      (() => {
        if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
          const buf = new Uint32Array(1);
          crypto.getRandomValues(buf);
          return buf[0] ?? 1;
        }
        return (Math.floor(Math.random() * 0xffffffff) >>> 0) || 1;
      });
    this.snapshot = this.buildSnapshot();
  }

  private buildSnapshot(): CoordinatorSnapshot {
    return {
      status: this.status,
      state: this.committedState,
      hasSavedGame: this.pendingSavedEnvelope !== null || this.committedState !== null,
      events: this.events,
      recoveredFromBackup: this.recoveredFromBackup,
      offlineSummary: this.offlineSummary,
      errorMessage: this.errorMessage,
    };
  }

  dismissOfflineSummary(): void {
    this.offlineSummary = null;
    this.publish();
  }

  private publish(): void {
    this.snapshot = this.buildSnapshot();
    for (const listener of this.listeners) {
      listener();
    }
  }

  private appendEvents(newEvents: DomainEvent[]): void {
    if (newEvents.length === 0) return;
    this.events = [...newEvents, ...this.events].slice(0, MAX_EVENT_LOG);
  }

  private enqueue<T>(work: () => Promise<T>): Promise<T> {
    const next = this.queue.then(work, work);
    this.queue = next.catch(() => undefined);
    return next;
  }

  getSnapshot(): CoordinatorSnapshot {
    return this.snapshot;
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  nextActionId(prefix: 'gather' | 'craft' | 'enc' | 'harvest' | 'dungeon' = 'gather'): string {
    this.actionCounter += 1;
    const suffix =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `${this.clock.now()}-${this.actionCounter}-${Math.random().toString(36).slice(2, 8)}`;
    return `${prefix}-${suffix}`;
  }

  async flush(): Promise<void> {
    await this.queue;
  }

  async init(): Promise<void> {
    return this.enqueue(async () => {
      if (this.status !== 'loading') {
        return;
      }
      const handle = await this.writerLock.acquire(this.lockName);
      if (!handle) {
        this.status = 'lock_denied';
        this.errorMessage = 'Another tab or window currently holds the exclusive save writer lock.';
        this.publish();
        return;
      }
      this.lockHandle = handle;

      try {
        const loaded = await this.storage.load();
        if (loaded.status === 'ok') {
          this.pendingSavedEnvelope = loaded.envelope;
          this.pendingMigratedFrom = loaded.migratedFrom;
          this.pendingContentMigratedFrom = loaded.contentMigratedFrom ?? null;
          this.recoveredFromBackup = loaded.recoveredFromBackup;
          if (loaded.recoveredFromBackup) {
            this.appendEvents([
              {
                type: 'SYSTEM_NOTE',
                message: 'Primary save was corrupted; recovered from previous valid backup.',
                timestampMs: this.clock.now(),
              },
            ]);
          }
          this.status = 'menu';
        } else if (loaded.status === 'empty') {
          this.pendingSavedEnvelope = null;
          this.status = 'menu';
        } else {
          this.pendingSavedEnvelope = null;
          this.status = 'menu';
          this.errorMessage = loaded.reason;
        }
      } catch (error) {
        this.status = 'storage_error';
        this.errorMessage = error instanceof Error ? error.message : String(error);
      }

      this.unsubscribeLifecycle = this.lifecycle.subscribe(() => {
        void this.pauseForLifecycle();
      });

      this.publish();
    });
  }

  async newGame(characterName: string, originId?: OriginId): Promise<boolean> {
    return this.enqueue(async () => {
      if (this.status !== 'menu') {
        return false;
      }
      const nowMs = this.clock.now();
      const saveId =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `save-${nowMs}-${Math.random().toString(36).slice(2, 8)}`;

      let initialState: GameState;
      try {
        initialState = createInitialGameState({
          characterName,
          saveId,
          nowMs,
          rngSeed: this.rngSeedSource(),
          originId,
        });
      } catch (error) {
        this.errorMessage = error instanceof Error ? error.message : String(error);
        this.publish();
        return false;
      }

      const envelope: SaveEnvelope = {
        schemaVersion: RULES.schemaVersion,
        contentVersion: RULES.contentVersion,
        saveId: initialState.saveId,
        revision: initialState.revision,
        savedAtMs: nowMs,
        state: initialState,
      };

      try {
        await this.storage.commit(envelope, null);
      } catch (error) {
        this.status = 'storage_error';
        this.errorMessage = error instanceof Error ? error.message : String(error);
        this.publish();
        return false;
      }

      this.committedState = initialState;
      this.pendingSavedEnvelope = envelope;
      this.status = 'ready';
      this.errorMessage = null;
      this.events = [
        {
          type: 'SYSTEM_NOTE',
          message: `New game started for ${initialState.character.name}.`,
          timestampMs: nowMs,
        },
      ];
      this.startAutoTick();
      this.publish();
      return true;
    });
  }

  async continueGame(): Promise<boolean> {
    return this.enqueue(async () => {
      if (this.status !== 'menu') {
        return false;
      }
      if (!this.pendingSavedEnvelope) {
        return false;
      }

      let state = structuredClone(this.pendingSavedEnvelope.state);
      const nowMs = this.clock.now();
      let expectedRevision = state.revision;

      if (this.pendingMigratedFrom !== null || this.pendingContentMigratedFrom !== null) {
        const fromVersion = this.pendingMigratedFrom;
        const fromContentVersion = this.pendingContentMigratedFrom;
        state.revision += 1;
        state.lastUpdatedAtMs = Math.max(state.lastUpdatedAtMs, nowMs);
        const migratedEnvelope: SaveEnvelope = {
          schemaVersion: RULES.schemaVersion,
          contentVersion: RULES.contentVersion,
          saveId: state.saveId,
          revision: state.revision,
          savedAtMs: nowMs,
          state,
        };
        try {
          await this.storage.commit(migratedEnvelope, expectedRevision);
        } catch (error) {
          this.status = 'storage_error';
          this.errorMessage = error instanceof Error ? error.message : String(error);
          this.publish();
          return false;
        }
        this.pendingSavedEnvelope = migratedEnvelope;
        this.pendingMigratedFrom = null;
        this.pendingContentMigratedFrom = null;
        expectedRevision = state.revision;
        this.appendEvents([
          {
            type: 'SYSTEM_NOTE',
            message:
              fromVersion !== null
                ? `Migrated save from v${fromVersion} to v${RULES.schemaVersion}.`
                : `Migrated save content from version ${fromContentVersion} to ${RULES.contentVersion}.`,
            timestampMs: nowMs,
          },
        ]);
      }

      // Offline reconciliation (if consent enabled) or P0/P1 foreground pause on reload
      const resolved = await this.resolveWallClockGap(state, nowMs, expectedRevision);
      if (resolved === null) {
        return false;
      }
      state = resolved;

      this.committedState = state;
      this.status = 'ready';
      this.errorMessage = null;
      this.appendEvents([
        {
          type: 'SYSTEM_NOTE',
          message: `Loaded save for ${state.character.name}.`,
          timestampMs: nowMs,
        },
      ]);
      this.startAutoTick();
      this.publish();
      return true;
    });
  }

  async dispatch(command: GameCommand): Promise<boolean> {
    return this.enqueue(async () => {
      if (this.status !== 'ready' || !this.committedState) {
        return false;
      }

      const currentState = this.committedState;
      const nowMs = this.clock.now();
      const result = dispatchGameCommand(currentState, command, nowMs);
      if (!result.ok) {
        this.errorMessage = result.reason;
        this.publish();
        return false;
      }

      const envelope: SaveEnvelope = {
        schemaVersion: RULES.schemaVersion,
        contentVersion: RULES.contentVersion,
        saveId: result.nextState.saveId,
        revision: result.nextState.revision,
        savedAtMs: nowMs,
        state: result.nextState,
      };

      try {
        await this.storage.commit(envelope, currentState.revision, result.events);
      } catch (error) {
        // Halt mutations and preserve last committed state
        this.stopAutoTick();
        this.status = 'storage_error';
        this.errorMessage = error instanceof Error ? error.message : String(error);
        this.publish();
        return false;
      }

      this.committedState = result.nextState;
      this.pendingSavedEnvelope = envelope;
      this.errorMessage = null;
      if (
        command.type === 'START_MINING' ||
        command.type === 'START_GATHERING' ||
        command.type === 'START_CRAFT' ||
        command.type === 'START_HARVEST' ||
        command.type === 'RESUME_MINING' ||
        command.type === 'RESUME_ACTIVITY' ||
        command.type === 'START_ENCOUNTER' ||
        command.type === 'RESUME_ENCOUNTER' ||
        command.type === 'START_DUNGEON' ||
        command.type === 'CONTINUE_DUNGEON' ||
        // These can happen mid-activity: only rebase when nothing was ticking, or progress is lost.
        ((command.type === 'PLANT_SEED' || command.type === 'ENQUEUE_ACTIVITY') &&
          !this.needsTick(currentState))
      ) {
        this.lastTickClockMs = nowMs;
      }
      this.appendEvents(result.events);
      this.publish();
      return true;
    });
  }

  private async pauseForLifecycle(): Promise<void> {
    return this.enqueue(async () => {
      if (this.status !== 'ready' || !this.committedState) {
        return;
      }
      const currentState = this.committedState;
      let pauseCmd: GameCommand | null = null;
      if (currentState.encounter && currentState.encounter.status === 'running') {
        pauseCmd = { type: 'PAUSE_ENCOUNTER', reason: 'lifecycle' };
      } else if (currentState.activity.status === 'running') {
        pauseCmd = { type: 'PAUSE_ACTIVITY', reason: 'lifecycle' };
      }
      if (!pauseCmd) {
        return;
      }
      const nowMs = this.clock.now();
      const result = dispatchGameCommand(currentState, pauseCmd, nowMs);
      if (!result.ok) {
        return;
      }
      const envelope: SaveEnvelope = {
        schemaVersion: RULES.schemaVersion,
        contentVersion: RULES.contentVersion,
        saveId: result.nextState.saveId,
        revision: result.nextState.revision,
        savedAtMs: nowMs,
        state: result.nextState,
      };
      try {
        await this.storage.commit(envelope, currentState.revision, result.events);
      } catch (error) {
        this.stopAutoTick();
        this.status = 'storage_error';
        this.errorMessage = error instanceof Error ? error.message : String(error);
        this.publish();
        return;
      }
      this.committedState = result.nextState;
      this.pendingSavedEnvelope = envelope;
      this.appendEvents(result.events);
      this.publish();
    });
  }

  async tick(deltaMs: number): Promise<boolean> {
    return this.dispatch({ type: 'TICK', deltaMs });
  }

  previewRebirth(): RebirthPreview | null {
    if (!this.committedState) {
      return null;
    }
    return previewRebirth(this.committedState);
  }

  exportSaveJson(): string | null {
    if (!this.committedState) {
      return null;
    }
    const envelope: SaveEnvelope = {
      schemaVersion: RULES.schemaVersion,
      contentVersion: RULES.contentVersion,
      saveId: this.committedState.saveId,
      revision: this.committedState.revision,
      savedAtMs: this.clock.now(),
      state: this.committedState,
    };
    return exportSaveJson(envelope);
  }

  /** Playtest log export: committed events of the current save as JSON Lines. */
  async exportEventLog(): Promise<string> {
    if (!this.committedState) {
      return '';
    }
    const events = await this.storage.readEventLog(this.committedState.saveId);
    return events.map((event) => JSON.stringify(event)).join('\n') + (events.length > 0 ? '\n' : '');
  }

  async importSaveJson(rawText: string): Promise<boolean> {
    return this.enqueue(async () => {
      if (this.status !== 'ready' && this.status !== 'menu') {
        return false;
      }
      const parsed = parseImportedSaveJson(rawText);
      if (!parsed.ok) {
        this.errorMessage = parsed.reason;
        this.publish();
        return false;
      }

      const nowMs = this.clock.now();
      const importedEnvelope: SaveEnvelope = {
        ...parsed.envelope,
        savedAtMs: nowMs,
      };

      try {
        // expectedRevision: null rotates the current valid save into backup before replacing
        await this.storage.commit(importedEnvelope, null);
      } catch (error) {
        this.stopAutoTick();
        this.status = 'storage_error';
        this.errorMessage = error instanceof Error ? error.message : String(error);
        this.publish();
        return false;
      }

      this.committedState = importedEnvelope.state;
      this.pendingSavedEnvelope = importedEnvelope;
      this.pendingMigratedFrom = null;
      this.pendingContentMigratedFrom = null;
      this.status = 'ready';
      this.errorMessage = null;
      this.offlineSummary = null;
      this.appendEvents([
        {
          type: 'SYSTEM_NOTE',
          message: `Imported save "${importedEnvelope.state.character.name}"${parsed.migratedFrom ? ` (migrated from v${parsed.migratedFrom} to v${RULES.schemaVersion})` : ''}.`,
          timestampMs: nowMs,
        },
      ]);
      this.startAutoTick();
      this.publish();
      return true;
    });
  }

  /**
   * Applies a wall-clock gap the foreground simulation did not see (reload, or sleep/resume):
   * offline reconciliation when the player consented, otherwise pause running work so the gap
   * earns nothing. Commits durably. Returns the new state, or null after a failure was published.
   */
  private async resolveWallClockGap(
    state: GameState,
    nowMs: number,
    expectedRevision: number
  ): Promise<GameState | null> {
    if (state.offlineConsent) {
      const rec = reconcileOffline(state, nowMs);
      let next = state;
      if (rec.nextState.revision !== state.revision) {
        const recEnvelope: SaveEnvelope = {
          schemaVersion: RULES.schemaVersion,
          contentVersion: RULES.contentVersion,
          saveId: rec.nextState.saveId,
          revision: rec.nextState.revision,
          savedAtMs: nowMs,
          state: rec.nextState,
        };
        try {
          await this.storage.commit(recEnvelope, expectedRevision, rec.events);
        } catch (error) {
          this.stopAutoTick();
          this.status = 'storage_error';
          this.errorMessage = error instanceof Error ? error.message : String(error);
          this.publish();
          return null;
        }
        next = rec.nextState;
        this.pendingSavedEnvelope = recEnvelope;
      }
      if (rec.summary.clockAnomaly || rec.summary.completedActions > 0 || rec.summary.eligibleMs > 0) {
        this.offlineSummary = rec.summary;
      }
      this.appendEvents(rec.events);
      return next;
    }

    // Always pause running work: content-only migrations do not pause it themselves.
    const needsActivityPause = state.activity.status === 'running';
    const needsEncounterPause = state.encounter !== null && state.encounter.status === 'running';
    if (!needsActivityPause && !needsEncounterPause) {
      return state;
    }
    const pauseCmd: GameCommand = needsEncounterPause
      ? { type: 'PAUSE_ENCOUNTER', reason: 'lifecycle' }
      : { type: 'PAUSE_ACTIVITY', reason: 'lifecycle' };
    const pausedRes = dispatchGameCommand(state, pauseCmd, nowMs);
    if (!pausedRes.ok) {
      this.errorMessage = pausedRes.reason;
      this.publish();
      return null;
    }
    const nextEnvelope: SaveEnvelope = {
      schemaVersion: RULES.schemaVersion,
      contentVersion: RULES.contentVersion,
      saveId: pausedRes.nextState.saveId,
      revision: pausedRes.nextState.revision,
      savedAtMs: nowMs,
      state: pausedRes.nextState,
    };
    try {
      await this.storage.commit(nextEnvelope, expectedRevision, pausedRes.events);
    } catch (error) {
      this.stopAutoTick();
      this.status = 'storage_error';
      this.errorMessage = error instanceof Error ? error.message : String(error);
      this.publish();
      return null;
    }
    this.pendingSavedEnvelope = nextEnvelope;
    this.appendEvents(pausedRes.events);
    return pausedRes.nextState;
  }

  /** Sleep/resume while playing: never credit the gap as foreground time. */
  private catchUpAfterLongGap(): Promise<boolean> {
    return this.enqueue(async () => {
      const state = this.committedState;
      if (this.status !== 'ready' || !state) {
        return false;
      }
      const resolved = await this.resolveWallClockGap(state, this.clock.now(), state.revision);
      if (resolved === null) {
        return false;
      }
      this.committedState = resolved;
      this.publish();
      return true;
    });
  }

  /** True while foreground ticks would change state (running work, timers, queue, crops). */
  private needsTick(state: GameState): boolean {
    const cooldownsActive =
      state.encounter?.status !== 'paused' &&
      Object.values(state.cooldowns).some((cd) => cd > 0);
    const head = state.queue.entries[0];
    const respawnUnblocked =
      state.queue.blockedReason === 'node_depleted' &&
      head?.kind === 'gather' &&
      (state.nodes[head.targetId as keyof typeof state.nodes]?.charges ?? 0) >=
        RULES.nodeChargeCost;
    const queueReady =
      state.activity.status === 'idle' &&
      state.encounter === null &&
      (state.queue.blockedReason === null || respawnUnblocked) &&
      state.queue.entries.length > 0;
    const plotsGrowing = state.home.plots.some((p) => p.status === 'growing');
    return (
      state.activity.status === 'running' ||
      (state.encounter !== null && state.encounter.status === 'running') ||
      cooldownsActive ||
      queueReady ||
      plotsGrowing ||
      Object.values(state.nodes).some((n) => n.charges === 0 && n.respawnRemainingMs > 0)
    );
  }

  private startAutoTick(): void {
    if (this.autoTickIntervalMs <= 0 || this.tickTimer !== null) {
      return;
    }
    this.lastTickClockMs = this.clock.now();
    this.tickTimer = setInterval(() => {
      const nowMs = this.clock.now();
      const prevMs = this.lastTickClockMs ?? nowMs;
      this.lastTickClockMs = nowMs;

      const state = this.committedState;
      if (this.status !== 'ready' || !state) {
        return;
      }
      if (!this.needsTick(state)) {
        return;
      }
      const rawDeltaMs = nowMs - prevMs;
      if (rawDeltaMs > RULES.foregroundCatchUpMaxMs) {
        void this.catchUpAfterLongGap();
        return;
      }
      if (rawDeltaMs > 0) {
        void this.dispatch({ type: 'TICK', deltaMs: rawDeltaMs });
      }
    }, this.autoTickIntervalMs);
  }

  private stopAutoTick(): void {
    if (this.tickTimer !== null) {
      clearInterval(this.tickTimer);
      this.tickTimer = null;
    }
    this.lastTickClockMs = null;
  }

  async dispose(): Promise<void> {
    this.stopAutoTick();
    this.unsubscribeLifecycle?.();
    this.unsubscribeLifecycle = null;
    await this.flush();
    if (this.lockHandle) {
      await this.lockHandle.release();
      this.lockHandle = null;
    }
  }
}
