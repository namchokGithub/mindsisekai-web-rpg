import type { DomainEvent } from '../../core/types';

interface EventLogPanelProps {
  events: DomainEvent[];
}

function formatEvent(event: DomainEvent): string {
  switch (event.type) {
    case 'MINING_STARTED':
      return `Started mining (${event.actionId})`;
    case 'MINING_PAUSED':
      return `Paused mining (${event.reason})`;
    case 'MINING_RESUMED':
      return 'Resumed mining';
    case 'MINING_STOPPED':
      return `Mining stopped (${event.reason})`;
    case 'MINING_COMPLETED':
      return `Mined +${event.quantity} Iron Ore, +${event.characterExp} Char EXP, +${event.miningExp} Mining EXP (${event.remainingCharges} charges left)`;
    case 'LEVEL_UP':
      return `${event.track === 'character' ? 'Character' : 'Mining'} reached Level ${event.newLevel}!`;
    case 'ITEM_DISCARDED':
      return `Discarded ${event.quantity}x ${event.itemId} from slot ${event.slotIndex + 1}`;
    case 'NODE_RESPAWNED':
      return `Mining node respawned (${event.charges} charges)`;
    case 'SYSTEM_NOTE':
      return event.message;
  }
}

export function EventLogPanel({ events }: EventLogPanelProps) {
  return (
    <section className="card">
      <h2>Event Log</h2>
      {events.length === 0 ? (
        <p className="meta">No events yet.</p>
      ) : (
        <ul className="event-log">
          {events.map((event, idx) => (
            <li key={`${event.timestampMs}-${idx}`}>{formatEvent(event)}</li>
          ))}
        </ul>
      )}
    </section>
  );
}
