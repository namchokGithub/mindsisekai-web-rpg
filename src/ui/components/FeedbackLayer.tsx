import { useEffect, useRef, useState } from 'react';
import { CONTENT } from '../../core/content';
import type { DomainEvent } from '../../core/types';
import { useFreshEvents } from '../hooks/useFreshEvents';
import { itemText, lifeText, skillText } from '../labels';
import { showsActivityOf, type PageId } from '../nav';
import { itemIcon } from '../pixel/icon-map';
import type { IconName } from '../pixel/icons';
import { PixelIcon } from '../pixel/PixelIcon';

interface Toast {
  id: number;
  tone: 'loot' | 'level' | 'win' | 'loss';
  icon: IconName | null;
  text: string;
}

const MAX_TOASTS = 4;
const TOAST_MS = 2400;

function toastsFor(event: DomainEvent): Omit<Toast, 'id'>[] {
  switch (event.type) {
    case 'ACTIVITY_COMPLETED':
      return event.itemsGained.map((item) => ({
        tone: 'loot' as const,
        icon: itemIcon(item.itemId),
        text: `+${item.quantity} ${itemText(item.itemId)}`,
      }));
    case 'LEVEL_UP':
      return [
        {
          tone: 'level',
          icon: 'star',
          text:
            event.track === 'character'
              ? `${skillText(event.track)} Lv ${event.newLevel}! +1 talent point`
              : `${skillText(event.track)} Lv ${event.newLevel}!`,
        },
      ];
    case 'REBIRTH_COMPLETED':
      return [
        {
          tone: 'level',
          icon: 'flame',
          text: `Rebirth complete! ${lifeText(event.newLifeId)} · Gathering +${(event.legacyBonus * 100).toFixed(1)}%`,
        },
      ];
    case 'BAG_UPGRADED':
      return [{ tone: 'level', icon: 'coin_bag', text: `Bag upgraded: ${event.newSlotCount} slots` }];
    case 'ACHIEVEMENT_UNLOCKED':
      return [
        {
          tone: 'level',
          icon: 'star',
          text: `Achievement: ${CONTENT.achievements[event.achievementId]?.title ?? event.achievementId}`,
        },
      ];
    case 'ENCOUNTER_ENDED':
      return event.outcome === 'victory'
        ? [{ tone: 'win', icon: 'iron_sword', text: 'Victory!' }]
        : event.outcome === 'defeat'
          ? [{ tone: 'loss', icon: 'heart', text: 'Defeated…' }]
          : [];
    case 'QUEST_CLAIMED':
      return [{ tone: 'loot', icon: 'coin', text: `+${event.goldGained} gold` }];
    default:
      return [];
  }
}

/**
 * Short-lived visual feedback for new committed events. Purely decorative: every message is
 * also in the Event Log, so the layer is hidden from assistive tech to avoid double reading.
 */
export function FeedbackLayer({ events, page }: { events: DomainEvent[]; page: PageId }) {
  const nextId = useRef(1);
  const timers = useRef(new Set<number>());
  const [toasts, setToasts] = useState<Toast[]>([]);

  useEffect(() => {
    const pending = timers.current;
    return () => pending.forEach((timer) => window.clearTimeout(timer));
  }, []);

  useFreshEvents(events, (freshEvents) => {
    const fresh: Toast[] = freshEvents
      // The Stage of the activity's own page already shows the loot.
      .filter((e) => !(e.type === 'ACTIVITY_COMPLETED' && showsActivityOf(page, e.kind, e.targetId)))
      .flatMap(toastsFor)
      .map((toast) => ({ ...toast, id: nextId.current++ }));
    if (fresh.length === 0) return;
    setToasts((current) => [...current, ...fresh].slice(-MAX_TOASTS));
    const ids = new Set(fresh.map((t) => t.id));
    const timer = window.setTimeout(() => {
      timers.current.delete(timer);
      setToasts((current) => current.filter((t) => !ids.has(t.id)));
    }, TOAST_MS);
    timers.current.add(timer);
  });

  if (toasts.length === 0) return null;
  return (
    <div className="toast-layer" aria-hidden="true">
      {toasts.map((toast) => (
        <div key={toast.id} className="toast" data-tone={toast.tone}>
          {toast.icon && <PixelIcon name={toast.icon} scale={2} />}
          <span>{toast.text}</span>
        </div>
      ))}
    </div>
  );
}
