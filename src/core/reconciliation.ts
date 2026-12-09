import { RULES, type ItemId, type ItemQty, type SkillTrack } from './content';
import { stampEvents, type CommittedEvent } from './events';
import { tickNodeRespawns } from './gathering';
import { assertStateInvariants } from './invariants';
import { applyCommittedEventReactions } from './records';
import { advanceSimulation } from './simulation';
import type { DomainEvent, GameState, OfflineSummary, StopReason } from './types';

interface RawReconcileResult {
  nextState: GameState;
  summary: OfflineSummary;
  events: DomainEvent[];
}

export interface ReconcileOfflineResult {
  nextState: GameState;
  summary: OfflineSummary;
  events: CommittedEvent[];
}

export function reconcileOffline(
  state: GameState,
  wallNowMs: number,
  capMs: number = RULES.offlineCapMs
): ReconcileOfflineResult {
  const raw = reconcileOfflineRaw(state, wallNowMs, capMs);
  const draft = raw.nextState;
  if (raw.events.length > 0 && draft.revision === state.revision) {
    // Emitting a committed event is a state change (nextEventSeq advances): commit it.
    draft.revision += 1;
  }
  const events = stampEvents(draft, raw.events, 'OFFLINE_RECONCILE');
  assertStateInvariants(draft);
  return { nextState: draft, summary: raw.summary, events };
}

function isOfflineAllowlistedActivity(state: GameState): boolean {
  if (state.activity.status !== 'running' || !state.activity.kind || !state.activity.targetId) {
    return false;
  }
  // D2: Mining, Woodcutting, and deterministic (RNG-free) production recipes are allowlisted
  return state.activity.kind === 'gather' || state.activity.kind === 'craft';
}

function mergeQty(target: ItemQty[], incoming: readonly ItemQty[]): void {
  for (const item of incoming) {
    const existing = target.find((x) => x.itemId === item.itemId);
    if (existing) {
      (existing as { itemId: ItemId; quantity: number }).quantity += item.quantity;
    } else {
      target.push({ itemId: item.itemId, quantity: item.quantity });
    }
  }
}

