import type { DomainEvent, GameCommand, GameState } from './types';

/** Identity of a committed domain event: `saveId + seq` is unique per save. */
export interface EventMeta {
  seq: number;
  revision: number;
  lifeId: string;
  source: GameCommand['type'] | 'OFFLINE_RECONCILE';
}

export type CommittedEvent = DomainEvent & EventMeta;

/**
 * Stamps events with identity. Call after the handler ran and after `draft.revision`
 * was incremented, so Rebirth events carry the new life and every event the commit revision.
 */
export function stampEvents(
  draft: GameState,
  events: readonly DomainEvent[],
  source: EventMeta['source']
): CommittedEvent[] {
  return events.map((event) => {
    const seq = draft.nextEventSeq;
    draft.nextEventSeq += 1;
    return { ...event, seq, revision: draft.revision, lifeId: draft.rebirth.lifeId, source };
  });
}
