import { useEffect, useRef } from 'react';
import type { DomainEvent } from '../../core/types';

const seqOf = (event: DomainEvent & { seq?: number }) => event.seq ?? 0;

/**
 * Calls `onFresh` with newly committed events, oldest first. Events already in the log on mount
 * are history, not news. The coordinator lists the newest commit first but keeps each commit's own
 * events in order, so sort by `seq` instead of reversing.
 */
export function useFreshEvents(events: readonly DomainEvent[], onFresh: (fresh: DomainEvent[]) => void): void {
  const seen = useRef<WeakSet<DomainEvent> | null>(null);
  const handler = useRef(onFresh);
  useEffect(() => {
    handler.current = onFresh;
  });

  useEffect(() => {
    if (seen.current === null) {
      seen.current = new WeakSet(events);
      return;
    }
    const known = seen.current;
    const fresh = events.filter((event) => !known.has(event)).sort((a, b) => seqOf(a) - seqOf(b));
    if (fresh.length === 0) return;
    for (const event of fresh) known.add(event);
    handler.current(fresh);
  }, [events]);
}