function reconcileOfflineRaw(
  state: GameState,
  wallNowMs: number,
  capMs: number
): RawReconcileResult {
  assertStateInvariants(state);
  const draft = structuredClone(state);
  const safeWallNow = Number.isFinite(wallNowMs) && wallNowMs >= 0 ? Math.floor(wallNowMs) : draft.simulationCursor.wallMs;
  const cursorMs = draft.simulationCursor.wallMs;

  const emptySummary = (overrides: Partial<OfflineSummary>): OfflineSummary => ({
    rawElapsedMs: 0,
    eligibleMs: 0,
    excludedMs: 0,
    clockAnomaly: false,
    completedActions: 0,
    itemsGained: [],
    itemsConsumed: [],
    characterExp: 0,
    skillExp: {},
    stopReason: null,
    ...overrides,
  });

  // D3: Negative clock gap -> 0 reward, anomaly warning, never rewind cursor; D10 still freezes running combat
  if (safeWallNow < cursorMs) {
    const anomalyEvents: DomainEvent[] = [
      {
        type: 'SYSTEM_NOTE',
        message: 'Clock anomaly detected (system clock moved backwards); offline rewards skipped.',
        timestampMs: cursorMs,
      },
    ];
    let mutated = false;
    if (draft.encounter !== null && draft.encounter.status === 'running') {
      draft.encounter.status = 'paused';
      mutated = true;
      anomalyEvents.push({
        type: 'SYSTEM_NOTE',
        message: 'Combat paused on clock anomaly (offline combat not supported).',
        timestampMs: cursorMs,
      });
    }
    if (mutated) {
      draft.revision += 1;
      assertStateInvariants(draft);
    }
    return {
      nextState: draft,
      summary: emptySummary({ clockAnomaly: true }),
      events: anomalyEvents,
    };
  }

  const rawElapsedMs = safeWallNow - cursorMs;
  const eligibleMs = Math.min(rawElapsedMs, Math.max(0, Math.floor(capMs)));
  const excludedMs = Math.max(0, rawElapsedMs - eligibleMs);

  const events: DomainEvent[] = [];

  // D10: Unsupported combat freezes as paused; queue never auto-starts another activity
  if (draft.encounter !== null) {
    if (draft.encounter.status === 'running') {
      draft.encounter.status = 'paused';
      events.push({
        type: 'SYSTEM_NOTE',
        message: 'Combat paused while offline (offline combat not supported).',
        timestampMs: safeWallNow,
      });
    }
    draft.simulationCursor.wallMs = safeWallNow;
    draft.lastUpdatedAtMs = Math.max(draft.lastUpdatedAtMs, safeWallNow);
    draft.reconciliation = null;
    draft.revision += 1;
    assertStateInvariants(draft);
    return {
      nextState: draft,
      summary: emptySummary({ rawElapsedMs, eligibleMs: 0, excludedMs: rawElapsedMs }),
      events,
    };
  }

  // D11: Opt-in consent required for offline progression
  if (!draft.offlineConsent || eligibleMs === 0) {
    if (draft.activity.status === 'running') {
      draft.activity.status = 'paused';
      draft.activity.lastStopReason = 'lifecycle_paused';
      events.push({
        type: 'ACTIVITY_PAUSED',
        actionId: draft.activity.actionId!,
        reason: 'lifecycle',
        timestampMs: safeWallNow,
      });
    }
    draft.simulationCursor.wallMs = safeWallNow;
    draft.lastUpdatedAtMs = Math.max(draft.lastUpdatedAtMs, safeWallNow);
    draft.reconciliation = null;
    if (events.length > 0 || safeWallNow > cursorMs) {
      draft.revision += 1;
    }
    assertStateInvariants(draft);
    return {
      nextState: draft,
      summary: emptySummary({ rawElapsedMs, eligibleMs: 0, excludedMs: rawElapsedMs }),
      events,
    };
  }

  // Record reconciliation checkpoint identity (discarded once reconciliation finishes)
  draft.reconciliation = {
    id: `rec-${cursorMs}-${safeWallNow}`,
    targetWallMs: safeWallNow,
    eligibleEndMs: cursorMs + eligibleMs,
    processedMs: 0,
  };

  // Run the shared simulation engine in offline mode (D2 allowlist, D9 efficiency 1.0, D10 no combat)
  const canRunActivity = isOfflineAllowlistedActivity(draft);
  const canRunQueue = draft.activity.status === 'idle' && draft.queue.offlineAllowed;

  if (canRunActivity || canRunQueue) {
    const simEvents = advanceSimulation(draft, eligibleMs, safeWallNow, {
      offline: true,
      allowAutoCombat: false,
    });
    events.push(...simEvents);
    const reactionEvents = applyCommittedEventReactions(draft, simEvents, safeWallNow);
    events.push(...reactionEvents);
  } else {
    // Only world node respawns advance when no eligible offline activity/queue is active
    events.push(...tickNodeRespawns(draft, eligibleMs, safeWallNow));
  }

  draft.reconciliation = null;
  draft.simulationCursor.wallMs = safeWallNow;
  draft.lastUpdatedAtMs = Math.max(draft.lastUpdatedAtMs, safeWallNow);
  draft.revision += 1;
  assertStateInvariants(draft);

  // Build committed summary from emitted events
  const itemsGained: ItemQty[] = [];
  const itemsConsumed: ItemQty[] = [];
  const skillExp: Partial<Record<SkillTrack, number>> = {};
  let completedActions = 0;
  let characterExp = 0;
  let lastActivityStopReason: StopReason | null = draft.activity.lastStopReason;

  for (const ev of events) {
    if (ev.type === 'ACTIVITY_COMPLETED') {
      completedActions += 1;
      characterExp += ev.characterExp;
      skillExp[ev.skill] = (skillExp[ev.skill] ?? 0) + ev.skillExp;
      mergeQty(itemsGained, ev.itemsGained);
      mergeQty(itemsConsumed, ev.itemsConsumed);
    } else if (ev.type === 'ACTIVITY_STOPPED') {
      lastActivityStopReason = ev.reason;
    }
  }

  const stopReason: StopReason | null = draft.queue.blockedReason ?? lastActivityStopReason;

  return {
    nextState: draft,
    summary: {
      rawElapsedMs,
      eligibleMs,
      excludedMs,
      clockAnomaly: false,
      completedActions,
      itemsGained,
      itemsConsumed,
      characterExp,
      skillExp,
      stopReason,
    },
    events,
  };
}
