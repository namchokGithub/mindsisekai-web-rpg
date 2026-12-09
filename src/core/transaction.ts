import { stampEvents } from './events';
import { assertStateInvariants } from './invariants';
import type { DomainEvent, GameCommand, GameState, TransactionResult } from './types';

export type TransactionHandler = (
  draft: GameState,
  command: GameCommand,
  nowMs: number
) => DomainEvent[];

export function executeTransaction(
  state: GameState,
  command: GameCommand,
  nowMs: number,
  handler: TransactionHandler
): TransactionResult {
  try {
    assertStateInvariants(state);
    const draft = structuredClone(state);
    const safeNowMs = Number.isFinite(nowMs) && nowMs >= 0 ? Math.floor(nowMs) : state.lastUpdatedAtMs;
    const events = handler(draft, command, safeNowMs);
    draft.lastUpdatedAtMs = Math.max(draft.lastUpdatedAtMs, safeNowMs);
    draft.simulationCursor.wallMs = Math.max(draft.simulationCursor.wallMs, safeNowMs);
    draft.revision += 1;
    const committedEvents = stampEvents(draft, events, command.type);
    assertStateInvariants(draft);
    return {
      ok: true,
      nextState: draft,
      events: committedEvents,
    };
  } catch (error) {
    return {
      ok: false,
      reason: error instanceof Error ? error.message : String(error),
    };
  }
}
