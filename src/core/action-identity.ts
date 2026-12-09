import { RULES } from './content';
import { reject } from './requirements';
import type { GameState } from './types';

/**
 * Registers a session ID (gather/craft/farm/encounter start) in the bounded replay ring.
 * Repeat cycles are identified by `activity.cycleIndex` and are never registered here.
 * IDs older than `RULES.recentActionIdLimit` registrations are forgotten (coordinator IDs are UUIDs).
 */
export function registerSessionId(draft: GameState, rawId: string): string {
  const id = typeof rawId === 'string' ? rawId.trim() : '';
  if (id.length === 0) {
    reject('requirement_not_met', 'actionId must be a non-empty string');
  }
  if (
    draft.recentActionIds.includes(id) ||
    draft.activity.actionId === id ||
    draft.encounter?.encounterId === id
  ) {
    reject('duplicate_action', `actionId "${id}" was already used`);
  }
  draft.recentActionIds.push(id);
  const overflow = draft.recentActionIds.length - RULES.recentActionIdLimit;
  if (overflow > 0) {
    draft.recentActionIds.splice(0, overflow);
  }
  return id;
}
