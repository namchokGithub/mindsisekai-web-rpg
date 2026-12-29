import { useEffect, useRef, useState, type RefObject } from 'react';
import type { EnemyId } from '../../core/content';
import type { DomainEvent } from '../../core/types';
import { itemText } from '../labels';
import { showsActivityOf, showsFights, type PageId } from '../nav';
import { itemIcon } from '../pixel/icon-map';
import type { IconName } from '../pixel/icons';
import { useFreshEvents } from './useFreshEvents';

export type StageSide = 'player' | 'target';

export interface StageFloat {
  id: number;
  page: PageId;
  side: StageSide;
  tone: 'damage' | 'hurt' | 'heal' | 'loot';
  text: string;
  icon: IconName | null;
  delayMs: number;
}

interface FallenEnemy {
  id: number;
  page: PageId;
  enemyId: EnemyId;
}

interface Beat {
  floats: Omit<StageFloat, 'id' | 'page' | 'delayMs'>[];
  attacker?: StageSide;
  hit?: StageSide;
}

/** One commit covers a second of play, so its beats are spread out instead of landing at once. */
const BEAT_MS = 180;
/** Floats over the same actor need this long to rise clear of each other. */
const LOOT_GAP_MS = 480;
/** A catch-up commit can hold many actions; only the latest are worth playing. */
const MAX_BEATS = 4;
const FX_MS = 1400;

function beatFor(event: DomainEvent, page: PageId): Beat | null {
  const loot = (items: readonly { itemId: string; quantity: number }[]): Beat['floats'] =>
    items.map((item) => ({
      side: 'target',
      tone: 'loot',
      text: `+${item.quantity} ${itemText(item.itemId)}`,
      icon: itemIcon(item.itemId),
    }));

  if (event.type === 'ACTIVITY_COMPLETED' && showsActivityOf(page, event.kind, event.targetId)) {
    return { floats: loot(event.itemsGained), attacker: 'player', hit: 'target' };
  }
  if (!showsFights(page)) return null;
  switch (event.type) {
    case 'COMBAT_ACTION_RESOLVED': {
      const byPlayer = event.actor === 'player';
      const hit: StageSide = byPlayer ? 'target' : 'player';
      return {
        floats: [{ side: hit, tone: byPlayer ? 'damage' : 'hurt', text: `−${event.damage}`, icon: null }],
        attacker: byPlayer ? 'player' : 'target',
        hit,
      };
    }
    case 'ENCOUNTER_ENDED':
      // Loot that did not fit goes to Pending Loot, which has its own panel.
      return event.outcome === 'victory' && !event.pendingLootCreated && event.itemsGained.length > 0
        ? { floats: loot(event.itemsGained) }
        : null;
    case 'ITEM_USED':
      return { floats: [{ side: 'player', tone: 'heal', text: `+${event.healedAmount} HP`, icon: null }] };
    default:
      return null;
  }
}

function canMove(): boolean {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches !== true;
}

/**
 * Plays committed events on the Stage: numbers and loot over the actors, a lunge for the attacker
 * and a flinch for whoever is hit. Display only; it never delays state, input or the log.
 */
export function useStageFx(
  events: readonly DomainEvent[],
  page: PageId,
  bodies: Record<StageSide, RefObject<HTMLDivElement | null>>
): { floats: StageFloat[]; fallen: EnemyId | null } {
  const nextId = useRef(1);
  const timers = useRef(new Set<number>());
  const [floats, setFloats] = useState<StageFloat[]>([]);
  const [fallen, setFallen] = useState<FallenEnemy | null>(null);

  useEffect(() => {
    const pending = timers.current;
    return () => pending.forEach((timer) => window.clearTimeout(timer));
  }, []);

  const later = (ms: number, run: () => void) => {
    const timer = window.setTimeout(() => {
      timers.current.delete(timer);
      run();
    }, ms);
    timers.current.add(timer);
  };

  useFreshEvents(events, (fresh) => {
    const beats = fresh
      .map((event) => beatFor(event, page))
      .filter((beat): beat is Beat => beat !== null)
      .slice(-MAX_BEATS);

    const added: StageFloat[] = [];
    let cursor = 0;
    beats.forEach((beat) => {
      // Loot without an attack follows the killing blow, so let that number clear first.
      if (!beat.attacker && beat.floats[0]?.tone === 'loot' && cursor > 0) cursor += LOOT_GAP_MS - BEAT_MS;
      const start = cursor;
      cursor += BEAT_MS;
      beat.floats.forEach((float, i) => {
        added.push({ ...float, id: nextId.current++, page, delayMs: start + i * LOOT_GAP_MS });
      });
      if (!canMove()) return;
      const toward = beat.attacker === 'player' ? 1 : -1;
      if (beat.attacker) {
        bodies[beat.attacker].current?.animate?.(
          [{ transform: 'none' }, { transform: `translateX(${toward * 16}%)`, offset: 0.35 }, { transform: 'none' }],
          { duration: 260, delay: start, easing: 'ease-out' }
        );
      }
      if (beat.hit) {
        bodies[beat.hit].current?.animate?.(
          [
            { transform: 'none', filter: 'none' },
            { transform: `translateX(${toward * 6}%)`, filter: 'brightness(1.7)', offset: 0.3 },
            { transform: `translateX(${toward * -3}%)`, filter: 'none', offset: 0.65 },
            { transform: 'none', filter: 'none' },
          ],
          { duration: 260, delay: start + 90 }
        );
      }
    });

    if (added.length > 0) {
      const ids = new Set(added.map((f) => f.id));
      setFloats((current) => [...current, ...added]);
      later(FX_MS + Math.max(...added.map((f) => f.delayMs)), () =>
        setFloats((current) => current.filter((f) => !ids.has(f.id)))
      );
    }

    // The fight is already over in committed state; keep the loser on screen for its last hit.
    const win = fresh.find((e) => e.type === 'ENCOUNTER_ENDED' && e.outcome === 'victory');
    if (win?.type === 'ENCOUNTER_ENDED' && showsFights(page)) {
      const id = nextId.current++;
      setFallen({ id, page, enemyId: win.enemyId });
      later(FX_MS, () => setFallen((current) => (current?.id === id ? null : current)));
    }
  });

  return {
    floats: floats.filter((f) => f.page === page),
    fallen: fallen?.page === page ? fallen.enemyId : null,
  };
}
